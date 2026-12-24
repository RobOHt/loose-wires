import asIs from "./img/paisley-as-is.jpg";
import idOnly from "./img/paisley-id-default.png";
import patched from "./img/paisley-patched.png";
import { lazy, Suspense } from "react";
import { Trial, totals } from "./Trial.tsx";

/** The checker carries a TypeScript parser, so it loads after the rest of the page. */
const Checker = lazy(() => import("./Checker.tsx").then((module) => ({ default: module.Checker })));

const REPO = "https://github.com/RobOHt/loose-wires";
const LIVE_APP = "https://scaffolds-up.taskade.site/";

const MESSAGE = [
  "Every scaffold needs checked at least every seven days. Dates are on a whiteboard in the yard. It gets wiped, somebody forgets, and a whole site stands idle.",
  "Want one list in Taskade called Scaffolds Up. I'll keep it right myself. Page shows whatever is in that list.",
];

const FAULTS: { kit: string; code?: string; sees: string }[] = [
  { kit: "The app is named after its file", code: "app-scaffolds-up", sees: "Taskade's empty start page. It opens only the app called default." },
  { kit: "A choice is stored as plain text", code: '"@tag": "red"', sees: "An empty cell. No error anywhere." },
  { kit: "A date is stored as plain text", code: '"@due": "2027-01-14"', sees: "An empty cell. No error anywhere." },
  { kit: "A column has the type text, date, select or checkbox", code: '"type": "text"', sees: "An empty column. For text and select I also sent a form, and saving failed with 501." },
  { kit: "A choice column has no options", sees: "No rows at all. Every read of the list fails." },
  { kit: "A column has no type", sees: "Nothing. The import refuses the kit with “Required” and does not say where." },
  { kit: "The app uses the file name in place of the id", code: 'getNodes("roadmap")', sees: "“Project not found”. The import swaps proj-roadmap for the new id, and leaves roadmap alone." },
  { kit: "One id begins with another", code: "proj-stock, proj-stock2", sees: "The second list is gone. The import changes its id halfway." },
  { kit: "src/main.tsx is missing", sees: "A build error, and Taskade does not let you add the file afterwards." },
  { kit: "A form sends a column name the list does not have", code: '{ State: "Ready" }', sees: "“Saved”, and the value is gone." },
];

const count = (n: number) => ["none", "only one", "only two", "only three", "four", "five", "six", "seven", "eight", "nine", "ten"][n];

