// Walks through the published page the way a visitor would, in Chrome and in Safari's engine.
//   node site/uat.ts https://roboht.github.io/loose-wires/ [folder for screenshots]
// WEBKIT can name a Playwright WebKit build that is already installed.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { strToU8, zipSync } from "fflate";
import { chromium, webkit, type Page } from "playwright-core";

const url = process.argv[2] ?? "http://localhost:4811/";
const shots = process.argv[3] && resolve(process.argv[3]);
if (shots) mkdirSync(shots, { recursive: true });
let failed = 0;
const ok = (name: string, pass: boolean, more = "") => {
  if (!pass) failed += 1;
  console.log(`${pass ? "ok  " : "FAIL"} ${name}${pass || !more ? "" : `: ${more}`}`);
};

const work = mkdtempSync(join(tmpdir(), "loose-wires-"));
const file = (name: string, data: string | Uint8Array) => (writeFileSync(join(work, name), data), join(work, name));
const list = JSON.stringify({ root: { type: "root", fields: { "@a": { type: "string", displayName: "Net" } }, children: [{ type: "text", id: "t", text: { ops: [{ insert: "Nets\n" }] }, children: [] }] } });
const kit = file(
  "nets.tsk",
  zipSync({
    "manifest.json": strToU8(JSON.stringify({ version: "1.1", name: "Nets" })),
    "projects/Pj8sK2nV4wQx6ZbE.json": strToU8(list),
    "apps/default/src/main.tsx": strToU8('import App from "./App";'),
    "apps/default/src/App.tsx": strToU8('import { getFieldValue, getNodes } from "@/lib/genesis-data"; export default () => { getNodes("Pj8sK2nV4wQx6ZbE").then((r) => getFieldValue(r[0], "Nett")); return null; }'),
  }),
);

async function walk(page: Page, name: string, phone: boolean) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && !/404|403/.test(message.text()) && errors.push(message.text()));
  await page.goto(url, { waitUntil: "networkidle" });
  const verdict = () => page.locator(".verdict").innerText();
  const settle = async (text: RegExp) => page.locator(".result").filter({ hasText: text }).waitFor({ timeout: 20_000 }).then(() => true, () => false);

  ok(`${name}: headline`, /did not open/.test(await page.locator("h1").innerText()));
  ok(`${name}: ten customers, twenty grids`, (await page.locator(".customers > li").count()) === 10 && (await page.locator(".grid").count()) === 20);
  const captions = (await page.locator(".pair figcaption").allInnerTexts()).join("\n");
  ok(`${name}: seven apps do not open, one import is refused, twelve apps open`, [/Does not open/g, /Import refused/g, /Opens/g].map((word) => captions.match(word)?.length).join() === "7,1,12", captions);
  ok(`${name}: three live screenshots load`, await page.locator(".shot img").evaluateAll((images) => images.length === 3 && images.every((image) => (image as HTMLImageElement).naturalWidth > 600)));
  ok(`${name}: nothing sticks out sideways`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (shots) {
    // The whole opening on a desk, and what fits the screen on a phone.
    const hero = await page.locator(".hero").boundingBox();
    const size = page.viewportSize()!;
    await page.screenshot({ path: join(shots, `${name}-top.png`), ...(phone ? {} : { fullPage: true, clip: { x: 0, y: 0, width: size.width, height: Math.ceil(hero!.y + hero!.height + 24) } }) });
  }

  await (phone ? page.locator('nav a[href="#check"]').tap() : page.locator('nav a[href="#check"]').click());
  ok(`${name}: the first sample opens by itself with three loose wires`, await settle(/3 loose wires/), await verdict().catch(() => "no verdict"));
  ok(`${name}: the two empty columns are named`, (await page.locator(".card li.blank").allInnerTexts()).map((text) => text.split(",")[0].trim()).join("|") === "Next check|Tag");
  if (shots) await page.locator("#check").screenshot({ path: join(shots, `${name}-check.png`) });
  await page.getByRole("button", { name: "Scaffold kit, patched template" }).click();
  ok(`${name}: the patched sample is connected`, await settle(/Everything is connected/));
  await page.getByRole("button", { name: "The template's own example" }).click();
  ok(`${name}: the template's example has two loose wires`, (await settle(/2 loose wires/)) && /2 lists, 2 helpers, 2 automations, 1 app/.test(await verdict()), await verdict());

  await page.locator('input[type="file"]').setInputFiles(kit);
  ok(`${name}: a .tsk file is read, and the misspelled column is found`, (await settle(/1 loose wire/)) && /"Nett"/.test(await page.locator(".findings").innerText()));
  await page.locator('input[type="file"]').setInputFiles(file("notes.zip", strToU8("not a zip")));
  ok(`${name}: a broken file gets a plain answer`, await settle(/could not check notes\.zip: this file is not a ZIP archive/));
  await page.locator('input[type="file"]').setInputFiles(file("other.json", "{}"));
  ok(`${name}: another JSON file gets a plain answer`, await settle(/not an App Kit bundle/));

  await page.getByLabel("GitHub repository").fill("taskade/docs");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  ok(`${name}: a repository without a kit gets a plain answer`, await settle(/not an App Kit|limiting requests/));
  if (!phone) {
    const reader = await page.evaluate(() => [...document.querySelectorAll("img:not([alt]), button:not([aria-label]):empty, input:not([id]):not([type=file])")].length);
    ok(`${name}: images, buttons and fields have names`, reader === 0, String(reader));
  }
  ok(`${name}: no errors on the page`, errors.length === 0, errors.join(" | "));
}

const runs = [
  { name: "chrome", type: chromium, options: { channel: "chrome" }, context: { viewport: { width: 1280, height: 900 } }, phone: false },
  { name: "chrome-dark-phone", type: chromium, options: { channel: "chrome" }, context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: "dark" as const }, phone: true },
  { name: "safari", type: webkit, options: process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {}, context: { viewport: { width: 1280, height: 900 } }, phone: false },
];
await Promise.all(
  runs.map(async ({ name, type, options, context, phone }) => {
    try {
      const browser = await type.launch({ headless: true, ...options });
      await walk(await (await browser.newContext(context)).newPage(), name, phone);
      await browser.close();
    } catch (error) {
      ok(`${name}: runs`, false, (error as Error).message.split("\n")[0]);
    }
  }),
);
console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
