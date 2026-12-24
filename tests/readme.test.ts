// The README and the page quote the trial. This recounts the numbers from the results themselves,
// and runs the checker on every kit of the trial.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";
import type { Score } from "../bench/score.ts";
import { check } from "../src/check.ts";
import { loadKit } from "../src/load.ts";

const ROOT = resolve(import.meta.dirname, "..");
const results = (folder: string) => readdirSync(join(ROOT, "trial", folder)).map((name): Score & { usd: number } => JSON.parse(readFileSync(join(ROOT, "trial", folder, name, "result.json"), "utf8")));
const sides = [results("template-as-is"), results("patched-template")];
const count = (test: (score: Score) => boolean) => sides.map((side) => `${side.filter(test).length} of ${side.length}`);
const sum = (of: (score: Score & { usd: number }) => number) => sides.map((side) => side.reduce((total, score) => total + of(score), 0));
const [cells, all, price] = [sum((score) => (score.imports ? score.cells : 0)), sum((score) => score.cellsTotal), sum((score) => score.usd).map((usd) => usd.toFixed(2))];

const readme = readFileSync(join(ROOT, "README.md"), "utf8");
const row = (start: string) => {
  const line = readme.split("\n").find((text) => text.replaceAll("*", "").startsWith(`| ${start}`));
  return line?.replaceAll("*", "").split("|").slice(2, 4).map((cell) => cell.trim());
};

test("the table in the README matches the results in trial/", () => {
  expect(row("Kits that pass")).toEqual(count((score) => score.builds));
  expect(row("Kits that the import")).toEqual(count((score) => score.imports));
  expect(row("Apps that open")).toEqual(count((score) => score.imports && score.opens));
  expect(row("Lists with every column")).toEqual(count((score) => score.imports && score.cells === score.cellsTotal));
  expect(row("Cells that can be read")).toEqual(cells.map((read, side) => `${read} of ${all[side]}`));
  expect(row("Price")).toEqual(price.map((usd) => `${usd} dollars`));
});

test("the page tells the same story as the results", () => {
  const page = readFileSync(join(ROOT, "site/src/Trial.tsx"), "utf8");
  expect(page).toContain(`${price[1]} dollars with the patched template and ${price[0]} without it`);
  const [asIs, patched] = sides;
  expect(asIs.every((score, i) => score.usd > patched[i].usd)).toBe(true);
  expect(asIs.filter((score) => score.imports && score.opens).map((score) => score.brief)).toEqual(["bilbao-climbing-routes", "manizales-coffee-samples"]);
  expect(patched.every((score) => score.save === "saved")).toBe(true);
});

test("the checker names a fault in every kit that failed, and in no kit that worked", () => {
  const failed: string[] = [];
  for (const [index, folder] of ["template-as-is", "patched-template"].entries())
    for (const score of sides[index]) {
      const loose = check(loadKit(join(ROOT, "trial", folder, score.brief, "kit"))).findings.filter((finding) => finding.level === "loose");
      const rules = new Set(loose.map((finding) => finding.rule));
      const label = `${folder}/${score.brief}`;
      expect(rules.has("app-id"), `${label}: the app id`).toBe(!score.opens);
      expect(rules.has("field-shape"), `${label}: a field that the import refuses`).toBe(!score.imports);
      expect(rules.has("value-shape"), `${label}: a value that the app does not get`).toBe(score.imports && score.blank.length > 0);
      expect(rules.size > 0, `${label}: no other finding`).toBe(!score.imports || !score.opens || score.blank.length > 0);
      if (rules.size) failed.push(label);
    }
  expect(failed).toHaveLength(8);
});
