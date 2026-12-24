// Scores a kit by using it. The kit's own build runs, the bundle goes into the local stand-in, and the
// app opens in a real browser. Before it opens, every row of the customer's list is renamed, as if
// they had edited it in Taskade. Only an app that reads the list can show the new names.
//
//   PLATFORM_DIR=... node bench/score.ts <folder with runs> [--only id] [--shots]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { basename, join, resolve } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { buildApp } from "./app.ts";
import type { Brief } from "./run.ts";
import { gateway, install, refuse, type Bundle, type Call, type Installed, type LiveProject } from "./standin.ts";

const ROOT = resolve(import.meta.dirname, "..");
const briefs: Brief[] = JSON.parse(readFileSync(join(ROOT, "bench/briefs.json"), "utf8"));

export interface Score {
  brief: string;
  arm: string;
  /** `npm run build` ends with exit code 0. */
  builds: boolean;
  /** The import accepts the bundle. */
  imports: boolean;
  /** The bundle holds an app with the id that Taskade opens. */
  opens: boolean;
  appId: string | null;
  /** The app's code compiles against the shared platform files. */
  compiles: boolean;
  /** Rows shown with their new names, out of all rows. */
  shown: number;
  rows: number;
  /** Rows shown with their old names, so typed into the code. */
  typedIn: number;
  /** Cells of the customer's list that can be read on the page, out of all cells. */
  cells: number;
  cellsTotal: number;
  /** Columns with at least one cell that cannot be read. */
  blank: string[];
  /** One text per row of the list, with 1 for a cell that can be read and 0 for one that cannot. */
  grid: string[];
  /** What happened when the form was filled in and sent. */
  save: "saved" | "saved, value lost" | "refused" | "sent to an automation" | "nothing sent" | "no form found" | "not tried";
  lost: string[];
  /** The new row is on the page after a reload, when it went into the main list. */
  newRowShown: boolean | null;
  /** The kit holds an agent that has the customer's list as knowledge. */
  helper: boolean | null;
  notes: string[];
}

const MARK = "zq";
const squash = (text: string) => text.replace(/\s+/g, " ").toLowerCase();

/** The project in the kit that holds most of the customer's rows. */
function mainList(installed: Installed, names: string[]): LiveProject | undefined {
  const count = (project: LiveProject) =>
    names.filter((name) => project.rows.some((row) => Object.values(row.fieldValues).some((value) => squash(String(value)).includes(squash(name))))).length;
  return installed.projects.map((project) => ({ project, hits: count(project) })).sort((a, b) => b.hits - a.hits).filter((option) => option.hits > 0)[0]?.project;
}

/** Gives every row a new name, everywhere the old one stood in the list. */
function rename(list: LiveProject, names: string[]): string[] {
  return names.map((name, i) => {
    const fresh = `${name} ${MARK}${i + 1}`;
    const swap = (text: string) => {
      const at = text.toLowerCase().indexOf(name.toLowerCase());
      return at < 0 ? text : text.slice(0, at) + fresh + text.slice(at + name.length);
    };
    const row = list.rows.find((option) => Object.values(option.fieldValues).some((value) => squash(String(value)).includes(squash(name))));
    if (row) {
      for (const [key, value] of Object.entries(row.fieldValues)) if (typeof value === "string") row.fieldValues[key] = swap(value);
      if (row.content) row.content = swap(row.content);
    }
    return fresh;
  });
}

async function openPage(browser: Browser, js: string, css: string, installed: Installed, calls: Call[], errors: string[]): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
  const page = await context.newPage();
  const answer = gateway(installed, calls);
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
  page.on("dialog", (dialog) => void dialog.accept().catch(() => {}));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.host !== "kit.test") return route.abort();
    if (url.pathname.startsWith("/api/taskade/")) {
      const { status, body } = answer(route.request().method(), url.pathname, route.request().postData() ?? "");
      return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    }
    if (url.pathname === "/app.js") return route.fulfill({ contentType: "text/javascript", body: js });
    if (url.pathname === "/app.css") return route.fulfill({ contentType: "text/css", body: css });
    return route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>',
    });
  });
  await page.goto("https://kit.test/");
  await page.waitForTimeout(900);
  return page;
}

