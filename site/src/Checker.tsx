import { useCallback, useId, useMemo, useRef, useState, type DragEvent } from "react";
import { check, type Finding, type Report } from "../../src/check.ts";
import { filesFromGitHub } from "../../src/github.ts";
import { kitFromBundle, kitFromFiles } from "../../src/kit.ts";
import { unpack } from "../../src/unpack.ts";
import { WiringMap } from "./WiringMap.tsx";

const SAMPLES = [
  { id: "paisley-as-is", name: "Scaffold kit, template as it is" },
  { id: "paisley-patched", name: "Scaffold kit, patched template" },
  { id: "example", name: "The template's own example" },
] as const;
type SampleId = (typeof SAMPLES)[number]["id"];

const samples = import.meta.glob("../samples/*.json", { import: "default" }) as Record<string, () => Promise<unknown>>;

type State = { at: "empty" } | { at: "busy"; name: string } | { at: "done"; name: string; report: Report; sample?: SampleId } | { at: "failed"; name: string; why: string };

async function readFile(file: File): Promise<Report> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.json$/i.test(file.name)) return check(kitFromBundle(JSON.parse(new TextDecoder().decode(bytes)), file.name));
  return check(kitFromFiles(unpack(bytes)));
}

export function Checker() {
  const [state, setState] = useState<State>({ at: "empty" });
  const [over, setOver] = useState(false);
  const [repo, setRepo] = useState("");
  const [lit, setLit] = useState<Finding | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const started = useRef(false);
  const repoId = useId();

  const run = useCallback(async (name: string, work: () => Promise<Report>, sample?: SampleId) => {
    setState({ at: "busy", name });
    setLit(null);
    try {
      setState({ at: "done", name, report: await work(), sample });
    } catch (error) {
      setState({ at: "failed", name, why: (error as Error).message });
    }
  }, []);

  const open = useCallback((id: SampleId) => run(SAMPLES.find((sample) => sample.id === id)?.name ?? id, async () => check(kitFromBundle(await samples[`../samples/${id}.json`]())), id), [run]);

  // The first sample loads when the section comes into view, so there is something to look at.
  const watch = useCallback(
    (node: HTMLElement | null) => {
      if (!node || started.current) return;
      const seen = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting || started.current) return;
        started.current = true;
        seen.disconnect();
        void open("paisley-as-is");
      }, { rootMargin: "300px" });
      seen.observe(node);
    },
    [open],
  );

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) void run(file.name, () => readFile(file));
  };

  return (
    <section className="checker" id="check" ref={watch} aria-labelledby="check-title">
      <h2 id="check-title">Check a kit before you import it</h2>
      <p className="lead">
        Drop a <code>.tsk</code>, a <code>.zip</code> or a built <code>workspace.json</code>, or name a public repository that Taskade's Export to GitHub made. The check runs in your browser, and your file stays there. On the twenty kits of the trial it names the fault in all eight that failed and flags none of the twelve that worked.
      </p>

      <div className="inputs">
        <div
          className={`drop${over ? " over" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
        >
          <button type="button" className="button" onClick={() => picker.current?.click()}>
            Choose a file
          </button>
          <span>or drop it here</span>
          <input
            ref={picker}
            type="file"
            accept=".json,.tsk,.zip"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void run(file.name, () => readFile(file));
              event.target.value = "";
            }}
          />
        </div>
        <form
          className="repo"
          onSubmit={(event) => {
            event.preventDefault();
            if (repo.trim()) void run(repo.trim(), async () => check(kitFromFiles(await filesFromGitHub(repo))));
          }}
        >
          <label htmlFor={repoId}>GitHub repository</label>
          <div>
            <input id={repoId} value={repo} onChange={(event) => setRepo(event.target.value)} placeholder="owner/repo" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            <button type="submit" className="button quiet">
              Check
            </button>
          </div>
        </form>
      </div>

      <div className="samples" role="group" aria-label="Sample kits">
        {SAMPLES.map((sample) => (
          <button key={sample.id} type="button" aria-pressed={state.at === "done" && state.sample === sample.id} onClick={() => void open(sample.id)}>
            {sample.name}
          </button>
        ))}
      </div>

      <div className="result" aria-live="polite">
        {state.at === "busy" && <p className="note">Reading {state.name}…</p>}
        {state.at === "failed" && (
          <p className="note bad">
            I could not check {state.name}: {state.why}.
          </p>
        )}
        {state.at === "done" && <Result report={state.report} lit={lit} onLit={setLit} />}
      </div>
    </section>
  );
}

const many = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** Sets JSON, calls and file names apart from the words around them. */
function withCode(text: string) {
  return text.split(/(\{ .* \}|getNodes\("[^"]+"\)|fetch\("[^"]+"\)|"(?:proj|app|agent|flow|team|template)-[^"]*"|"@[^"]*"|\b[\w./-]+\.(?:json|tsx|ts)\b)/).map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part));
}

function Result({ report, lit, onLit }: { report: Report; lit: Finding | null; onLit: (finding: Finding | null) => void }) {
  const loose = useMemo(() => report.findings.filter((finding) => finding.level === "loose"), [report]);
  const look = report.findings.length - loose.length;
  const { projects, items, apps } = report.kit;
  return (
    <>
      <p className={`verdict ${loose.length ? "bad" : "good"}`}>
        {loose.length ? `${loose.length} loose ${loose.length === 1 ? "wire" : "wires"}` : "Everything is connected"}
        <small>
          {[many(projects.length, "list"), many(items.filter((item) => item.kind === "agent").length, "helper"), many(items.filter((item) => item.kind === "automation").length, "automation"), many(apps.length, "app")].join(", ")}
          {look > 0 && `, ${look} more to look at`}
        </small>
      </p>
      <WiringMap report={report} lit={lit} />
      {report.findings.length > 0 && (
        <ol className="findings">
          {report.findings.map((finding, i) => (
            <li key={i} className={finding.level} onMouseEnter={() => onLit(finding)} onMouseLeave={() => onLit(null)}>
              <p>{withCode(finding.what)}</p>
              <p className="fix">{withCode(finding.fix)}</p>
              <p className="where">
                {finding.file}
                {finding.line ? `, line ${finding.line}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
      {report.unread > 0 && (
        <p className="note">
          {report.unread} {report.unread === 1 ? "id is" : "ids are"} only known while the app runs, so {report.unread === 1 ? "it was" : "they were"} not checked.
        </p>
      )}
    </>
  );
}