export function App() {
  return (
    <>
      <header className="top">
        <a href="#top" className="brand">
          <svg viewBox="0 0 28 28" aria-hidden="true">
            <path d="M3 8h7a4 4 0 0 1 4 4v1" />
            <path d="M25 20h-7a4 4 0 0 1-3.4-1.9" />
            <circle cx="14" cy="15.6" r="2.4" />
          </svg>
          Loose Wires
        </a>
        <nav aria-label="Page">
          <a href="#trial">Trial</a>
          <a href="#check">Check a kit</a>
          <a href="#patches">Patches</a>
          <a href={REPO}>Code</a>
        </nav>
      </header>

      <main id="top">
        <section className="hero">
          <h1>The kit passed every check. The app did not open.</h1>
          <p className="lead">
            Taskade's public App Kit template lets a coding agent turn a customer's message into an app. I gave Claude Code the template and messages from ten customers. All ten kits passed the template's checks, and{" "}
            <strong>{count(totals.asis.opens)} of the ten apps opened</strong>. With the patch below, {totals.patched.opens === 10 ? "all ten do" : `${count(totals.patched.opens)} do`}.
          </p>

          <div className="story">
            <blockquote>
              {MESSAGE.map((text) => (
                <p key={text}>{text}</p>
              ))}
              <footer>From a scaffold hire firm in Paisley, one of the practice customers. All of them are invented.</footer>
            </blockquote>
            <ol className="shots">
              <li>
                <Shot src={asIs} alt="Taskade's empty start page, where the customer's app should be" />
                <h2>The template as it is</h2>
                <p>
                  Taskade said “Import successful”. The app is in there, under the name <code>app-scaffolds-up</code>, and Taskade opens only <code>default</code>.
                </p>
              </li>
              <li>
                <Shot src={idOnly} alt="The scaffold list with the Next check and Tag columns empty" />
                <h2>With only that name corrected</h2>
                <p>It opens. The two columns that say which scaffold is unsafe, Next check and Tag, are empty, and nothing says so.</p>
              </li>
              <li>
                <Shot src={patched} alt="The scaffold list with every column filled and one scaffold tagged red" />
                <h2>With the patched template</h2>
                <p>
                  Same message, same agent. <a href={LIVE_APP}>Open the live app</a>, built from the kit as the agent left it, without its automation.
                </p>
              </li>
            </ol>
            <p className="source">Three real imports into my own free Taskade workspace on December 24, 2026.</p>
          </div>
        </section>

        <Trial />
        <Suspense fallback={<section id="check" style={{ minHeight: 900 }} />}>
          <Checker />
        </Suspense>

        <section id="faults" aria-labelledby="faults-title">
          <h2 id="faults-title">What the template lets through</h2>
          <p className="lead">I imported each of these into Taskade and looked at the app. The template's own check calls all of them valid.</p>
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th scope="col">In the kit</th>
                  <th scope="col">What the customer sees</th>
                </tr>
              </thead>
              <tbody>
                {FAULTS.map((fault) => (
                  <tr key={fault.kit}>
                    <td>
                      {fault.kit}
                      {fault.code && <code>{fault.code}</code>}
                    </td>
                    <td>{fault.sees}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="patches" aria-labelledby="patches-title">
          <h2 id="patches-title">Two patches, ready to apply</h2>
          <div className="patches">
            <article>
              <h3>taskade/app-kit-template</h3>
              <p>
                On top of today's <code>main</code> with pull request #7 merged. It names the app <code>default</code>, orders ids so that none breaks another, adds the missing page of instructions, gives the example app a list to read, and makes <code>npm run build</code> say what to write instead.
              </p>
              <pre>
                <code>
                  <del>- return isId ? name : `$&#123;kind.prefix&#125;-$&#123;name&#125;`;</del>
                  {"\n"}
                  <ins>+ if (isId) return name;</ins>
                  {"\n"}
                  <ins>+ return kind.dir === 'apps' ? 'default' : `$&#123;kind.prefix&#125;-$&#123;name&#125;`;</ins>
                </code>
              </pre>
              <p>The template's 52 checks still pass, and there are 19 new ones.</p>
              <a href={`${REPO}/blob/main/patches/app-kit-template.patch`}>Read the patch</a>
            </article>
            <article>
              <h3>taskade/mcp</h3>
              <p>
                The v2 tool generator cannot enable 7 of the 62 actions in its own spec, <code>getProject</code> and <code>listProjects</code> among them. One pattern takes <code>Project/properties/icon</code> for the name of a schema.
              </p>
              <pre>
                <code>
                  <del>{"- v.match(/#\\/components\\/schemas\\/(.+)$/)"}</del>
                  {"\n"}
                  <ins>{"+ v.match(/^#\\/components\\/schemas\\/([^/]+)/)"}</ins>
                </code>
              </pre>
              <p>All 62 generate with it. The 186 tests pass, with 63 new ones, and the file it generates today does not change by a byte.</p>
              <a href={`${REPO}/blob/main/patches/mcp-v2-generator.patch`}>Read the patch</a>
            </article>
          </div>
        </section>

        <section id="how" aria-labelledby="how-title">
          <h2 id="how-title">How I tested this, and what I did not</h2>
          <ul className="plain">
            <li>
              The ten customers were written by a separate agent that never saw my rules. I practised on four others, froze the patch in a commit, and ran the ten once with each template. Both templates got the same words and the same model, Claude Sonnet 5.6 in Claude Code.
            </li>
            <li>
              The score comes from using each app in a real browser. Every row is renamed first, as if the customer had edited it in Taskade, so a list typed into the code does not count.
            </li>
            <li>
              Those runs used a stand-in for Taskade on my machine. It copies what I saw the real import and app gateway do, and <a href={`${REPO}/blob/main/tests/standin.test.ts`}>a test holds it to the recorded answers</a>. I also took three kits of the trial to Taskade, both from the net loft in Dalvík and the refused one from Izmir. <a href={`${REPO}/blob/main/docs/live-checks.md`}>Each did what the stand-in had said</a>.
            </li>
            <li>
              After the freeze I corrected two mistakes in the scorer, for both templates alike. It missed dates that stood right next to other text, and it called a form broken when the form went to an automation.
            </li>
            <li>
              Automations are not in the score, because a free workspace cannot import them. The template shows only a webhook trigger, so the agents guessed the rest or copied it from strangers' kits. That is the next page it needs.
            </li>
          </ul>
        </section>
      </main>

      <footer className="end">
        <p>
          Made by <a href="https://github.com/RobOHt">Robin Zhong</a> in Waterloo, Ontario. <a href={REPO}>The code, all twenty kits and their results</a>.
        </p>
        <p>This is my own project. Taskade did not commission or endorse it, and the template and its scripts are theirs, under the MIT licence.</p>
      </footer>
    </>
  );
}

function Shot({ src, alt }: { src: string; alt: string }) {
  return (
    <a href={src} className="shot">
      <img src={src} alt={alt} width={1200} height={815} loading="eager" />
    </a>
  );
}
