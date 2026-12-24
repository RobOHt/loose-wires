// The rules. Each finding says what is wrong, where, and what to write instead.
import { readAppCode, type AppUse, type CodeRef, type FieldUse } from "./appcode.ts";
import type { App, Item, ItemKind, Kit, Project } from "./kit.ts";

export type Rule =
  | "missing-project"
  | "missing-agent"
  | "missing-automation"
  | "borrowed-agent"
  | "missing-field"
  | "twin-field"
  | "unplugged-app"
  | "parent-filter"
  | "missing-import"
  | "missing-link"
  | "app-id"
  | "missing-entry"
  | "field-shape"
  | "value-shape"
  | "id-in-id"
  | "unreadable";

export interface Finding {
  rule: Rule;
  /** "loose" breaks the app or the item. "look" may be fine and needs a person. */
  level: "loose" | "look";
  file: string;
  line?: number;
  what: string;
  fix: string;
}

/** One connection in the kit, for the map. */
export interface Wire {
  from: string;
  to: string;
  /** False when nothing in the kit has the id. */
  ok: boolean;
  label: string;
}

export interface Report {
  kit: Kit;
  findings: Finding[];
  wires: Wire[];
  /** Ids that are only known when the app runs. */
  unread: number;
  uses: { app: App; use: AppUse }[];
}

const KIND_FOR: Record<CodeRef["wants"], ItemKind> = {
  project: "project",
  agent: "agent",
  publicAgent: "agent",
  automation: "automation",
};
const NOUN: Record<ItemKind, string> = {
  project: "project",
  template: "template",
  agent: "agent",
  automation: "automation",
  team: "agent team",
  app: "app",
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Edit distance, for "did you mean". */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "");

function closest<T>(wanted: string, options: T[], name: (option: T) => string): T | undefined {
  const target = plain(wanted);
  if (!target) return undefined;
  let best: T | undefined;
  let score = Infinity;
  for (const option of options) {
    const text = plain(name(option));
    if (!text) continue;
    const d = text === target ? 0 : text.includes(target) || target.includes(text) ? 1 : distance(text, target);
    if (d < score) [best, score] = [option, d];
  }
  return score <= Math.max(1, Math.floor(target.length / 3)) ? best : undefined;
}

