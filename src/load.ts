// Turns a folder or a .tsk / .zip / .json file on disk into the path and text map that kit.ts reads.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { kitFromFiles, type Kit } from "./kit.ts";
import { unpack } from "./unpack.ts";

const SKIP = new Set([".git", "node_modules", "dist", ".DS_Store", "media", "__MACOSX"]);
const TEXT = /\.(json|tsx?|jsx?|mjs|css|md|html|svg|txt)$/;

export function loadKit(path: string): Kit {
  if (!statSync(path).isDirectory()) {
    const bytes = readFileSync(path);
    return kitFromFiles(path.endsWith(".json") ? new Map([["workspace.json", bytes.toString("utf8")]]) : unpack(bytes));
  }
  const files = new Map<string, string>();
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(entry.name) || entry.isSymbolicLink()) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (TEXT.test(entry.name)) files.set(relative(path, full).split(sep).join("/"), readFileSync(full, "utf8"));
    }
  };
  walk(path);
  return kitFromFiles(files);
}
