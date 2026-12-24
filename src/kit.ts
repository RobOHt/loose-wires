// Reads an App Kit into one plain model, whatever form it comes in:
//   - the folders that "Export to GitHub" writes, or that a .tsk / .zip archive holds
//   - the folders of taskade/app-kit-template, where a file name is not yet an item id
//   - one SpaceBundleData JSON file (dist/workspace.json, or an API export)
// It only reads files it is given. It never calls Taskade.

export type ItemKind = "project" | "template" | "agent" | "automation" | "team" | "app";

export interface Field {
  /** The stored key, for example "@statu". The app reads it as "/attributes/@statu". */
  key: string;
  name: string;
  type: string;
  choices: string[];
}

export interface Project {
  kind: "project" | "template";
  id: string;
  file: string;
  name: string;
  fields: Field[];
  /** Nodes that hold at least one field value. */
  rows: number;
  /** All nodes below the title, whether or not they hold a field value. */
  nodes: number;
  /** At least one row sits below another row, so a filter on parentId can be right. */
  nested: boolean;
  /** Fields and values that Taskade imports and then shows as nothing. */
  faults: ValueFault[];
}

export interface ValueFault {
  /** "refused": the import says no. "unreadable": every read of the list fails. "blank": an empty cell. */
  effect: "refused" | "unreadable" | "blank";
  field: string;
  /** How many rows have it. Zero when the field itself is wrong. */
  rows: number;
  /** The first wrong value, as written in the file. */
  sample?: string;
  fix: string;
}

/** An item id that an agent, automation or team names, and where in its JSON it does so. */
export interface ItemRef {
  id: string;
  wants: ItemKind;
  at: string;
}

export interface Item {
  kind: "agent" | "automation" | "team";
  id: string;
  file: string;
  name: string;
  refs: ItemRef[];
  /** Automations only: "WEBHOOK", "FORM", or the name of the trigger piece. */
  trigger?: string;
}

export interface App {
  id: string;
  file: string;
  /** Path inside the app, such as "src/App.tsx", to its text. Binary files are left out. */
  files: Map<string, string>;
}

