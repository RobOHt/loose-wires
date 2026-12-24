import * as React from 'react';
import { applyForStall, loadStalls, type Stall } from './stalls';

const STATUS_STYLE: Record<string, string> = {
  Applied: 'bg-blue-100 text-blue-800',
  Active: 'bg-green-100 text-green-800',
  'On leave': 'bg-amber-100 text-amber-800',
  Stopped: 'bg-stone-200 text-stone-600',
};

const INPUT = 'w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base';

export default function App() {
  const [stalls, setStalls] = React.useState<Stall[] | null>(null);
  const [loadError, setLoadError] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [name, setName] = React.useState('');
  const [sells, setSells] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [sent, setSent] = React.useState('');
  const [sendError, setSendError] = React.useState('');

  const refresh = React.useCallback(() => {
    loadStalls().then(
      (rows) => {
        setStalls(rows);
        setLoadError('');
      },
      (error: Error) => setLoadError(error.message),
    );
  }, []);

  // Changes made in Taskade show up without reloading the page.
  React.useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const stall = name.trim();
    const goods = sells.trim();
    if (!stall || !goods || sending) return;
    setSending(true);
    setSent('');
    setSendError('');
    try {
      await applyForStall(stall, goods);
      setSent(stall);
      setName('');
      setSells('');
      window.setTimeout(refresh, 3000);
    } catch {
      setSendError('Your application was not sent. Please try again.');
    } finally {
      setSending(false);
    }
  }

  const query = search.trim().toLowerCase();
  const shown = (stalls ?? []).filter((s) =>
    [s.name, s.sells, s.pitch, s.status].some((value) => value.toLowerCase().includes(query)),
  );

  return (
    <main className="mx-auto max-w-3xl space-y-8 p-4 sm:p-8">
      <header>
        <h1 className="text-2xl font-bold">Butterworth Thursday Night Market</h1>
        <p className="text-stone-600">Stalls and pitches</p>
      </header>

      <section className="space-y-3">
        <input
          className={INPUT}
          type="search"
          aria-label="Search stalls"
          placeholder="Search by stall, goods, pitch or status"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {loadError && (
          <p role="alert" className="text-red-700">
            Could not load the stall list. {loadError}
          </p>
        )}
        {stalls == null && !loadError && <p>Loading stalls…</p>}
        {stalls != null && shown.length === 0 && <p>No stalls to show.</p>}
        <ul className="space-y-2">
          {shown.map((stall) => (
            <li key={stall.id} className="flex gap-4 rounded-lg border border-stone-200 bg-white p-3">
              <div className="w-14 shrink-0 text-center">
                <div className="text-xs text-stone-500">Pitch</div>
                <div className="text-2xl font-bold">{stall.pitch || '–'}</div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{stall.name}</div>
                <div className="text-sm text-stone-600">{stall.sells}</div>
                <div className="text-sm text-stone-500">Paid until: {stall.paidUntil || '–'}</div>
              </div>
              {stall.status && (
                <span className={`h-fit rounded-full px-2 py-1 text-xs font-medium ${STATUS_STYLE[stall.status] ?? 'bg-stone-100'}`}>
                  {stall.status}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={submit} className="space-y-3 rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="text-lg font-semibold">Apply for a stall</h2>
        <label className="block space-y-1">
          <span className="text-sm">Stall name</span>
          <input className={INPUT} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm">What you sell</span>
          <input className={INPUT} required maxLength={120} value={sells} onChange={(e) => setSells(e.target.value)} />
        </label>
        <button type="submit" disabled={sending} className="rounded-md bg-stone-900 px-4 py-2 text-white disabled:opacity-50">
          {sending ? 'Sending…' : 'Send application'}
        </button>
        {sent && <p role="status" className="text-green-800">Thank you. The application for {sent} was sent.</p>}
        {sendError && <p role="alert" className="text-red-700">{sendError}</p>}
      </form>
    </main>
  );
}
