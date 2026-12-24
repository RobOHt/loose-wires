import * as React from 'react';
import { addNet, listNets, sendNewNetEmail, type Net } from './taskade';

const REFRESH_MS = 10_000;
const EMPTY = { net: '', boat: '', metresTorn: '', neededBy: '' };
const INPUT = 'w-full rounded-md border bg-background px-3 py-2';

function day(date: string): string {
  if (date === '') return 'No date';
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Nets still to do come first, earliest date first. Done nets sit at the bottom.
function order(a: Net, b: Net): number {
  const done = Number(a.status === 'Done') - Number(b.status === 'Done');
  return done !== 0 ? done : (a.neededBy || '9999').localeCompare(b.neededBy || '9999');
}

export default function App() {
  const [nets, setNets] = React.useState<Net[] | null>(null);
  const [loadError, setLoadError] = React.useState('');
  const [form, setForm] = React.useState(EMPTY);
  const [sending, setSending] = React.useState(false);
  const [message, setMessage] = React.useState('');

  const refresh = React.useCallback(async () => {
    try {
      setNets(await listNets());
      setLoadError('');
    } catch (err) {
      setLoadError((err as Error).message);
    }
  }, []);

  // Read the list again and again, so that a change in Taskade shows on the page.
  React.useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  const set = (key: keyof typeof EMPTY) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const entry = {
      net: form.net.trim(),
      boat: form.boat.trim(),
      metresTorn: Number(form.metresTorn),
      neededBy: form.neededBy,
    };
    if (entry.net === '' || entry.boat === '') {
      setMessage('Write the net and the boat.');
      return;
    }
    setSending(true);
    setMessage('');
    try {
      await addNet(entry);
      setForm(EMPTY);
      // The net is on the list now. A failed email must not make the crew add it twice.
      try {
        await sendNewNetEmail(entry);
        setMessage('Added. Your net is on the list.');
      } catch {
        setMessage('Your net is on the list, but the email did not go. Please tell the loft. Do not add it again.');
      }
      await refresh();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground p-4 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <h1 className="text-2xl font-semibold">Nets in the Loft</h1>

        <form onSubmit={submit} className="space-y-3 rounded-lg border p-4">
          <h2 className="font-medium">Add a net</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              Net
              <input className={INPUT} required value={form.net} onChange={set('net')} />
            </label>
            <label className="space-y-1 text-sm">
              Boat
              <input className={INPUT} required value={form.boat} onChange={set('boat')} />
            </label>
            <label className="space-y-1 text-sm">
              Metres torn
              <input className={INPUT} required type="number" min="0" step="any" value={form.metresTorn} onChange={set('metresTorn')} />
            </label>
            <label className="space-y-1 text-sm">
              Needed by
              <input className={INPUT} required type="date" value={form.neededBy} onChange={set('neededBy')} />
            </label>
          </div>
          <button type="submit" disabled={sending} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">
            {sending ? 'Adding…' : 'Add net'}
          </button>
          {message && <p role="status" className="text-sm">{message}</p>}
        </form>

        {loadError && <p role="alert" className="text-sm text-red-600">{loadError}</p>}
        {nets == null ? (
          !loadError && <p>Reading the list…</p>
        ) : nets.length === 0 ? (
          <p>No nets on the list.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {[...nets].sort(order).map((n) => (
              <li key={n.id} className={`flex flex-wrap justify-between gap-2 p-4 ${n.status === 'Done' ? 'opacity-50' : ''}`}>
                <div>
                  <p className="font-medium">{n.net}</p>
                  <p className="text-sm text-muted-foreground">
                    {n.boat || 'No boat'}
                    {n.metresTorn != null && ` · ${n.metresTorn} m torn`}
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p>{day(n.neededBy)}</p>
                  <p className="text-muted-foreground">{n.status}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