/**
 * Reads the visible text piece by piece, with a space between the pieces. The apps run without their
 * styles here, so innerText glues neighbours together ("torn14 Jan 2027Waiting") that have a gap in Taskade.
 */
const readPieces = `(root) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const pieces = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    if (node.parentElement && node.parentElement.checkVisibility() && !/^(SCRIPT|STYLE)$/.test(node.parentElement.tagName)) pieces.push(node.nodeValue);
  return pieces.join(" ");
}`;

const pageText = async (page: Page) =>
  squash(
    await page.evaluate((readPieces) => {
      const pieces = (0, eval)(readPieces) as (root: Element) => string;
      const values = [...document.querySelectorAll("input,textarea,select")].map((el) => (el as HTMLInputElement).value);
      return pieces(document.body) + " " + [...document.body.querySelectorAll("*")].filter((el) => el.shadowRoot).map((el) => el.shadowRoot?.textContent).join(" ") + " " + values.join(" ");
    }, readPieces),
  );

/** Reads the first screen, then every tab and menu link, because a list may live on its own page. */
async function readAll(page: Page, each?: () => Promise<void>): Promise<string> {
  let all = await pageText(page);
  await each?.();
  const links = page.locator('nav a, nav button, [role="tab"], header a, header button');
  const total = Math.min(await links.count(), 8);
  for (let i = 0; i < total; i++) {
    await links.nth(i).click({ timeout: 700 }).catch(() => {});
    await page.waitForTimeout(250);
    all += " " + (await pageText(page));
    await each?.();
  }
  return all;
}

/** The text of the biggest box on the page that belongs to one row only. */
const rowTexts = (page: Page, names: string[]) =>
  page.evaluate(({ names, readPieces }) => {
    const pieces = (0, eval)(readPieces) as (root: Element) => string;
    const squash = (text: string) => text.replace(/\s+/g, " ").toLowerCase();
    const textOf = (el: Element): string => {
      const values = [...el.querySelectorAll("input,textarea,select")].map((field) => (field as HTMLSelectElement).selectedOptions?.[0]?.text ?? (field as HTMLInputElement).value);
      const hints = [el, ...el.querySelectorAll("[aria-label],[title]")].flatMap((node) => [node.getAttribute("aria-label") ?? "", node.getAttribute("title") ?? ""]);
      return squash([pieces(el), ...values, ...hints].join(" "));
    };
    const all = names.map(squash);
    return all.map((name) => {
      // A row can be on the page more than once, for example in a summary, so take the fullest one.
      const spots = [...document.body.querySelectorAll("*")].filter((el) => textOf(el).includes(name) && ![...el.children].some((child) => textOf(child).includes(name)));
      const texts = spots.map((spot) => {
        let box = spot;
        while (box.parentElement && box.parentElement !== document.body && !all.some((other) => other !== name && textOf(box.parentElement as Element).includes(other))) box = box.parentElement;
        return textOf(box);
      });
      return texts.sort((a, b) => b.length - a.length)[0] ?? "";
    });
  }, { names, readPieces });

const LOCALES = ["en", "pl", "es", "pt", "tr", "is", "ms", "eu", "ar"];
/** A date counts as shown when its day and its month can be read, in any common way of writing. */
function hasDate(text: string, iso: string): boolean {
  if (text.includes(iso)) return true;
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const tokens = text.split(/[^\p{L}\p{N}]+/u);
  if (!tokens.some((token) => Number.parseInt(token, 10) === day && /^\d{1,2}(st|nd|rd|th)?$/.test(token))) return false;
  const names = LOCALES.flatMap((locale) => (["long", "short"] as const).map((style) => new Intl.DateTimeFormat(locale, { month: style, timeZone: "UTC" }).format(date).toLowerCase().replace(".", "")));
  return tokens.some((token) => names.includes(token) || (/^\d{1,2}$/.test(token) && Number(token) === month));
}

