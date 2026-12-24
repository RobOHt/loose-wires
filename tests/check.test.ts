import { describe, expect, it } from "vitest";
import { check, type Rule } from "../src/check.ts";
import { kitFromBundle, kitFromFiles } from "../src/kit.ts";

const row = (id: string, text: string, attributes: Record<string, unknown> = {}, children: unknown[] = []) => ({ type: "text", id, text: { ops: [{ insert: `${text}\n` }] }, attributes, children });
const list = (fields: Record<string, unknown>, rows: unknown[]) => ({ type: "root", fields, children: [row("title", "Nets", {}, rows)] });
const FIELDS = {
  "@net": { type: "string", displayName: "Net" },
  "@mesh": { type: "number", displayName: "Mesh mm" },
  "@state": { type: "Select", displayName: "Status", options: { in: { id: "in", name: "In repair" }, out: { id: "out", name: "Ready" } } },
  "@due": { type: "DateTime", title: "Due" },
};
const ROW = row("r1", "Alpha", { "@net": "Alpha net", "@mesh": 130, "@state": { type: "Select", optionId: "in" }, "@due": { type: "DateTime", dateTime: { date: "2027-01-31" } } });
const MAIN = `import "./index.css"; import App from "./App";`;
const APP = `import { createNode, getFieldValue, getNodes } from "@/lib/genesis-data";
const NETS = "proj-nets";
export default function App() {
  getNodes(NETS).then((rows) => rows.map((row) => getFieldValue(row, "Status")));
  return <button onClick={() => createNode(NETS, { Net: "New", Status: "Ready" })}>Add</button>;
}`;

type Files = Record<string, unknown>;
/** A kit made by hand from the template, with one change. */
function kit(change: Files = {}, app: Record<string, string | null> = {}) {
  const source = { "main.tsx": MAIN, "index.css": "", "App.tsx": APP, ...app };
  const files: Files = {
    "manifest.json": { formatVersion: "1.0", name: "Nets", version: "1.0.0" },
    "projects/nets.json": list(FIELDS, [ROW]),
    "agents/helper.json": { version: "1", name: "Helper", commands: [], variables: {}, addToKnowledgeProjectVariables: [{ id: "proj-nets" }] },
    "apps/nets.json": { src: { directory: Object.fromEntries(Object.entries(source).filter(([, text]) => text != null).map(([name, contents]) => [name, { file: { contents } }])) } },
    ...change,
  };
  return check(kitFromFiles(new Map(Object.entries(files).map(([path, data]) => [path, JSON.stringify(data)]))));
}
/** All findings but the app id, which every kit from the unpatched template has. */
const others = (report: ReturnType<typeof kit>) => report.findings.filter((finding) => finding.rule !== "app-id");
const one = (report: ReturnType<typeof kit>, rule: Rule) => {
  const found = others(report);
  expect(found.map((finding) => finding.rule)).toEqual([rule]);
  return `${found[0].what} ${found[0].fix}`;
};

describe("a kit made by hand", () => {
  it("has nothing loose but the app id that the template gives it", () => {
    const report = kit();
    expect(report.findings.map((finding) => finding.rule)).toEqual(["app-id"]);
    expect(report.wires.every((wire) => wire.ok)).toBe(true);
    expect(report.wires.map((wire) => `${wire.from} ${wire.label} ${wire.to}`).sort()).toEqual(["agent-helper knows proj-nets", "app-nets reads proj-nets", "app-nets saves to proj-nets"]);
  });
  it("has nothing loose when it comes from the patched template", () => {
    expect(kit({ "scripts/assemble.ts": "return kind.dir === 'apps' ? 'default' : name" }).findings).toEqual([]);
  });
  it("explains a file name used in place of an id", () => {
    expect(one(kit({}, { "App.tsx": APP.replace('"proj-nets"', '"nets"') }), "missing-project")).toContain('Use "proj-nets"');
  });
  it("follows an id through another file and a helper function", () => {
    const report = kit({}, {
      "ids.ts": `export const IDS = { nets: "proj-net" } as const;`,
      "rows.ts": `import { getNodes } from "@/lib/genesis-data"; export const useRows = (id: string) => getNodes(id);`,
      "App.tsx": `import { IDS } from "./ids"; import { useRows } from "./rows"; export default function App() { useRows(IDS.nets); return null; }`,
    });
    const text = one(report, "missing-project");
    expect(text).toContain('"proj-net"');
    expect(text).toContain('Did you mean "proj-nets"');
    expect(others(report)[0]).toMatchObject({ file: "apps/nets.json › src/App.tsx", line: 1 });
  });
  it("reads ids out of a gateway address", () => {
    const text = one(kit({}, { "App.tsx": "const ID = 'proj-old'; export default () => { fetch(`/api/taskade/projects/${ID}/nodes`); return null; };" }), "missing-project");
    expect(text).toContain('"proj-old"');
  });
  it("does not count an id in a comment", () => {
    expect(others(kit({}, { "App.tsx": `// getNodes("proj-old")\n${APP}` }))).toEqual([]);
  });
  it("finds a column that the app reads and the list does not have", () => {
    expect(one(kit({}, { "App.tsx": APP.replace('getFieldValue(row, "Status")', 'getFieldValue(row, "State")') }), "missing-field")).toContain("shows nothing");
  });
  it("accepts a column when any of the names it falls back to exists", () => {
    expect(others(kit({}, { "App.tsx": APP.replace('getFieldValue(row, "Status")', 'getFieldValue(row, "State", "Status")') }))).toEqual([]);
  });
  it("finds a column that a form saves and the list does not have", () => {
    expect(one(kit({}, { "App.tsx": APP.replace('Status: "Ready"', 'State: "Ready"') }), "missing-field")).toContain("that value is lost");
  });
  it("finds an app that reads no list", () => {
    expect(one(kit({}, { "App.tsx": "export default () => null;" }), "unplugged-app")).toContain('getNodes("proj-nets")');
  });
  it("finds a missing entry file and a missing import", () => {
    expect(one(kit({}, { "main.tsx": null }), "missing-entry")).toContain("cannot be added later");
    expect(one(kit({}, { "index.css": null }), "missing-import")).toContain('"./index.css"');
  });
  it("finds an agent that names a list the kit does not hold", () => {
    expect(one(kit({ "agents/helper.json": { version: "1", name: "Helper", commands: [], addToKnowledgeProjectVariables: [{ id: "proj-gone" }] } }), "missing-link")).toContain('"proj-gone"');
  });
  it("warns when one id begins with another", () => {
    const report = kit({ "projects/nets2.json": list(FIELDS, [ROW]) }, { "App.tsx": `${APP}\ngetNodes("proj-nets2");` });
    expect(one(report, "id-in-id")).toContain('"proj-nets2" begins with the id "proj-nets"');
  });
  it("filters on parentId are wrong in a flat list, and fine in a nested one", () => {
    const app = { "App.tsx": APP.replace("rows.map(", "rows.filter((row) => row.parentId !== null).map(") };
    expect(one(kit({}, app), "parent-filter")).toContain("page stays empty");
    expect(others(kit({ "projects/nets.json": list(FIELDS, [row("p", "Group", {}, [ROW])]) }, app))).toEqual([]);
  });
});