/** The file name behind an item, from its path or, in a built bundle, from its id. */
const stem = (file: string) => file.replace(/^.* › /, "").replace(/^.*\//, "").replace(/\.json$/, "").replace(/^(proj|template|agent|flow|team|app)-/, "");
const list = (names: string[], most = 6) => (names.length > most ? `${names.slice(0, most).join(", ")} and ${names.length - most} more` : names.join(", "));

export function check(kit: Kit): Report {
  const findings: Finding[] = [];
  const wires: Wire[] = [];
  const projects = new Map(kit.projects.map((project) => [project.id, project]));
  const items = new Map(kit.items.map((item) => [item.id, item]));
  const has = (kind: ItemKind, id: string) => {
    if (kind === "project" || kind === "template") return projects.has(id);
    return items.get(id)?.kind === kind;
  };
  const all = (kind: ItemKind): { id: string; name: string; file: string }[] =>
    kind === "project" ? kit.projects : kit.items.filter((item) => item.kind === kind);

  for (const { file, reason } of kit.problems)
    findings.push({ rule: "unreadable", level: "loose", file, what: `This file could not be read (${reason}).`, fix: "Fix the file, then check again." });

  // Fields and values that the import takes and the app then shows as nothing.
  for (const project of kit.projects)
    for (const fault of project.faults) {
      const field = project.fields.find((option) => option.key === fault.field);
      const name = field?.name ? `"${field.name}"` : `"${fault.field}"`;
      findings.push(
        fault.rows > 0
          ? {
              rule: "value-shape",
              level: "loose",
              file: project.file,
              what: `The column ${name} of "${project.name}" is empty in the app for ${plural(fault.rows, "row")}, because the value is stored as ${fault.sample}.`,
              fix: fault.fix,
            }
          : {
              rule: "field-shape",
              level: "loose",
              file: project.file,
              what:
                fault.effect === "refused"
                  ? `The import refuses the whole kit because of the field ${name} of "${project.name}".`
                  : fault.effect === "unreadable"
                    ? `The app cannot read "${project.name}" at all, because the choice field ${name} has no options.`
                    : `The column ${name} of "${project.name}" stays empty in the app, and a form cannot save to it.`,
              fix: fault.fix,
            },
      );
    }

  // The import swaps ids in the app source one item at a time, as plain text.
  const order = [...kit.projects.map((project) => project.id), ...kit.items.map((item) => item.id)];
  if (kit.naming === "names")
    order.forEach((id, i) => {
      const longer = order.slice(i + 1).find((other) => other !== id && other.includes(id));
      if (longer && kit.apps.some((app) => [...app.files.values()].some((text) => text.includes(longer))))
        findings.push({
          rule: "id-in-id",
          level: "loose",
          file: kit.projects.find((project) => project.id === longer)?.file ?? longer,
          what: `The id "${longer}" begins with the id "${id}". The import replaces the shorter one first, so the longer one ends up pointing at nothing.`,
          fix: "Rename one of the two files.",
        });
    });

  /** Explains a name that matches nothing, with the id that was probably meant. */
  const suggest = (kind: ItemKind, id: string): string => {
    const options = all(kind);
    const byFile = options.find((option) => stem(option.file) === id || option.name === id);
    const near = byFile ?? closest(id, options, (option) => option.id) ?? closest(id, options, (option) => stem(option.file)) ?? closest(id, options, (option) => option.name);
    if (byFile && kit.naming === "names")
      return `Use "${byFile.id}". The build puts "${byFile.id.slice(0, byFile.id.length - stem(byFile.file).length)}" before the file name, and the import replaces only the full id.`;
    if (near) return `Did you mean "${near.id}" (${near.name})?`;
    if (options.length === 0) return `The kit holds no ${NOUN[kind]}. Add it, or take this out.`;
    return `The kit holds ${list(options.map((option) => `"${option.id}" (${option.name})`), 4)}.`;
  };

  // Agents, automations and teams that name another item.
  for (const item of kit.items) {
    const said = new Set<string>();
    for (const ref of item.refs) {
      const ok = has(ref.wants, ref.id) || (ref.wants === "project" && projects.has(ref.id));
      wires.push({ from: item.id, to: ref.id, ok, label: label(item, ref.wants) });
      if (ok || said.has(ref.id)) continue;
      said.add(ref.id);
      findings.push({
        rule: "missing-link",
        level: "loose",
        file: item.file,
        what: `The ${NOUN[item.kind]} "${item.name}" uses ${NOUN[ref.wants]} "${ref.id}", which is not in the kit (${ref.at}).`,
        fix: suggest(ref.wants, ref.id),
      });
    }
  }

  const uses = kit.apps.map((app) => ({ app, use: readAppCode(app.files) }));
  let unread = 0;
  for (const { app, use } of uses) {
    unread += use.dynamic.length;
    const at = (file: string) => (app.file.endsWith("/") ? app.file + file : `${app.file} › ${file}`);
    if (app.id !== "default")
      findings.push({
        rule: "app-id",
        level: "loose",
        file: app.file,
        what: `This app gets the id "${app.id}". Taskade opens only the app with the id "default", so the customer sees the empty start page.`,
        fix: kit.naming === "names" ? 'The template puts "app-" before the file name. Use the patched template, or change appId to "default" in dist/workspace.json.' : 'Change the app id to "default".',
      });
    if (app.files.size > 0 && !app.files.has("src/main.tsx"))
      findings.push({
        rule: "missing-entry",
        level: "loose",
        file: app.file,
        what: "src/main.tsx is missing, so the app does not build.",
        fix: "Add it before the import. Taskade protects this file, so it cannot be added later.",
      });
    checkRefs(app, use, at);
    checkFields(use, at);

    for (const { file, line } of use.parentFilters) {
      const near = kit.projects.filter((project) => use.refs.some((ref) => ref.id === project.id && ref.file === file));
      if ((near.length ? near : kit.projects).some((project) => project.nested)) continue;
      findings.push({
        rule: "parent-filter",
        level: "loose",
        file: at(file),
        line,
        what: "This keeps only the rows that have a parent. In a flat list no row has one, so the page stays empty.",
        fix: "Use every row, or leave out rows by a field value.",
      });
    }
    for (const { from, file, line } of use.missingImports)
      if (!/^@\/(components\/(ui|ai-elements|blocks)|lib|hooks|styles)(\/|$)/.test(from))
        findings.push({
          rule: "missing-import",
          level: "loose",
          file: at(file),
          line,
          what: `"${from}" is not a file of this app.`,
          fix: "Add the file, or correct the path. A wrong import stops the whole app from building.",
        });
    for (const { file, reason } of use.broken)
      findings.push({ rule: "unreadable", level: "loose", file: at(file), what: `This code does not parse (${reason}).`, fix: "Fix the syntax, then check again." });

    const readsProject = use.refs.some((ref) => ref.wants === "project") || use.dynamic.some((ref) => ref.wants === "project");
    const lists = kit.projects.filter((project) => project.kind === "project");
    if (!readsProject && lists.length > 0 && app.files.size > 0)
      findings.push({
        rule: "unplugged-app",
        level: "loose",
        file: app.file,
        what: `The app reads none of the ${plural(lists.length, "project")} in the kit (${list(lists.map((project) => project.name), 3)}), so a change in Taskade never shows on the page.`,
        fix: `Read the rows with getNodes("${lists[0].id}") from "@/lib/genesis-data", or fetch("/api/taskade/projects/${lists[0].id}/nodes").`,
      });
  }

  function checkRefs(app: App, use: AppUse, at: (file: string) => string) {
    const said = new Set<string>();
    for (const ref of use.refs) {
      const kind = KIND_FOR[ref.wants];
      if (ref.wants === "publicAgent") {
        // The public id of an agent is not an item id, so no kit can hold it.
        if (said.has(`public ${ref.id}`)) continue;
        said.add(`public ${ref.id}`);
        findings.push({
          rule: "borrowed-agent",
          level: "look",
          file: at(ref.file),
          line: ref.line,
          what: `publicAgentId="${ref.id}" is the public link of one agent in one workspace, and it is not part of the kit.`,
          fix: "After the import, put in the public id of the new agent, or leave publicAgentId out.",
        });
        continue;
      }
      const ok = has(kind, ref.id);
      wires.push({ from: app.id, to: ref.id, ok, label: ref.writes ? "saves to" : kind === "project" ? "reads" : kind === "agent" ? "talks to" : "starts" });
      const key = `${kind} ${ref.id}`;
      if (ok || said.has(key)) continue;
      said.add(key);
      const other = (["project", "agent", "automation"] as const).find((option) => option !== kind && has(option, ref.id));
      findings.push({
        rule: kind === "project" ? "missing-project" : kind === "agent" ? "missing-agent" : "missing-automation",
        level: "loose",
        file: at(ref.file),
        line: ref.line,
        what: other
          ? `The app uses "${ref.id}" as ${article(kind)}, but it is the id of ${article(other)}.`
          : `The app uses ${NOUN[kind]} "${ref.id}", which is not in the kit.`,
        fix: suggest(kind, ref.id),
      });
    }
  }

  function checkFields(use: AppUse, at: (file: string) => string) {
    const named = kit.projects.filter((project) => use.refs.some((ref) => ref.wants === "project" && ref.id === project.id));
    const said = new Set<string>();
    for (const field of use.fields) {
      const keys = field.keys.filter((key) => !builtIn(key));
      // A fallback to the row's own text always gives something to show.
      if (keys.length === 0 || keys.length < field.keys.length) continue;
      const exact = field.project ? projects.get(field.project) : undefined;
      if (field.project && !exact) continue; // Already reported as a missing project.
      const where = exact ? [exact] : named.length ? named : kit.projects;
      if (where.length === 0) continue;
      const results = keys.map((key) => find(key, where));
      if (results.includes("found")) continue;
      const signature = `${keys.join("|")} ${exact?.id ?? ""} ${field.writes}`;
      if (said.has(signature)) continue;
      said.add(signature);
      findings.push(fieldFinding(field, keys, where, results.includes("twin"), at));
    }
  }

  return { kit, findings: findings.sort((a, b) => rank(a) - rank(b)), wires: unique(wires), unread, uses };
}

/** The faults that take the whole app away come first, and the ones to look at come last. */
const FIRST: Rule[] = ["field-shape", "app-id", "missing-entry", "missing-import", "unplugged-app", "missing-project"];
const rank = (finding: Finding) => {
  const place = FIRST.indexOf(finding.rule);
  return (finding.level === "look" ? 100 : 0) + (place < 0 ? FIRST.length : place);
};

const article = (kind: ItemKind) => (/^[aeiou]/.test(NOUN[kind]) ? `an ${NOUN[kind]}` : `a ${NOUN[kind]}`);

/** Keys that every row has, whatever fields the project defines. */
const builtIn = (key: string) => /^\/(text|format|completed|attributes\/(?!@))/.test(key) || ["id", "content", "parentId"].includes(key);

/** "twin" means two fields share the name, so Taskade leaves the name out of the row. */
function find(key: string, where: Project[]): "found" | "twin" | "missing" {
  const stored = key.replace(/^\/attributes\//, "");
  let twin = false;
  for (const project of where) {
    if (stored.startsWith("@") && project.fields.some((field) => field.key === stored)) return "found";
    const same = project.fields.filter((field) => field.name === key);
    if (same.length === 1) return "found";
    if (same.length > 1) twin = true;
  }
  return twin ? "twin" : "missing";
}

function fieldFinding(field: FieldUse, keys: string[], where: Project[], twin: boolean, at: (file: string) => string): Finding {
  const fields = where.flatMap((project) => project.fields);
  const near = closest(keys[0].replace(/^\/attributes\/@?/, ""), fields, (option) => (keys[0].startsWith("/attributes/") ? option.key : option.name));
  const which = where.length === 1 ? `"${where[0].name}"` : `the ${where.length} projects the app uses`;
  const names = keys.map((key) => `"${key}"`).join(" or ");
  const holds = fields.length ? `Fields there: ${list([...new Set(fields.map((option) => option.name || option.key))])}.` : "No project there has any fields yet, so add them to the project file.";
  if (twin)
    return {
      rule: "twin-field",
      level: "loose",
      file: at(field.file),
      line: field.line,
      what: `Two fields of ${which} are called ${names}, and then neither can be used by name.`,
      fix: "Rename one of them, or use the stored key, such as /attributes/@name.",
    };
  return {
    rule: "missing-field",
    level: "loose",
    file: at(field.file),
    line: field.line,
    what: field.writes ? `The app saves ${names}, which is not a field of ${which}, so that value is lost.` : `The app reads ${names}, which is not a field of ${which}, so it shows nothing.`,
    fix: near ? `Did you mean "${near.name || near.key}"? ${holds}` : holds,
  };
}

function label(item: Item, wants: ItemKind): string {
  if (item.kind === "team") return "includes";
  if (wants === "agent") return "asks";
  if (wants === "automation") return "can start";
  return item.kind === "agent" ? "knows" : "uses";
}

function unique(wires: Wire[]): Wire[] {
  const seen = new Set<string>();
  return wires.filter((wire) => {
    const key = `${wire.from}|${wire.to}|${wire.label}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}
