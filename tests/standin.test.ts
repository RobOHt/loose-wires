import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gateway, install, refuse, type Bundle, type Call } from "../bench/standin.ts";

const root = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, "live", `${name}.root.json`), "utf8"));
const kit = (list: unknown, app?: string, id = "default"): Bundle => ({
  version: "1",
  items: {
    "proj-edge": { type: "space-bundle-project-item", rank: "a0", projectId: "proj-edge", root: list as never },
    ...(app == null ? {} : { [id]: { type: "space-bundle-app-item", rank: "a1", appId: id, files: { src: { directory: { "App.tsx": { file: { contents: app } } } } } } }),
  },
});
/** The named values of a row, as the live gateway sent them, without the stored keys. */
const named = (values: Record<string, unknown>) => Object.fromEntries(Object.entries(values).filter(([key]) => !key.startsWith("/")));

describe("rows, compared with the live answers", () => {
  it("gives a value for the four field types, and nothing for text, date, select and checkbox", () => {
    const [list] = install(kit(root("edge"))).projects;
    expect(list.rows.map((row) => named(row.fieldValues))).toEqual([
      { Count: 5, "Upper select": "Beta", Due: "2026-12-24", "Done on": "2026-12-25T09:30:00+00:00", Name: "Full row" },
      { Count: 7, Name: "Plain strings" },
      { Name: "Option by name" },
      {},
    ]);
  });

  it("reads the shapes that the live gateway reads, and no others", () => {
    const [list] = install(kit(root("edge3"))).projects;
    expect(named(list.rows[0].fieldValues)).toEqual({
      NoAt: "no at sign", NumInStr: "42", DateNoZone: "2026-12-24T08:15:00", DateTimeZ: "2026-12-24", BareOpts: "Alpha",
      ListOpts: "Alpha", DispName: "2026-12-24", NumDict: 3, Str: "plain text",
    });
    expect(list.rows[0].fieldValues).toMatchObject({ "/attributes/@twin1": "one", "/attributes/@twin2": "two" });
    expect(named(list.rows[1].fieldValues)).toEqual({});
    expect(named(list.rows[2].fieldValues)).toEqual({ Str: "row with no text" });
  });

  it("fails for the whole list when a choice field has no options", () => {
    const list = root("edge3");
    list.fields["@noopt"] = { type: "Select", displayName: "NoOpts" };
    const installed = install(kit(list));
    const { status, body } = gateway(installed, [])("GET", `/api/taskade/projects/${installed.projects[0].id}/nodes`, "");
    expect(status).toBe(500);
    expect(body).toMatchObject({ message: "Cannot convert undefined or null to object" });
  });
});

describe("saves, compared with the live answers", () => {
  const send = (body: unknown) => {
    const installed = install(kit(root("edge")));
    const calls: Call[] = [];
    const answer = gateway(installed, calls)("POST", `/api/taskade/projects/${installed.projects[0].id}/nodes`, JSON.stringify(body));
    return { answer, call: calls[0], row: installed.projects[0].rows.at(-1) };
  };
  it.each([
    ["a date as text", { Name: "w1", Due: "2027-02-15", "Done on": "2027-02-15T10:30" }, { Name: "w1", Due: "2027-02-15T00:00:00", "Done on": "2027-02-15T10:30:00" }, [], []],
    ["a choice that is not on the list", { Name: "w", "Upper select": "Lost" }, { Name: "w" }, ["Upper select"], []],
    ["a misspelled column", { Name: "w", state: "x" }, { Name: "w" }, ["state"], []],
    ["a number as text", { Name: "w", Count: "80" }, { Name: "w", Count: 80 }, [], []],
    ["text in a number column", { Name: "w3", Count: "abc" }, { Name: "w3" }, [], ["Count"]],
    ["a number in a text column", { Name: 12 }, {}, [], ["Name"]],
  ])("%s", (_, body, kept, ignored, gone) => {
    const { answer, call, row } = send(body);
    expect(answer.status).toBe(200);
    expect(answer.body).toMatchObject({ payload: { ignoredKeys: ignored } });
    expect(call.gone).toEqual(gone);
    expect(named(row?.fieldValues ?? {})).toEqual(kept);
  });
  it("answers 501 for a field type that apps cannot use", () => {
    expect(send({ Name: "w4", "Lower select": "Alpha" }).answer).toMatchObject({ status: 501, body: { message: "Field type select is not supported" } });
  });
  it("keeps the text of a new row when the app sends /text", () => {
    expect(send({ "/text": "A titled row", Name: "w2" }).row).toMatchObject({ content: "A titled row" });
    expect(send({ Name: "w2" }).row?.content).toBeUndefined();
  });
});

describe("the import", () => {
  const list = { type: "root", fields: {}, children: [{ type: "text", id: "t", text: { ops: [{ insert: "List\n" }] }, children: [] }] };
  it("opens the app only when its id is default", () => {
    expect(install(kit(list, "x")).app).not.toBeNull();
    expect(install(kit(list, "x", "app-hello-world")).app).toBeNull();
  });
  it("puts the new id in the app, and breaks an id that begins with an earlier one", () => {
    const item = { type: "space-bundle-project-item", rank: "a0", root: list };
    const app = kit(list, "const A = 'proj-roster'; const B = 'proj-roster-archive'; const C = 'roster';").items.default;
    const source = (items: Record<string, unknown>) => {
      const installed = install({ version: "1", items: items as never });
      const id = (was: string) => installed.projects.find((project) => project.was === was)?.id;
      return { text: installed.app?.get("src/App.tsx"), short: id("proj-roster"), long: id("proj-roster-archive") };
    };
    const broken = source({ "proj-roster": item, "proj-roster-archive": item, default: app });
    expect(broken.text).toBe(`const A = '${broken.short}'; const B = '${broken.short}-archive'; const C = 'roster';`);
    const fine = source({ "proj-roster-archive": item, "proj-roster": item, default: app });
    expect(fine.text).toBe(`const A = '${fine.short}'; const B = '${fine.long}'; const C = 'roster';`);
  });
  it("refuses a field with no type", () => {
    expect(refuse(kit({ ...list, fields: { "@a": { displayName: "A" } } }))).toMatch(/Invalid bundle data: Required/);
    expect(refuse(kit(root("edge")))).toBeNull();
  });
});
