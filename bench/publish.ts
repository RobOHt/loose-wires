// Collects the scores of both templates into the one file that the page reads, copies each kit
// (without its packages) next to it, so that anyone can look at what the agents wrote, and prints
// the totals that the README quotes.
//
//   node bench/publish.ts <folder with asis2/ and patched/>
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type { Brief } from "./run.ts";
import type { Score } from "./score.ts";

const ROOT = resolve(import.meta.dirname, "..");
const from = resolve(process.argv[2]);
const read = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8"));
const briefs = read<Brief[]>(join(ROOT, "bench/briefs.json")).filter((brief) => brief.split === "test");
/** The name of a side on the page, its folder among the runs, and its folder in trial/. */
const ARMS = [
  { key: "asis", runs: "asis2", folder: "template-as-is" },
  { key: "patched", runs: "patched", folder: "patched-template" },
];

const old = ARMS.map(({ folder }) => join(ROOT, "trial", folder)).filter((path) => existsSync(path));
if (old.length) {
  console.error(`Move these away first, so that no file of an earlier trial stays behind: ${old.join(", ")}`);
  process.exit(1);
}

/** One note names a stranger's repository as the source of a format. That person did not ask to be in a trial. */
const withoutStrangers = (note: string) => note.replace(/\[[^\]]+\]\(https:\/\/github\.com\/(?!taskade\/)[^)]+\)/g, "[a public repository]");

interface Meta {
  model: string;
  seconds: number;
  turns: number;
  usd: number;
  said: string;
}
interface Run extends Meta {
  brief: string;
  score: Score;
}
const runs = ARMS.map((arm) => ({
  ...arm,
  list: briefs.map((brief): Run => {
    const source = join(from, arm.runs, `${brief.id}-1`);
    const run = { ...read<Meta>(join(source, "meta.json")), brief: brief.id, score: read<Score>(join(source, "score.json")) };
    const target = join(ROOT, "trial", arm.folder, brief.id);
    mkdirSync(target, { recursive: true });
    for (const part of ["manifest.json", "projects", "agents", "automations", "apps", "scripts/assemble.ts"])
      if (existsSync(join(source, "app-kit", part))) cpSync(join(source, "app-kit", part), join(target, "kit", part), { recursive: true, filter: (path) => !/node_modules|\.DS_Store/.test(basename(path)) });
    writeFileSync(join(target, "handover.md"), `${withoutStrangers(run.said.trim())}\n`);
    writeFileSync(join(target, "result.json"), JSON.stringify({ model: run.model, seconds: run.seconds, turns: run.turns, usd: Number(run.usd.toFixed(4)), ...run.score }, null, 1) + "\n");
    return run;
  }),
}));

const customers = briefs.map((brief, index) => {
  const [who, ...where] = brief.from.split(", ");
  const sides = runs.map(({ key, list }) => {
    const { imports, opens, grid, save, lost, blank } = list[index].score;
    return [key, { imports, opens, grid, save, lost, blank }];
  });
  return { id: brief.id, who, where: where.join(", "), list: brief.mainList.name, columns: brief.mainList.columns.map((column) => column.name), rows: brief.mainList.rows.length, ...Object.fromEntries(sides) };
});
mkdirSync(join(ROOT, "site/data"), { recursive: true });
writeFileSync(join(ROOT, "site/data/trial.json"), JSON.stringify({ customers }, null, 1) + "\n");

for (const { folder, list } of runs) {
  const has = (test: (score: Score) => boolean) => list.filter((run) => test(run.score)).length;
  const sum = (of: (run: Run) => number) => list.reduce((total, run) => total + of(run), 0);
  const middle = (of: (run: Run) => number) => {
    const sorted = list.map(of).sort((a, b) => a - b);
    return (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
  };
  console.log(
    JSON.stringify({
      folder,
      runs: list.length,
      builds: has((score) => score.builds),
      imports: has((score) => score.imports),
      opens: has((score) => score.imports && score.opens),
      cells: sum((run) => (run.score.imports ? run.score.cells : 0)),
      of: sum((run) => run.score.cellsTotal),
      full: has((score) => score.imports && score.cells === score.cellsTotal),
      saved: has((score) => score.imports && score.save === "saved"),
      toAutomation: has((score) => score.imports && score.save === "sent to an automation"),
      usd: Number(sum((run) => run.usd).toFixed(2)),
      medianUsd: Number(middle((run) => run.usd).toFixed(2)),
      medianMinutes: Number((middle((run) => run.seconds) / 60).toFixed(1)),
      medianTurns: middle((run) => run.turns),
    }),
  );
}
