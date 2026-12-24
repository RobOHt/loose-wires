#!/usr/bin/env node
// loose-wires <folder | file.tsk | file.zip | workspace.json | owner/repo>
// Prints what is loose in the kit, and ends with exit code 1 when something is.
import { existsSync } from "node:fs";
import { check } from "./check.ts";
import { filesFromGitHub, parseRepo } from "./github.ts";
import { kitFromFiles } from "./kit.ts";
import { loadKit } from "./load.ts";

const [target, ...rest] = process.argv.slice(2);
if (!target || rest.length || target.startsWith("-")) {
  console.error("Usage: loose-wires <kit folder | .tsk | .zip | workspace.json | owner/repo>");
  process.exit(2);
}
try {
  if (!existsSync(target) && !parseRepo(target)) throw new Error(`there is no file or folder called ${target}`);
  const { kit, findings, unread } = check(existsSync(target) ? loadKit(target) : kitFromFiles(await filesFromGitHub(target)));
  const loose = findings.filter((finding) => finding.level === "loose").length;
  for (const { level, file, line, what, fix } of findings) console.log(`${level === "loose" ? "LOOSE" : "LOOK "} ${file}${line ? `:${line}` : ""}\n      ${what}\n      ${fix}\n`);
  const agents = kit.items.filter((item) => item.kind === "agent").length;
  const flows = kit.items.filter((item) => item.kind === "automation").length;
  const many = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  console.log(`${many(kit.projects.length, "list")}, ${many(agents, "agent")}, ${many(flows, "automation")}, ${many(kit.apps.length, "app")}. ${loose ? `${loose} loose.` : "Everything is connected."}`);
  if (unread) console.log(unread === 1 ? "1 id is only known while the app runs, so it was not checked." : `${unread} ids are only known while the app runs, so they were not checked.`);
  process.exitCode = loose ? 1 : 0;
} catch (error) {
  console.error(`Could not check ${target}: ${(error as Error).message}`);
  process.exitCode = 2;
}
