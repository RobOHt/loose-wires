import * as React from 'react';

// The "generators in shop" project. The page reads and writes this list and nothing else.
const PROJECT_ID = 'qT7mKx2vRn9bLw4c';
const ROWS_URL = `/api/taskade/projects/${PROJECT_ID}/nodes`;
const REFRESH_MS = 15000;
const STATUSES = ['just came in', 'waiting for parts', 'on the bench', 'ready', 'collected'];

type Row = { id: string; fieldValues: Record<string, unknown>; content?: string };

// A column is keyed by its name, or by its field path.
function read(row: Row, name: string, key: string): string {
  const value = row.fieldValues[name] ?? row.fieldValues[`/attributes/${key}`];
  return value == null ? '' : String(value);
}

const customerOf = (row: Row) => String(row.fieldValues['/text'] ?? row.content ?? '').trim();
const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;

function showDate(value: string): string {
  const match = value.match(/\d{4}-\d{2}-\d{2}/);
  if (!match) return value;
  return new Date(`${match[0]}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

async function request(init?: RequestInit) {
  const response = await fetch(ROWS_URL, { headers: { 'Content-Type': 'application/json' }, cache: 'no-store', ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || body.ok === false) throw new Error(`Request failed (${response.status})`);
  return body.payload;
}

const EMPTY = { customer: '', kva: '', fault: '', balance: '', date: '' };
const input = 'w-full rounded-md border border-border bg-background px-3 py-2 text-base';

export default function App() {
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [loadError, setLoadError] = React.useState('');
  const [form, setForm] = React.useState(EMPTY);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState('');
  const [filter, setFilter] = React.useState('all');

  const load = React.useCallback(async () => {
    try {
      const payload = await request();
      setRows(payload?.nodes ?? []);
      setLoadError('');
    } catch {
      setLoadError('Could not read the list. What you see may be old.');
    }
  }, []);

  React.useEffect(() => {
    load();
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), REFRESH_MS);
    const onReturn = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [load]);

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!form.customer.trim()) return setNotice('Write the customer name.');
    setSaving(true);
    setNotice('');
    const fields: Record<string, string | number> = { '/text': form.customer.trim(), status: 'just came in' };
    if (form.kva !== '') fields.kva = Number(form.kva);
    if (form.fault.trim()) fields.fault = form.fault.trim();
    if (form.balance !== '') fields.balance = Number(form.balance);
    if (form.date) fields['promised date'] = form.date;
    try {
      const payload = await request({ method: 'POST', body: JSON.stringify(fields) });
      const ignored: string[] = payload?.ignoredKeys ?? [];
      setForm(EMPTY);
      setNotice(ignored.length ? `Added, but these did not save: ${ignored.join(', ')}. Fill them in Taskade.` : 'Added.');
      await load();
    } catch {
      setNotice('Not confirmed. Check the list before you try again, so it is not added twice.');
      await load();
    } finally {
      setSaving(false);
    }
  }

  const all = (rows ?? []).filter((r) => customerOf(r) !== '');
  const shown = filter === 'all' ? all : all.filter((r) => read(r, 'status', '@statu') === filter);
  const owed = all.reduce((sum, r) => sum + (Number(read(r, 'balance', '@balnc')) || 0), 0);

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="mx-auto max-w-4xl space-y-4">
        <h1 className="text-2xl font-semibold">Generators in shop</h1>

        <form onSubmit={add} className="grid gap-2 rounded-lg border border-border p-4 sm:grid-cols-2">
          <h2 className="font-semibold sm:col-span-2">A new gen has landed</h2>
          <input className={input} placeholder="Customer" value={form.customer} onChange={set('customer')} />
          <input className={input} type="number" step="any" min="0" placeholder="kVA" value={form.kva} onChange={set('kva')} />
          <input className={input} placeholder="Fault" value={form.fault} onChange={set('fault')} />
          <input className={input} type="number" step="any" min="0" placeholder="Balance owed (₦)" value={form.balance} onChange={set('balance')} />
          <label className="text-sm text-muted-foreground">
            Promised date
            <input className={input} type="date" value={form.date} onChange={set('date')} />
          </label>
          <button disabled={saving} className="self-end rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">
            {saving ? 'Adding…' : 'Add generator'}
          </button>
          {notice && <p className="text-sm sm:col-span-2">{notice}</p>}
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {['all', ...STATUSES].map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`rounded-full border border-border px-3 py-1 text-sm ${filter === s ? 'bg-primary text-primary-foreground' : ''}`}
            >
              {s} ({s === 'all' ? all.length : all.filter((r) => read(r, 'status', '@statu') === s).length})
            </button>
          ))}
        </div>

        {loadError && <p className="text-sm font-semibold">{loadError}</p>}
        {rows === null ? (
          !loadError && <p>Loading…</p>
        ) : (
          <>
            <p className="text-sm">Total still owed: <strong>{naira(owed)}</strong></p>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {['Customer', 'kVA', 'Fault', 'Balance', 'Promised date', 'Status'].map((h) => (
                      <th key={h} className="p-2">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const balance = read(r, 'balance', '@balnc');
                    return (
                      <tr key={r.id} className="border-t border-border">
                        <td className="p-2 font-medium">{customerOf(r)}</td>
                        <td className="p-2">{read(r, 'kva', '@kvaxx')}</td>
                        <td className="p-2">{read(r, 'fault', '@fault')}</td>
                        <td className="p-2">{balance === '' ? '' : naira(Number(balance))}</td>
                        <td className="p-2 whitespace-nowrap">{showDate(read(r, 'promised date', '@promd'))}</td>
                        <td className="p-2">{read(r, 'status', '@statu')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {shown.length === 0 && <p className="p-4 text-sm">No generator here.</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
