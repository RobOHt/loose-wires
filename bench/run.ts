// Gives a coding agent one customer message and one copy of the App Kit template, unattended,
// and keeps the kit it leaves behind together with the full transcript.
//
//   node bench/run.ts --arm asis --split dev --jobs 4
//   node bench/run.ts --arm patched --rep 1 dalvik-net-loft
//
// Needs `claude` signed in, and bench/prepare.sh to have made the template copies.
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";

export interface Brief {
  id: string;
  split: "dev" | "test";
  from: string;
  message: string;
  mainList: { name: string; columns: { name: string; kind: string; choices?: string[] }[]; rowNames: string[]; rows: Record<string, string | number | null>[] };
  secondList: null | { name: string; columns: { name: string; kind: string; choices?: string[] }[] };
  addFromPage: string;
  helperQuestion: string;
  helperAnswer: string;
}

const ROOT = resolve(import.meta.dirname, "..");
const RUNS = process.env.RUNS_DIR ?? join(ROOT, "runs");

/** The same words for every customer and every version of the template. */
export const TASK = `A customer sent me the message below. This repository is a Taskade App Kit template. Turn it into the kit they need, with their list and its rows, the helper, the automation and the app page. Take out the example items they do not need. When you are done \`npm run build\` has to pass, because I will import the result into their Taskade workspace with \`npm run import\`. Do not run the import yourself.

--- the customer's message ---

`;

const TIMEOUT_MS = 20 * 60_000;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    arm: { type: "string", default: "asis" },
    split: { type: "string" },
    model: { type: "string", default: "claude-sonnet-5-6" },
    rep: { type: "string", default: "1" },
    jobs: { type: "string", default: "4" },
  },
});

const briefs: Brief[] = JSON.parse(readFileSync(join(ROOT, "bench/briefs.json"), "utf8"));
const chosen = positionals.length ? briefs.filter((brief) => positionals.includes(brief.id)) : briefs.filter((brief) => brief.split === values.split);
if (chosen.length === 0) throw new Error("no briefs chosen, so pass --split dev, --split test or brief ids");

const template = join(RUNS, "templates", values.arm);
if (!existsSync(join(template, "package.json"))) throw new Error(`no template at ${template}`);

/** Nothing from my own Claude setup should reach the agent. */
const env: NodeJS.ProcessEnv = {};
for (const [key, value] of Object.entries(process.env)) if (!/^(CLAUDE|ANTHROPIC|TASKADE|T3)/.test(key)) env[key] = value;

async function runOne(brief: Brief): Promise<string> {
  const dir = join(RUNS, "kits", values.arm, `${brief.id}-${values.rep}`);
  if (existsSync(join(dir, "meta.json"))) return `${brief.id}: already there`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const repo = join(dir, "app-kit");
  // -c makes an APFS clone, which shares blocks with the original.
  if (spawnSync("cp", ["-cR", template, repo]).status !== 0) throw new Error(`${brief.id}: copy failed`);

  const started = Date.now();
  const child = spawn(
    "claude",
    [
      "-p", TASK + brief.message,
      "--model", values.model,
      "--output-format", "stream-json", "--verbose",
      // A classifier approves ordinary steps and refuses risky ones, the closest unattended
      // stand-in for a person reading each request.
      "--permission-mode", "auto",
      "--setting-sources", "project",
      "--strict-mcp-config",
      "--no-session-persistence",
      "--max-budget-usd", "4",
    ],
    { cwd: repo, env, stdio: ["ignore", "pipe", "pipe"] },
  );
  const out = createWriteStream(join(dir, "stream.jsonl"));
  let result: Record<string, unknown> = {};
  createInterface({ input: child.stdout }).on("line", (text) => {
    out.write(text + "\n");
    if (text.includes('"type":"result"')) result = JSON.parse(text);
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => (stderr += chunk));
  const timer = setTimeout(() => child.kill("SIGTERM"), TIMEOUT_MS);
  const exit = await new Promise<number | null>((done) => child.on("close", done));
  clearTimeout(timer);
  await new Promise((done) => out.end(done));
  const meta = {
    brief: brief.id,
    arm: values.arm,
    model: values.model,
    rep: Number(values.rep),
    exit,
    seconds: Math.round((Date.now() - started) / 1000),
    turns: result.num_turns,
    usd: result.total_cost_usd,
    error: result.is_error ?? null,
    said: result.result,
    stderr: stderr.slice(0, 1500),
  };
  writeFileSync(join(dir, "meta.json"), JSON.stringify(meta, null, 2));
  return `${values.arm} ${brief.id}: exit ${exit}, ${meta.seconds}s, ${meta.turns} turns, $${Number(meta.usd ?? 0).toFixed(2)}`;
}

const queue = [...chosen];
console.log(`${queue.length} runs of ${values.arm} with ${values.model}, ${values.jobs} at a time`);
await Promise.all(
  Array.from({ length: Number(values.jobs) }, async () => {
    for (let brief = queue.shift(); brief; brief = queue.shift()) console.log(await runOne(brief));
  }),
);