export interface Kit {
  /** "ids": file names are item ids. "names": ids are made from file names with a prefix. */
  naming: "ids" | "names";
  name: string;
  projects: Project[];
  items: Item[];
  apps: App[];
  /** Files that could not be read, with the reason. */
  problems: { file: string; reason: string }[];
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Obj = { [key: string]: Json };

const isObj = (value: unknown): value is Obj => typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** The prefix that `npm run assemble` in taskade/app-kit-template puts before a file name. */
export const PREFIX: Record<ItemKind, string> = {
  project: "proj-",
  template: "template-",
  agent: "agent-",
  automation: "flow-",
  team: "team-",
  app: "app-",
};

const FOLDERS: [string, ItemKind][] = [
  ["projects", "project"],
  ["templates", "template"],
  ["agents", "agent"],
  ["automations", "automation"],
  ["agent-teams", "team"],
];

function textOf(node: Json): string {
  if (!isObj(node) || !isObj(node.text) || !Array.isArray(node.text.ops)) return "";
  return node.text.ops.map((op) => (isObj(op) ? str(op.insert) : "")).join("").trim();
}

function readProject(kind: "project" | "template", id: string, file: string, data: Json): Project {
  // A project file is either the root itself, or a wrapper with the root inside.
  const root = isObj(data) && isObj(data.root) ? data.root : data;
  if (!isObj(root) || root.type !== "root") throw new Error('expected a project root with "type": "root"');
  const fields: Field[] = Object.entries(isObj(root.fields) ? root.fields : {}).map(([key, raw]) => {
    const field = isObj(raw) ? raw : {};
    const options = isObj(field.options) ? Object.values(field.options) : [];
    return {
      key: key.replace(/^\/attributes\//, ""),
      name: str(field.displayName) || str(field.title),
      type: str(field.type) || "unknown",
      choices: options.map((option) => (isObj(option) ? str(option.name) || str(option.id) : "")).filter(Boolean),
    };
  });
  let rows = 0;
  let nodes = 0;
  let nested = false;
  const top = Array.isArray(root.children) ? root.children : [];
  const faults = fieldFaults(isObj(root.fields) ? root.fields : {});
  const blanks = new Map<string, ValueFault>();
  const walk = (node: Json, depth = 0) => {
    if (!isObj(node)) return;
    nodes += 1;
    if (depth > 0) nested = true;
    for (const [key, value] of Object.entries(isObj(node.attributes) ? node.attributes : {})) {
      const fix = valueFix(isObj(root.fields) ? root.fields : {}, key, value);
      if (!fix) continue;
      const known = blanks.get(key);
      if (known) known.rows += 1;
      else blanks.set(key, { effect: "blank", field: key, rows: 1, sample: JSON.stringify(value).slice(0, 80), fix });
    }
    const attributes = isObj(node.attributes) ? Object.keys(node.attributes) : [];
    if (attributes.some((key) => fields.some((field) => field.key === key.replace(/^\/attributes\//, "")))) rows += 1;
    if (Array.isArray(node.children)) for (const child of node.children) walk(child, depth + 1);
  };
  const title = top[0];
  if (isObj(title) && Array.isArray(title.children)) for (const child of title.children) walk(child);
  return { kind, id, file, name: textOf(title ?? null) || id, fields, rows, nodes, nested, faults: [...faults, ...blanks.values()] };
}

/** The four field types that an app gets values for. The import takes any other type and shows nothing. */
export const FIELD_TYPES = ["string", "number", "Select", "DateTime"];

/** Choices by id. Taskade reads them from an object or from a list, and each needs an id and a name. */
function choices(field: Obj): Map<string, string> {
  const list = isObj(field.options) || Array.isArray(field.options) ? Object.values(field.options as Obj) : [];
  return new Map(list.flatMap((option) => (isObj(option) && str(option.id) && str(option.name) ? [[str(option.id), str(option.name)] as const] : [])));
}

function fieldFaults(fields: Obj): ValueFault[] {
  return Object.entries(fields).flatMap(([key, raw]): ValueFault[] => {
    const field = isObj(raw) ? raw : {};
    const sample = JSON.stringify(raw).slice(0, 80);
    if (typeof field.type !== "string")
      return [{ effect: "refused", field: key, rows: 0, sample, fix: '"type" is missing. Write { "type": "string", "displayName": "..." }.' }];
    if (!FIELD_TYPES.includes(field.type))
      return [{ effect: "blank", field: key, rows: 0, sample, fix: `The type has to be "string", "number", "Select" or "DateTime", not "${field.type}".` }];
    if (field.type === "Select" && choices(field).size === 0)
      return [{ effect: "unreadable", field: key, rows: 0, sample, fix: 'Give it options, such as { "open": { "id": "open", "name": "Open", "color": "#0ea5e9", "rank": "0" } }.' }];
    return [];
  });
}

/** What to write instead of a value that would show as an empty cell, or null when it is fine. */
function valueFix(fields: Obj, key: string, value: Json): string | null {
  const stored = key.replace(/^\/attributes\//, "");
  const field = fields[stored];
  if (!isObj(field)) return null; // Other attributes, such as notes and due dates, are not fields.
  if (stored !== key) return `Write the key as "${stored}".`;
  if (value == null || !FIELD_TYPES.includes(str(field.type))) return null;
  if (field.type === "string") return typeof value === "string" || typeof value === "number" ? null : "Write plain text.";
  if (field.type === "number") {
    const number = isObj(value) ? value.value : value;
    return number !== "" && Number.isFinite(Number(number)) ? null : "Write a number.";
  }
  if (field.type === "Select") {
    const options = choices(field);
    if (options.size === 0) return null; // Reported with the field.
    if (isObj(value) && value.type === "Select" && options.has(str(value.optionId))) return null;
    const meant = isObj(value) ? (value.optionId ?? value.value ?? value.id) : value;
    const id = [...options].find(([id, name]) => id === meant || name === meant)?.[0];
    return `Write { "type": "Select", "optionId": ${id ? JSON.stringify(id) : "..."} }${id ? "." : `, with one of the ids ${[...options.keys()].join(", ")}.`}`;
  }
  if (isObj(value) && value.type === "DateTime" && isObj(value.dateTime) && /^\d{4}-\d{2}-\d{2}$/.test(str(value.dateTime.date))) return null;
  const date = JSON.stringify(value).match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? "2027-01-31";
  return `Write { "type": "DateTime", "dateTime": { "date": "${date}" } }.`;
}

/** Places where the product's own exports hold the id of another item. */
const REF_PATHS: [RegExp, ItemKind][] = [
  // An export wraps the id in an object. A kit made by hand often has the plain id.
  [/\.settings\.input\.projectId(\.id)?$/, "project"],
  [/\.settings\.input\.agentId(\.id)?$/, "agent"],
  [/^\.toolbox\[\d+\]\.config\.flowId\.id$/, "automation"],
  [/^\.addToKnowledgeProjectVariables\[\d+\]\.id$/, "project"],
];

function readRefs(kind: Item["kind"], data: Json): ItemRef[] {
  const refs: ItemRef[] = [];
  if (kind === "team") {
    const ids = isObj(data) && Array.isArray(data.agentIds) ? data.agentIds : [];
    ids.forEach((id, i) => refs.push({ id: str(id), wants: "agent", at: `agentIds[${i}]` }));
    return refs;
  }
  const walk = (value: Json, path: string) => {
    if (typeof value === "string") {
      const hit = REF_PATHS.find(([pattern]) => pattern.test(path));
      if (hit && value) refs.push({ id: value, wants: hit[1], at: path.slice(1) });
    } else if (Array.isArray(value)) value.forEach((child, i) => walk(child, `${path}[${i}]`));
    else if (isObj(value)) for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`);
  };
  walk(data, "");
  return refs;
}

function readItem(kind: Item["kind"], id: string, file: string, data: Json): Item {
  if (!isObj(data)) throw new Error("expected a JSON object");
  const item: Item = { kind, id, file, name: str(data.name) || str(data.flowTitle) || id, refs: readRefs(kind, data) };
  if (kind === "automation" && isObj(data.trigger)) {
    const settings = isObj(data.trigger.settings) ? data.trigger.settings : {};
    item.trigger = str(settings.triggerName) || str(data.trigger.type);
  }
  return item;
}

/** Flattens a FileSystemTree ({ name: { file } | { directory } }) into path and text pairs. */
function flatten(tree: Json, into: Map<string, string>, at = ""): void {
  if (!isObj(tree)) return;
  for (const [name, node] of Object.entries(tree)) {
    if (!isObj(node)) continue;
    const path = at ? `${at}/${name}` : name;
    if (isObj(node.file)) {
      if (typeof node.file.contents === "string") into.set(path, node.file.contents);
    } else flatten(node.directory ?? null, into, path);
  }
}

function emptyKit(naming: Kit["naming"], name: string): Kit {
  return { naming, name, projects: [], items: [], apps: [], problems: [] };
}

function add(kit: Kit, kind: ItemKind, id: string, file: string, data: Json): void {
  try {
    if (kind === "project" || kind === "template") kit.projects.push(readProject(kind, id, file, data));
    else if (kind !== "app") kit.items.push(readItem(kind, id, file, data));
  } catch (error) {
    kit.problems.push({ file, reason: (error as Error).message });
  }
}

/** Reads a SpaceBundleData object, the form that the JSON import accepts. */
export function kitFromBundle(raw: unknown, file = "workspace.json"): Kit {
  let bundle = raw as Json;
  // An API export wraps the bundle in "item", and an import request wraps it in "bundleData".
  if (isObj(bundle) && isObj(bundle.item)) bundle = bundle.item;
  if (isObj(bundle) && isObj(bundle.bundleData)) bundle = bundle.bundleData;
  if (!isObj(bundle) || !isObj(bundle.items)) throw new Error('not an App Kit bundle, because it has no "items"');
  // A bundle that the template built has ids such as proj-roadmap. An export has ids such as Pj8sK2nV4wQx6ZbE.
  const byHand = Object.keys(bundle.items).some((id) => id.startsWith(PREFIX.project) || id.startsWith(PREFIX.app));
  const kit = emptyKit(byHand ? "names" : "ids", str(bundle.name) || "App Kit");
  for (const [key, item] of Object.entries(bundle.items)) {
    if (!isObj(item)) continue;
    const at = `${file} › ${key}`;
    switch (item.type) {
      case "space-bundle-project-item":
        add(kit, "project", str(item.projectId) || key, at, item);
        break;
      case "space-bundle-template-item":
        add(kit, "template", str(item.projectId) || key, at, item);
        break;
      case "space-bundle-agent-item":
        add(kit, "agent", str(item.agentId) || key, at, item.template ?? null);
        break;
      case "space-bundle-flow-item":
        add(kit, "automation", str(item.flowId) || key, at, item.template ?? null);
        break;
      case "space-bundle-agent-team-item":
        add(kit, "team", str(item.agentTeamId) || key, at, item);
        break;
      case "space-bundle-app-item": {
        const files = new Map<string, string>();
        flatten(item.files ?? null, files);
        kit.apps.push({ id: str(item.appId) || key, file: at, files });
        break;
      }
    }
  }
  return kit;
}

/**
 * Reads the folders of a kit. `files` maps a path from the kit's root to its text.
 * Paths may share one leading folder, as in a GitHub archive.
 */
export function kitFromFiles(input: Map<string, string>): Kit {
  const files = stripCommonFolder(input);
  const only = files.size === 1 ? [...files][0] : undefined;
  if (only && only[0].endsWith(".json")) return kitFromBundle(JSON.parse(only[1]), only[0]);

  const has = [...files.keys()].some((path) => /^(projects|agents|automations|apps)\//.test(path));
  if (!has) {
    const bundle = files.get("workspace.json") ?? files.get("dist/workspace.json");
    if (bundle) return kitFromBundle(JSON.parse(bundle));
    throw new Error("no projects/, agents/, automations/ or apps/ folder here, so this is not an App Kit");
  }

  const manifest = readJson(files, "manifest.json");
  // The template's manifest has formatVersion. The manifest of a real export does not.
  const naming = isObj(manifest) && manifest.formatVersion != null ? "names" : "ids";
  // Kits exported with `npm run export` keep their ids, and the manifest lists them.
  const exported = isObj(manifest) && isObj(manifest.exportedItems) ? new Set(Object.keys(manifest.exportedItems)) : new Set();
  // The patched template builds the app as "default". Its own script says so.
  const fixed = /'apps' \? 'default'/.test(files.get("scripts/assemble.ts") ?? "");
  const idFor = (kind: ItemKind, stem: string) => (naming === "ids" || exported.has(stem) ? stem : kind === "app" && fixed ? "default" : PREFIX[kind] + stem);

  const kit = emptyKit(naming, isObj(manifest) ? str(manifest.name) || "App Kit" : "App Kit");
  for (const [folder, kind] of FOLDERS)
    for (const path of files.keys()) {
      const stem = path.match(new RegExp(`^${folder}/([^/]+)\\.json$`))?.[1];
      if (stem == null) continue;
      try {
        add(kit, kind, idFor(kind, stem), path, JSON.parse(files.get(path) ?? ""));
      } catch (error) {
        kit.problems.push({ file: path, reason: (error as Error).message });
      }
    }

  const folders = new Set<string>();
  for (const path of files.keys()) {
    const folder = path.match(/^apps\/([^/]+)\/./)?.[1];
    if (folder) folders.add(folder);
  }
  for (const name of folders) {
    const inside = new Map<string, string>();
    for (const [path, text] of files) if (path.startsWith(`apps/${name}/`)) inside.set(path.slice(`apps/${name}/`.length), text);
    kit.apps.push({ id: idFor("app", name), file: `apps/${name}/`, files: inside });
  }
  for (const path of files.keys()) {
    const name = path.match(/^apps\/([^/]+)\.json$/)?.[1];
    if (name == null || folders.has(name)) continue;
    try {
      const inside = new Map<string, string>();
      flatten(JSON.parse(files.get(path) ?? ""), inside);
      kit.apps.push({ id: idFor("app", name), file: path, files: inside });
    } catch (error) {
      kit.problems.push({ file: path, reason: (error as Error).message });
    }
  }
  return kit;
}

function readJson(files: Map<string, string>, path: string): Json {
  try {
    return JSON.parse(files.get(path) ?? "null");
  } catch {
    return null;
  }
}

function stripCommonFolder(files: Map<string, string>): Map<string, string> {
  if (files.has("manifest.json")) return files;
  const nested = [...files.keys()].filter((path) => /^[^/]+\/manifest\.json$/.test(path));
  if (nested.length !== 1) return files;
  const folder = nested[0].slice(0, -"manifest.json".length);
  if (![...files.keys()].every((path) => path.startsWith(folder))) return files;
  return new Map([...files].map(([path, text]) => [path.slice(folder.length), text]));
}