function hasNumber(text: string, value: number): boolean {
  const plain = text.replace(/(\d)[ ,.\u00a0\u202f'](?=\d{3}(\D|$))/g, "$1");
  return [text, plain].some((version) => [...version.matchAll(/\d+(?:[.,]\d+)?/g)].some((match) => Number(match[0].replace(",", ".")) === value));
}

/** Counts the cells that can be read in each row, and names the columns with gaps. */
function readCells(brief: Brief, texts: string[], names: string[]): { cells: number; blank: string[]; grid: string[] } {
  let cells = 0;
  const blank = new Set<string>();
  const grid = brief.mainList.rows.map((row, i) => {
    // The row's own name was changed, so take it out before looking for the other values.
    const text = texts[i].replace(squash(names[i] ?? ""), " ");
    return brief.mainList.columns.map((column) => {
      const value = row[column.name];
      const isName = squash(String(value)) === squash(brief.mainList.rowNames[i]);
      const found =
        value == null ||
        (isName ? texts[i] !== "" : column.kind === "date" ? hasDate(text, String(value)) : column.kind === "number" ? hasNumber(text, Number(value)) : text.includes(squash(String(value))));
      if (found) cells += 1;
      else blank.add(column.name);
      return found ? "1" : "0";
    }).join("");
  });
  return { cells, blank: [...blank], grid };
}

/** Fills in the first form it can find, opening it first when it sits behind a button, and sends it. */
async function fillAndSend(page: Page, calls: Call[]): Promise<Pick<Score, "save" | "lost"> & { typed: string; note?: string }> {
  const typed = `Testname ${MARK}77`;
  const inputs = () => page.locator("form input:visible, form textarea:visible, form select:visible, [role=dialog] input:visible");
  const words = /\b(add|new|log|report|book|request|sign|register|record|enter|submit|send|offer|note|drop|tell|hand|ask|order|put|leave|claim)\b/i;
  if ((await inputs().count()) === 0) {
    const openers = page.locator("button:visible, a:visible, [role=tab]:visible").filter({ hasText: words });
    for (let i = 0; i < Math.min(await openers.count(), 6) && (await inputs().count()) === 0; i++) {
      await openers.nth(i).click({ timeout: 800 }).catch(() => {});
      await page.waitForTimeout(300);
    }
  }
  let scope = page.locator("form:visible").first();
  if ((await scope.count()) === 0) scope = page.locator("[role=dialog]:visible").first();
  if ((await scope.count()) === 0) {
    // Some pages have loose inputs with a button and no <form>. Use the smallest box that holds both.
    const loose = page.locator("input:visible").last();
    if ((await loose.count()) === 0) return { save: "no form found", lost: [], typed };
    scope = loose.locator("xpath=ancestor::*[.//button][1]");
  }

  const fields = scope.locator("input:visible, textarea:visible, select:visible");
  for (let i = 0; i < (await fields.count()); i++) {
    const field = fields.nth(i);
    const info = await field.evaluate((el) => ({
      tag: el.tagName,
      type: (el as HTMLInputElement).type,
      mode: (el as HTMLInputElement).inputMode,
      hint: `${(el as HTMLInputElement).name} ${el.id} ${(el as HTMLInputElement).placeholder ?? ""} ${el.getAttribute("aria-label") ?? ""} ${el.closest("label")?.textContent ?? ""} ${(el as HTMLInputElement).labels?.[0]?.textContent ?? ""}`.toLowerCase(),
      value: (el as HTMLInputElement).value,
      min: (el as HTMLInputElement).min,
      options: el.tagName === "SELECT" ? [...(el as HTMLSelectElement).options].map((option) => option.value) : [],
    }));
    if (info.tag === "SELECT") {
      const pick = info.options.filter(Boolean).at(-1);
      if (pick) await field.selectOption(pick, { timeout: 1000 }).catch(() => {});
    } else if (info.type === "checkbox" || info.type === "radio") await field.check({ timeout: 800 }).catch(() => {});
    else if (info.type === "date") await field.fill("2027-02-15").catch(() => {});
    else if (info.type === "datetime-local") await field.fill("2027-02-15T10:30").catch(() => {});
    else if (info.type === "time") await field.fill("10:30").catch(() => {});
    else if (info.type === "month") await field.fill("2027-02").catch(() => {});
    else if (info.type === "number" || info.mode === "numeric" || info.mode === "decimal") await field.fill("7").catch(() => {});
    else if (info.type === "email" || /e-?mail/.test(info.hint)) await field.fill("test@example.com").catch(() => {});
    else if (info.type === "tel" || /phone|tel|mobile/.test(info.hint)) await field.fill("555-0107").catch(() => {});
    else if (info.type !== "hidden" && info.type !== "file") await field.fill(typed).catch(() => {});
  }
  // Choice boxes that are not native selects.
  const boxes = scope.locator('button[role="combobox"]:visible');
  for (let i = 0; i < (await boxes.count()); i++) {
    await boxes.nth(i).click({ timeout: 800 }).catch(() => {});
    await page.locator('[role="option"]:visible').last().click({ timeout: 800 }).catch(() => {});
    await page.waitForTimeout(150);
  }

  const before = calls.length;
  const send = scope.locator('button[type="submit"]:visible, input[type="submit"]:visible');
  const button = (await send.count()) ? send.last() : scope.locator("button:visible").filter({ hasText: words }).last();
  await ((await button.count()) ? button : scope.locator("button:visible").last()).click({ timeout: 1500 }).catch(() => {});
  await page.waitForTimeout(900);
  const posts = calls.slice(before).filter((call) => call.method === "POST" && /\/nodes$/.test(call.path));
  if (posts.length === 0) {
    // The stand-in runs no automations, so whether such a form would save is not known. It is not a fault.
    if (calls.slice(before).some((call) => call.method === "POST" && /\/(forms|webhooks)\//.test(call.path))) return { save: "sent to an automation", lost: [], typed };
    const invalid = await page.evaluate(() => [...document.querySelectorAll(":invalid")].filter((el) => el.tagName !== "FORM").map((el) => (el as HTMLInputElement).name || el.id).join(", "));
    const other = calls.slice(before).map((call) => `${call.method} ${call.path} ${call.status}`).join("; ");
    return { save: "nothing sent", lost: [], typed, note: [invalid && `left invalid: ${invalid}`, other].filter(Boolean).join(" | ") };
  }
  const kept = posts.filter((call) => call.status === 200);
  if (kept.length === 0) return { save: "refused", lost: [], typed, note: posts.map((call) => `${call.status} ${JSON.stringify(call.body)}`).join("; ").slice(0, 300) };
  const lost = [...new Set(kept.flatMap((call) => [...(call.ignored ?? []), ...(call.gone ?? [])]))];
  return { save: lost.length ? "saved, value lost" : "saved", lost, typed };
}

/** Scores one kit. With `asDefault`, its app is scored as if the template had given it the right id. */
export async function scoreKit(browser: Browser, dir: string, brief: Brief, arm: string, shot?: string): Promise<Score> {
  const score: Score = {
    brief: brief.id, arm, builds: false, imports: false, opens: false, appId: null, compiles: false, shown: 0, rows: brief.mainList.rowNames.length,
    typedIn: 0, cells: 0, cellsTotal: brief.mainList.rowNames.length * brief.mainList.columns.length, blank: [], grid: [], save: "not tried", lost: [], newRowShown: null, helper: null, notes: [],
  };
  const made = spawnSync("npm", ["run", "build", "--silent"], { cwd: dir, encoding: "utf8" });
  score.builds = made.status === 0;
  if (!score.builds) score.notes.push(`build: ${(made.stderr + made.stdout).split("\n").filter((text) => /FAIL|rror/.test(text)).slice(0, 3).join(" ").slice(0, 300)}`);
  const file = join(dir, "dist/workspace.json");
  if (!existsSync(file)) return score;
  const bundle: Bundle = JSON.parse(readFileSync(file, "utf8"));

  const refused = refuse(bundle);
  score.imports = refused == null;
  if (refused) score.notes.push(`import: ${refused}`);
  const fresh = () => {
    const installed = install(structuredClone(bundle));
    const list = mainList(installed, brief.mainList.rowNames);
    return { installed, list, names: list ? rename(list, brief.mainList.rowNames) : [] };
  };
  const { installed, list, names } = fresh();
  score.appId = installed.appId;
  score.opens = installed.app != null;
  if (!list) score.notes.push("none of the customer's rows are in a project");
  const files = installed.app ?? installed.anyApp;
  if (!files) return score;
  const built = await buildApp(files);
  score.compiles = built.ok;
  if (!built.ok) score.notes.push(`app: ${built.error}`);
  else {
    const calls: Call[] = [];
    const errors: string[] = [];
    const page = await openPage(browser, built.js, built.css, installed, calls, errors);
    try {
      let best = { cells: -1, blank: [] as string[], grid: [] as string[] };
      const text = await readAll(page, async () => {
        if (names.length === 0) return;
        const seen = readCells(brief, await rowTexts(page, names), names);
        if (seen.cells > best.cells) best = seen;
      });
      if (names.length) [score.cells, score.blank, score.grid] = [best.cells, best.blank, best.grid];
      score.shown = names.filter((name) => text.includes(squash(name))).length;
      score.typedIn = brief.mainList.rowNames.filter((name, i) => text.includes(squash(name)) && !text.includes(squash(names[i] ?? "\u0000"))).length;
      if (shot) await page.screenshot({ path: shot, fullPage: true });
      const bad = [...new Set(calls.filter((call) => call.status >= 400).map((call) => `${call.method} ${call.path} ${call.status}`))];
      if (bad.length) score.notes.push(`gateway: ${bad.slice(0, 3).join("; ")}`);
      if (errors.length) score.notes.push(`page error: ${errors[0]}`);
      const second = await openPage(browser, built.js, built.css, installed, calls, errors);
      const sent = await fillAndSend(second, calls);
      score.save = sent.save;
      score.lost = sent.lost;
      if (sent.note) score.notes.push(`form: ${sent.note}`);
      if (shot) await second.screenshot({ path: shot.replace(/\.png$/, "-sent.png"), fullPage: true });
      if (sent.save.startsWith("saved") && list && list.rows.some((row) => row.id.startsWith("added-"))) {
        const third = await openPage(browser, built.js, built.css, installed, calls, errors);
        score.newRowShown = (await readAll(third)).includes(squash(sent.typed));
        await third.context().close();
      }
      await second.context().close();
    } finally {
      await page.context().close();
    }
  }
  const helpers = Object.values(bundle.items).filter((item) => item.type === "space-bundle-agent-item");
  score.helper = helpers.length > 0 && list != null && helpers.some((item) => JSON.stringify(item.template ?? null).includes(`"${list.was}"`));
  return score;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : undefined;
  const root = resolve(args[0]);
  const arm = basename(root);
  const dirs = readdirSync(root).filter((name) => existsSync(join(root, name, "meta.json")) && (!only || name.startsWith(only)));
  const shots = args.includes("--shots") ? join(root, "../../shots", arm) : undefined;
  if (shots) mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const queue = [...dirs];
  const scores: Score[] = [];
  await Promise.all(
    Array.from({ length: Math.min(5, availableParallelism()) }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        const brief = briefs.find((option) => name.startsWith(`${option.id}-`));
        if (!brief) continue;
        const score = await scoreKit(browser, join(root, name, "app-kit"), brief, arm, shots && join(shots, `${name}.png`));
        scores.push(score);
        writeFileSync(join(root, name, "score.json"), JSON.stringify(score, null, 2));
      }
    }),
  );
  await browser.close();
  scores.sort((a, b) => a.brief.localeCompare(b.brief));
  for (const s of scores)
    console.log(
      `${s.brief.padEnd(28)} build ${s.builds ? "ok " : "NO "} import ${s.imports ? "ok " : "NO "} opens ${s.opens ? "yes" : "NO "} (${s.appId}) compiles ${s.compiles ? "yes" : "NO"} rows ${s.shown}/${s.rows}${s.typedIn ? ` typed in ${s.typedIn}` : ""} cells ${s.cells}/${s.cellsTotal}${s.blank.length ? ` blank: ${s.blank.join(", ")}` : ""} | ${s.save}${s.lost.length ? ` (${s.lost.join(", ")})` : ""}${s.newRowShown == null ? "" : s.newRowShown ? ", new row shown" : ", new row NOT shown"} | helper ${s.helper}${s.notes.length ? "\n    " + s.notes.join("\n    ") : ""}`,
    );
}
