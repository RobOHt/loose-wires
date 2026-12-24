import { FormEvent, useCallback, useEffect, useState } from 'react';
import { addItem, FoundItem, loadItems, STATUSES } from './foundItems';

// Today on the device, as YYYY-MM-DD. toISOString() would give the UTC day.
function today(): string {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

function showDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' });
}

const input = 'w-full rounded-md border border-slate-300 bg-white px-3 py-2';

export default function App() {
  const [items, setItems] = useState<FoundItem[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');

  const refresh = useCallback(async () => {
    try {
      setItems(await loadItems());
      setLoadError('');
    } catch (err) {
      setLoadError((err as Error).message);
    }
  }, []);

  // Edits made in Taskade show here: check every 30 seconds and on return to the page.
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const words = search.trim().toLowerCase();
  const shown = (items ?? [])
    .filter((row) => status === 'All' || row.status === status)
    .filter((row) => `${row.item} route ${row.route} ${row.shelf}`.toLowerCase().includes(words))
    .sort((a, b) => b.foundOn.localeCompare(a.foundOn));

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4">
      <h1 className="text-2xl font-bold">Lost property</h1>
      <AddForm onSaved={refresh} />
      <section className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <input className={`${input} flex-1`} type="search" aria-label="Search" placeholder="Search item, route or shelf" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className={`${input} !w-auto`} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
            {['All', ...STATUSES].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <button type="button" className="rounded-md border border-slate-300 bg-white px-3 py-2" onClick={() => void refresh()}>
            Refresh
          </button>
        </div>
        {loadError && (
          <p role="alert" className="text-red-700">
            {loadError}. {items && 'The list below may be out of date.'}
          </p>
        )}
        {!items && !loadError && <p>Loading…</p>}
        {items && shown.length === 0 && <p>No matching items.</p>}
        <ul className="space-y-2">
          {shown.map((row) => (
            <li key={row.id} className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="flex items-start justify-between gap-3">
                <span className="font-semibold">{row.item || 'No description'}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-sm ${row.status === 'Waiting' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-600'}`}>
                  {row.status || 'No status'}
                </span>
              </div>
              <p className="text-sm text-slate-600">
                Route {row.route || '?'} · Found {showDate(row.foundOn) || '?'} · Shelf {row.shelf || '?'}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function AddForm({ onSaved }: { onSaved: () => Promise<void> }) {
  const [item, setItem] = useState('');
  const [route, setRoute] = useState('');
  const [foundOn, setFoundOn] = useState(today);
  const [shelf, setShelf] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!item.trim()) return setMessage('Say what the item is.');
    setSaving(true);
    setMessage('');
    try {
      await addItem({ item: item.trim(), route: Number(route), foundOn, shelf: shelf.trim() });
      setItem('');
      setRoute('');
      setShelf('');
      setFoundOn(today());
      setMessage('Added as Waiting.');
      await onSaved();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-3">
      <h2 className="text-lg font-semibold sm:col-span-3">Add an item</h2>
      <label className="sm:col-span-3">
        Item
        <input className={input} required value={item} onChange={(e) => setItem(e.target.value)} />
      </label>
      <label>
        Bus route
        <input className={input} required type="number" inputMode="numeric" min="1" step="1" value={route} onChange={(e) => setRoute(e.target.value)} />
      </label>
      <label>
        Found on
        <input className={input} required type="date" value={foundOn} onChange={(e) => setFoundOn(e.target.value)} />
      </label>
      <label>
        Shelf
        <input className={input} required value={shelf} onChange={(e) => setShelf(e.target.value)} />
      </label>
      <button disabled={saving} className="rounded-md bg-slate-900 px-4 py-2 font-medium text-white disabled:opacity-50 sm:col-span-3">
        {saving ? 'Saving…' : 'Add item'}
      </button>
      <p role="status" className="sm:col-span-3">{message}</p>
    </form>
  );
}