describe("values that import and then show as nothing", () => {
  const cell = (attributes: Record<string, unknown>, fields: Record<string, unknown> = FIELDS) => kit({ "projects/nets.json": list(fields, [row("r1", "Alpha", attributes)]) });
  it.each([
    ["a choice as text", { "@state": "in" }, '"optionId": "in"'],
    ["a choice by its name", { "@state": "Ready" }, '"optionId": "out"'],
    ["an unknown choice", { "@state": { type: "Select", optionId: "lost" } }, "in, out"],
    ["a date as text", { "@due": "2027-01-31" }, '"date": "2027-01-31"'],
    ["words in a number column", { "@mesh": "wide" }, "Write a number"],
    ["a key with its path", { "/attributes/@net": "Alpha" }, 'Write the key as "@net"'],
  ])("%s", (_, attributes, fix) => expect(one(cell(attributes), "value-shape")).toContain(fix));
  it.each([
    ["a field with no type", { ...FIELDS, "@x": { id: "@x", data: { type: "string" } } }, "refuses the whole kit"],
    ["a field type that apps cannot use", { ...FIELDS, "@x": { type: "text", displayName: "Note" } }, "stays empty"],
    ["a choice field without options", { ...FIELDS, "@x": { type: "Select", displayName: "Kind" } }, "cannot read"],
  ])("%s", (_, fields, text) => expect(one(cell({}, fields), "field-shape")).toContain(text));
  it("says nothing about the shapes that work", () => {
    const fields = { ...FIELDS, "@state": { ...FIELDS["@state"], options: Object.values(FIELDS["@state"].options) } };
    expect(others(cell({ "@net": 42, "@mesh": "7", "@state": { type: "Select", optionId: "out" }, "@due": { type: "DateTime", dateTime: { date: "2027-01-31", time: "09:30:00" } } }, fields))).toEqual([]);
  });
});

describe("a kit exported from Taskade", () => {
  const items = {
    Pj8sK2nV4wQx6ZbE: { type: "space-bundle-project-item", rank: "a0", projectId: "Pj8sK2nV4wQx6ZbE", root: list(FIELDS, [ROW]) },
    default: { type: "space-bundle-app-item", rank: "a1", appId: "default", files: { src: { directory: { "main.tsx": { file: { contents: MAIN } }, "index.css": { file: { contents: "" } }, "App.tsx": { file: { contents: APP.replace("proj-nets", "Pj8sK2nV4wQx6ZbE") } } } } } },
  };
  it("is clean when everything fits, in each wrapper that the API uses", () => {
    for (const wrapped of [{ version: "1", items }, { ok: true, item: { version: "1", items } }, { workspaceId: "w", bundleData: { version: "1", items } }]) expect(check(kitFromBundle(wrapped)).findings).toEqual([]);
  });
  it("reports a public agent link as something to look at, not as loose", () => {
    const app = structuredClone(items.default);
    app.files.src.directory["App.tsx"].file.contents += `\nexport const Chat = () => <FloatingAgentChat publicAgentId="01KQSB1291DY80ECQSC1ZHFYDM" />;`;
    expect(check(kitFromBundle({ version: "1", items: { ...items, default: app } })).findings).toMatchObject([{ rule: "borrowed-agent", level: "look" }]);
  });
  it("refuses something that is not a kit", () => {
    expect(() => kitFromBundle({ name: "x" })).toThrow(/no "items"/);
    expect(() => kitFromFiles(new Map([["readme.md", "hello"], ["b.txt", ""]]))).toThrow(/not an App Kit/);
  });
});
