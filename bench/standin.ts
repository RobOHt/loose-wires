// A local stand-in for two things Taskade does, so that kits can be tried without the service:
// the import of a JSON bundle, and the small gateway through which an app reads and saves rows.
// Every rule here was first seen on the real thing, in my own workspace, on December 24, 2026.
// docs/live-checks.md lists each check.
import { createHash } from "node:crypto";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Obj = { [key: string]: Json };
export interface Bundle {
  version: string;
  items: Record<string, Obj>;
}

const isObj = (value: unknown): value is Obj => typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown) => (typeof value === "string" ? value : "");

export interface Row {
  id: string;
  fieldValues: Record<string, string | number | boolean>;
  parentId: string | null;
  content?: string;
}
interface Field {
  key: string;
  name: string;
  type: string;
  options: Map<string, string>;
  /** A choice field without options. One of these makes every read of the project fail. */
  broken: boolean;
}
export interface LiveProject {
  id: string;
  /** The id it had in the kit. */
  was: string;
  name: string;
  fields: Field[];
  rows: Row[];
}
export interface Installed {
  projects: LiveProject[];
  /** Kit id to new id, for agents and automations. */
  others: Map<string, string>;
  /** Source of the app that Taskade opens, or null when no app has the id "default". */
  app: Map<string, string> | null;
  /** Source of the first app in the kit, whatever its id is. */
  anyApp: Map<string, string> | null;
  appId: string | null;
}

/** New ids look like Taskade's: 16 letters and digits. They are derived, so a run can be repeated. */
function newId(old: string): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return [...createHash("sha256").update(`id ${old}`).digest().subarray(0, 16)].map((byte) => alphabet[byte % alphabet.length]).join("");
}

function flatten(tree: Json, into: Map<string, string>, at = ""): Map<string, string> {
  if (isObj(tree))
    for (const [name, node] of Object.entries(tree)) {
      if (!isObj(node)) continue;
      const path = at ? `${at}/${name}` : name;
      if (isObj(node.file)) {
        if (typeof node.file.contents === "string") into.set(path, node.file.contents);
      } else flatten(node.directory ?? null, into, path);
    }
  return into;
}

function readFields(root: Obj): Field[] {
  return Object.entries(isObj(root.fields) ? root.fields : {}).map(([key, raw]) => {
    const field = isObj(raw) ? raw : {};
    // An object or a list both work, and each option needs its own id and name.
    const list = isObj(field.options) || Array.isArray(field.options) ? Object.values(field.options as Obj) : [];
    const options = new Map(list.flatMap((option) => (isObj(option) && str(option.id) && str(option.name) ? [[str(option.id), str(option.name)]] : [])) as [string, string][]);
    return { key, name: str(field.displayName) || str(field.title), type: str(field.type), options, broken: field.type === "Select" && field.options == null };
  });
}

/** What the gateway returns for a stored value, or undefined for an empty cell. */
function read(field: Field, raw: Json): string | number | undefined {
  if (field.type === "string") return typeof raw === "string" || typeof raw === "number" ? String(raw) : undefined;
  if (field.type === "number") {
    const value = isObj(raw) ? raw.value : raw;
    return value !== "" && value != null && Number.isFinite(Number(value)) ? Number(value) : undefined;
  }
  if (field.type === "Select") return isObj(raw) && raw.type === "Select" && field.options.has(str(raw.optionId)) ? str(raw.optionId) : undefined;
  if (field.type === "DateTime" && isObj(raw) && raw.type === "DateTime" && isObj(raw.dateTime) && str(raw.dateTime.date)) {
    const { date, time, timezone } = raw.dateTime;
    return str(date) + (str(time) ? `T${str(time)}${str(timezone) ? "+00:00" : ""}` : "");
  }
  return undefined; // Any other field type is imported, and its values never reach the app.
}

const textOf = (node: Obj): string =>
  isObj(node.text) && Array.isArray(node.text.ops) ? node.text.ops.map((op) => (isObj(op) ? str(op.insert) : "")).join("") : "";

/** A row as the gateway returns it, under both the stored key and the shown name of each field. */
function rowOf(node: Obj, fields: Field[], parentId: string | null, fallback: string): Row {
  const text = textOf(node);
  const row: Row = { id: str(node.id) || fallback, fieldValues: {}, parentId };
  for (const [key, raw] of Object.entries(isObj(node.attributes) ? node.attributes : {})) {
    const field = fields.find((option) => option.key === key);
    const value = field && read(field, raw);
    if (!field || value === undefined) continue;
    row.fieldValues[`/attributes/${field.key}`] = value;
    const twins = fields.filter((option) => option.name === field.name).length > 1;
    if (field.name && !twins) row.fieldValues[field.name] = field.options.get(String(value)) ?? value;
  }
  row.fieldValues["/text"] = text;
  row.fieldValues["/completed"] = node.completed === true;
  if (text.trim()) row.content = text.trim();
  return row;
}

/** What the import says no to, or null. Taskade answers 400 "Invalid bundle data: Required" to a field with no type. */
export function refuse(bundle: Bundle): string | null {
  for (const [id, item] of Object.entries(bundle.items)) {
    if (item.type !== "space-bundle-project-item" || !isObj(item.root) || !isObj(item.root.fields)) continue;
    for (const [key, field] of Object.entries(item.root.fields))
      if (!isObj(field) || typeof field.type !== "string") return `Invalid bundle data: Required (${id}, field ${key} has no type)`;
  }
  return null;
}

