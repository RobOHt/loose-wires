import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { check } from "../src/check.ts";
import { kitFromFiles } from "../src/kit.ts";
import { unpack } from "../src/unpack.ts";

const list = JSON.stringify({ root: { type: "root", fields: {}, children: [{ type: "text", text: { ops: [{ insert: "Nets\n" }] }, children: [] }] } });
const app = `import { getNodes } from "@/lib/genesis-data"; getNodes("Pj8sK2nV4wQx6ZbE");`;

describe("a .tsk archive", () => {
  it("opens, also when everything sits in one folder", () => {
    for (const folder of ["", "my-kit-main/"]) {
      const bytes = zipSync({
        [`${folder}manifest.json`]: strToU8(JSON.stringify({ version: "1.1", name: "Nets" })),
        [`${folder}projects/Pj8sK2nV4wQx6ZbE.json`]: strToU8(list),
        [`${folder}apps/default/src/main.tsx`]: strToU8(`import App from "./App";`),
        [`${folder}apps/default/src/App.tsx`]: strToU8(app),
        [`${folder}media/x/photo.png`]: new Uint8Array([1, 2, 3]),
      });
      const report = check(kitFromFiles(unpack(bytes)));
      expect(report.kit).toMatchObject({ name: "Nets", naming: "ids" });
      expect(report.wires.filter((wire) => wire.ok)).toHaveLength(1);
      expect(report.findings).toEqual([]);
    }
  });
  it("refuses something that is not an archive", () => expect(() => unpack(strToU8("hello"))).toThrow(/not a ZIP archive/));
});
