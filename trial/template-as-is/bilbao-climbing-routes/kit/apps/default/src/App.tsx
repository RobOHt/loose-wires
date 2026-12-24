import * as React from 'react';
import Chat from './Chat';
import { emailSetters, getRoutes, saveReport, type Report, type Route } from './data';

const REFRESH_MS = 30_000;
const STATUS_STYLE: Record<string, string> = {
  Open: 'bg-green-100 text-green-900',
  'Check needed': 'bg-amber-100 text-amber-900',
  'Coming down': 'bg-red-100 text-red-900',
};
const EMPTY: Report = { route: '', colour: '', what: '', climber: '' };
const INPUT = 'w-full rounded-md border bg-background px-3 py-2 text-sm';

function setOnLabel(value: string): string {
  const match = /(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const weeks = Math.floor((Date.now() - date.getTime()) / (7 * 24 * 60 * 60 * 1000));
  const age = weeks < 1 ? 'this week' : weeks === 1 ? '1 week ago' : `${weeks} weeks ago`;
  return `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · ${age}`;
}

export default function App() {
  const [routes, setRoutes] = React.useState<Route[] | null>(null);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [report, setReport] = React.useState<Report>(EMPTY);
  const [sending, setSending] = React.useState(false);
  const [result, setResult] = React.useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    const load = () =>
      getRoutes().then(
        (rows) => {
          setRoutes(rows);
          setLoadFailed(false);
        },
        () => setLoadFailed(true),
      );
    void load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  const change = (key: keyof Report) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setReport((current) => ({ ...current, [key]: e.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const clean: Report = {
      route: report.route.trim(),
      colour: report.colour.trim(),
      what: report.what.trim(),
      climber: report.climber.trim(),
    };
    if (!clean.route || !clean.colour || !clean.what) {
      setResult({ ok: false, text: 'Fill in the route, the hold colour and what happens.' });
      return;
    }
    setSending(true);
    setResult(null);
    // Save and email separately, so that one can work when the other does not.
    const [saved, emailed] = await Promise.allSettled([saveReport(clean), emailSetters(clean)]);
    setSending(false);
    const ok = saved.status === 'fulfilled' && emailed.status === 'fulfilled';
    if (ok) {
      setResult({ ok, text: 'Thank you. The report is saved and sent to the setters. Do not climb that route.' });
    } else if (saved.status === 'fulfilled') {
      setResult({ ok, text: 'The report is saved, but the email to the setters failed. Tell the staff at the bar now.' });
    } else if (emailed.status === 'fulfilled') {
      setResult({ ok, text: 'The setters were emailed, but the report is not in the list. Tell the staff at the bar too.' });
    } else {
      setResult({ ok, text: 'The report did NOT go through. Tell the staff at the bar now.' });
      return;
    }
    setReport(EMPTY);
  }

  return (
    <main className="min-h-screen bg-background p-4 sm:p-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <header>
          <h1 className="text-2xl font-bold">Routes Up Now</h1>
          <p className="text-sm text-muted-foreground">
            Loose or spinning hold? <a className="underline" href="#report">Report it</a> and tell the bar.
          </p>
        </header>

        <section aria-label="Routes">
          {loadFailed && <p role="alert" className="mb-2 text-sm text-red-700">Could not refresh the routes.</p>}
          {routes === null ? (
            !loadFailed && <p className="text-sm text-muted-foreground">Loading routes…</p>
          ) : routes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No routes in the list.</p>
          ) : (
            <ul className="divide-y rounded-lg border bg-card">
              {routes.map((route) => (
                <li key={route.id} className="flex items-center gap-3 p-3">
                  <span className="w-10 shrink-0 text-lg font-bold">{route.grade}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{route.name}</span>
                    <span className="block text-xs text-muted-foreground">{setOnLabel(route.setOn)}</span>
                  </span>
                  <span className={`rounded-full px-2 py-1 text-xs ${STATUS_STYLE[route.status] ?? 'bg-muted'}`}>
                    {route.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section id="report" className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-lg font-semibold">Report a bad hold</h2>
          <form className="space-y-3" onSubmit={submit}>
            <label className="block text-sm">
              Route
              {/* If the list did not load, the climber can still type the route. */}
              {routes && routes.length > 0 ? (
                <select className={INPUT} required value={report.route} onChange={change('route')}>
                  <option value="">Choose a route</option>
                  {routes.map((route) => (
                    <option key={route.id} value={route.name}>
                      {route.name} ({route.grade})
                    </option>
                  ))}
                </select>
              ) : (
                <input className={INPUT} required value={report.route} onChange={change('route')} />
              )}
            </label>
            <label className="block text-sm">
              Hold colour
              <input className={INPUT} required value={report.colour} onChange={change('colour')} />
            </label>
            <label className="block text-sm">
              What happens
              <textarea className={INPUT} required rows={3} value={report.what} onChange={change('what')} />
            </label>
            <label className="block text-sm">
              Your name (optional)
              <input className={INPUT} value={report.climber} onChange={change('climber')} />
            </label>
            <button className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground" disabled={sending}>
              {sending ? 'Sending…' : 'Send report'}
            </button>
            {result && (
              <p role="alert" className={`text-sm font-medium ${result.ok ? 'text-green-800' : 'text-red-700'}`}>
                {result.text}
              </p>
            )}
          </form>
        </section>

        <Chat />
      </div>
    </main>
  );
}
