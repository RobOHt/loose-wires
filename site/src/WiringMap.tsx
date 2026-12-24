import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Finding, Report } from "../../src/check.ts";

interface Card {
  id: string;
  lane: 0 | 1 | 2 | 3;
  kind: string;
  title: string;
  /** Column names of a list, with the ones that stay empty in the app marked. */
  columns?: { name: string; blank: boolean }[];
  ghost?: boolean;
}
interface Wire {
  from: string;
  to: string;
  ok: boolean;
  label: string;
}

const CUSTOMER = "the customer";
/** More than this and the map stops being readable, so the list of findings has to do. */
const MOST = 26;

/** Turns a report into cards in four lanes, with a ghost card for every id that nothing answers to. */
function layout(report: Report): { cards: Card[]; wires: Wire[] } {
  const { kit } = report;
  const blank = new Map(kit.projects.map((project) => [project.id, new Set(project.faults.map((fault) => fault.field))]));
  const cards: Card[] = [
    { id: CUSTOMER, lane: 0, kind: "Opens the app", title: "The customer" },
    ...kit.apps.map((app): Card => ({ id: app.id, lane: 1, kind: "App", title: app.id })),
    ...kit.projects.map(
      (project): Card => ({
        id: project.id,
        lane: 2,
        kind: `${project.rows || project.nodes} rows`,
        title: project.name,
        columns: project.fields.map((field) => ({ name: field.name || field.key, blank: blank.get(project.id)?.has(field.key) ?? false })),
      }),
    ),
    ...kit.items.map((item): Card => ({ id: item.id, lane: 3, kind: item.kind === "agent" ? "Helper" : item.kind === "team" ? "Team" : "Automation", title: item.name })),
  ];
  const wires: Wire[] = [...kit.apps.map((app): Wire => ({ from: CUSTOMER, to: app.id, ok: app.id === "default", label: "opens" })), ...report.wires];
  for (const finding of report.findings)
    if (finding.rule === "unplugged-app") {
      const app = kit.apps.find((option) => finding.file.includes(option.file)) ?? kit.apps[0];
      const list = kit.projects[0];
      if (app && list) wires.push({ from: app.id, to: list.id, ok: false, label: "reads nothing" });
    }
  const known = new Set(cards.map((card) => card.id));
  for (const wire of wires)
    if (!known.has(wire.to)) {
      known.add(wire.to);
      cards.push({ id: wire.to, lane: wire.label === "asks" || wire.label === "talks to" || wire.label === "starts" ? 3 : 2, kind: "Not in the kit", title: wire.to, ghost: true });
    }
  return { cards, wires };
}

export function WiringMap({ report, lit }: { report: Report; lit: Finding | null }) {
  const { cards, wires } = useMemo(() => layout(report), [report]);
  const box = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<{ d: string; ok: boolean; key: string; end: [number, number]; cut: [number, number] | null }[]>([]);

  useLayoutEffect(() => {
    const root = box.current;
    if (!root) return;
    const draw = () => {
      const frame = root.getBoundingClientRect();
      const place = (id: string) => root.querySelector(`[data-card="${CSS.escape(id)}"]`)?.getBoundingClientRect();
      const outs = new Map<string, number>();
      const next = [];
      for (const wire of wires) {
        const a = place(wire.from);
        const b = place(wire.to);
        if (!a || !b) continue;
        const forward = a.left < b.left;
        // Spread the wires of one card a little, so they do not lie on top of each other.
        const n = outs.get(wire.from) ?? 0;
        outs.set(wire.from, n + 1);
        const x1 = (forward ? a.right : a.left) - frame.left;
        const y1 = a.top - frame.top + Math.min(26 + n * 9, a.height - 10);
        const x2 = (forward ? b.left : b.right) - frame.left;
        const y2 = b.top - frame.top + 26;
        const bend = Math.max(26, Math.abs(x2 - x1) * 0.5) * (forward ? 1 : -1);
        // A loose wire stops short of the card it was meant for, and its end hangs down.
        const stop = wire.ok ? [x2, y2] : [x2 - (forward ? 1 : -1) * Math.min(20, Math.abs(x2 - x1) * 0.4), y2 + 16];
        next.push({
          key: `${wire.from} ${wire.to} ${wire.label}`,
          ok: wire.ok,
          d: `M${x1} ${y1}C${x1 + bend} ${y1} ${stop[0] - bend * (wire.ok ? 1 : 0.7)} ${wire.ok ? y2 : y2 - 6} ${stop[0]} ${stop[1]}`,
          end: [stop[0], stop[1]] as [number, number],
          cut: null,
        });
      }
      setPaths(next);
    };
    draw();
    const watch = new ResizeObserver(draw);
    watch.observe(root);
    void document.fonts?.ready.then(draw);
    return () => watch.disconnect();
  }, [wires]);

  if (cards.length > MOST) return <p className="note">This kit has {cards.length} parts, too many to draw, so here is the list.</p>;

  const lanes = [0, 1, 2, 3].map((lane) => cards.filter((card) => card.lane === lane));
  const nameOf = (id: string) => cards.find((card) => card.id === id)?.title ?? id;
  const touched = (card: Card) => lit != null && (lit.file.includes(card.id) || lit.what.includes(`"${card.id}"`) || lit.what.includes(`"${card.title}"`));
  return (
    <figure className="map" aria-label="How the parts of this kit are connected">
      <div className="lanes" ref={box}>
        <svg aria-hidden="true">
          {paths.map((path) => (
            <g key={path.key} className={path.ok ? "ok" : "loose"}>
              <path d={path.d} />
              <circle cx={path.end[0]} cy={path.end[1]} r={path.ok ? 3.5 : 4.5} />
            </g>
          ))}
        </svg>
        {lanes.map((lane, i) => (
          <div className="lane" key={i}>
            {lane.map((card) => (
              <div key={card.id} data-card={card.id} className={`card${card.ghost ? " ghost" : ""}${touched(card) ? " lit" : ""}${card.lane === 0 ? " person" : ""}`}>
                <span className="kind">{card.kind}</span>
                <strong className={card.lane === 1 || card.ghost ? "mono" : ""}>{card.title}</strong>
                {card.columns && card.columns.length > 0 && (
                  <ul>
                    {card.columns.map((column) => (
                      <li key={column.name} className={column.blank ? "blank" : ""}>
                        {column.name}
                        {column.blank && <span className="sr">, stays empty</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {wires.some((wire) => wire.from === card.id) && (
                  <ul className="links">
                    {wires
                      .filter((wire) => wire.from === card.id)
                      .map((wire) => (
                        <li key={`${wire.to} ${wire.label}`} className={wire.ok ? "" : "loose"}>
                          {wire.label} {wire.label === "reads nothing" ? "" : nameOf(wire.to)}
                          {!wire.ok && wire.label !== "reads nothing" && <b>, loose</b>}
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
      <figcaption>
        <span className="key ok">connected</span>
        <span className="key loose">loose</span>
        <span className="key blank">column stays empty</span>
      </figcaption>
    </figure>
  );
}