export function install(bundle: Bundle): Installed {
  const ids = new Map(Object.keys(bundle.items).map((id) => [id, newId(id)]));
  // The import swaps old ids for new ones one item at a time, as plain text. An id that begins
  // with the id of an earlier item is therefore changed halfway, and then points at nothing.
  const swap = (text: string) => {
    let out = text;
    for (const [old, now] of ids) if (old !== "default") out = out.split(old).join(now);
    return out;
  };
  const installed: Installed = { projects: [], others: new Map(), app: null, anyApp: null, appId: null };
  for (const [key, item] of Object.entries(bundle.items)) {
    const id = ids.get(key) ?? key;
    if (item.type === "space-bundle-project-item" && isObj(item.root)) {
      const fields = readFields(item.root);
      const rows: Row[] = [];
      const title = Array.isArray(item.root.children) ? item.root.children[0] : null;
      const walk = (nodes: Json, parentId: string | null) => {
        if (!Array.isArray(nodes)) return;
        for (const node of nodes) {
          if (!isObj(node)) continue;
          const row = rowOf(node, fields, parentId, `row-${rows.length}`);
          rows.push(row);
          walk(node.children ?? null, row.id);
        }
      };
      if (isObj(title)) walk(title.children ?? null, null);
      installed.projects.push({ id, was: key, name: isObj(title) ? textOf(title).trim() : key, fields, rows });
    } else if (item.type === "space-bundle-app-item") {
      const files = new Map([...flatten(item.files ?? null, new Map())].map(([path, text]) => [path, swap(text)]));
      if (!installed.anyApp) [installed.anyApp, installed.appId] = [files, str(item.appId) || key];
      if ((str(item.appId) || key) === "default") installed.app = files;
    } else installed.others.set(key, id);
  }
  return installed;
}

export interface Call {
  method: string;
  path: string;
  status: number;
  body?: Json;
  ignored?: string[];
  gone?: string[];
}

/** Answers one request to /api/taskade/*, and keeps what the app asked for. */
export function gateway(installed: Installed, calls: Call[]) {
  let added = 0;
  return (method: string, path: string, text: string): { status: number; body: Json } => {
    const answer = (status: number, body: Json, extra: Partial<Call> = {}) => {
      calls.push({ method, path, status, ...extra });
      return { status, body };
    };
    const missing = (what: string) =>
      answer(404, { ok: false, message: `${what} not found`, code: "NOT_FOUND", statusMessage: "Not Found" });
    const match = path.match(/^\/api\/taskade\/projects\/([^/?]+)\/nodes(?:\/([^/?]+))?/);
    if (!match) {
      if (/^\/api\/taskade\/agents\//.test(path)) return missing("Public agent");
      return missing("Route");
    }
    const project = installed.projects.find((option) => option.id === decodeURIComponent(match[1]));
    if (!project) return missing("Project");
    if (project.fields.some((field) => field.broken))
      return answer(500, { ok: false, message: "Cannot convert undefined or null to object", details: "Cannot convert undefined or null to object" });
    if (method === "GET") return answer(200, { ok: true, payload: { nodes: structuredClone(project.rows) as unknown as Json } });

    const rowId = match[2] ? decodeURIComponent(match[2]) : null;
    if (method === "DELETE") {
      project.rows = project.rows.filter((row) => row.id !== rowId);
      return answer(200, { ok: true });
    }
    let body: Json = null;
    try {
      body = JSON.parse(text || "null");
    } catch {
      return answer(400, { ok: false, message: "Invalid JSON", code: "BAD_REQUEST" });
    }
    if (!isObj(body)) return answer(400, { ok: false, message: "Invalid body", code: "BAD_REQUEST" });

    const ignored: string[] = [];
    // Values that the answer calls saved, and that are gone all the same.
    const gone: string[] = [];
    const values: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(body)) {
      if (key === "parentId" || value == null) continue;
      if (key === "/text") {
        values["/text"] = String(value);
        continue;
      }
      const stored = key.replace(/^\/attributes\//, "");
      const named = project.fields.filter((field) => field.name === key);
      const field = (stored !== key ? project.fields.find((option) => option.key === stored) : undefined) ?? (named.length === 1 ? named[0] : undefined);
      if (!field) {
        ignored.push(key);
        continue;
      }
      if (!["string", "number", "Select", "DateTime"].includes(field.type))
        return answer(501, { ok: false, message: `Field type ${field.type} is not supported`, code: "NOT_IMPLEMENTED", statusMessage: "Not Implemented" }, { body });
      let kept: string | number | undefined;
      if (field.type === "Select") {
        const option = [...field.options].find(([id, name]) => id === value || name === value);
        if (!option) {
          ignored.push(key);
          continue;
        }
        kept = option[0];
      } else if (field.type === "number") kept = typeof value === "boolean" || String(value).trim() === "" || !Number.isFinite(Number(value)) ? undefined : Number(value);
      else if (field.type === "DateTime") kept = typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? (value.length === 10 ? `${value}T00:00:00` : value.length === 16 ? `${value}:00` : value) : undefined;
      else kept = typeof value === "string" ? value : undefined;
      if (kept === undefined) {
        if (value !== "") gone.push(key);
        continue;
      }
      values[`/attributes/${field.key}`] = kept;
      if (field.name && named.length <= 1) values[field.name] = field.options.get(String(kept)) ?? kept;
    }
    if (rowId) {
      const row = project.rows.find((option) => option.id === rowId);
      if (!row) return missing("Row");
      Object.assign(row.fieldValues, values);
      return answer(200, { ok: true, payload: { node: { id: rowId }, ignoredKeys: ignored } }, { body, ignored, gone });
    }
    const row: Row = { id: `added-${++added}`, fieldValues: { "/completed": false, ...values }, parentId: null };
    if (str(values["/text"]).trim()) row.content = str(values["/text"]).trim();
    project.rows.push(row);
    return answer(200, { ok: true, payload: { node: { id: row.id }, ignoredKeys: ignored } }, { body, ignored, gone });
  };
}
