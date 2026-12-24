import * as React from 'react';
import { createNode, getFieldNumber, getFieldValue, getNodes, getTitle } from '@/lib/genesis-data';

// The id of projects/nets-in-the-loft.json after the build. The import replaces it with the new id.
const NETS = 'proj-nets-in-the-loft';
// The title of the list. getNodes returns it as a row too.
const HEADING = 'Nets in the Loft';

type Row = Awaited<ReturnType<typeof getNodes>>[number];

const EMPTY = { net: '', boat: '', metres: '', needed: '' };

/** The day of a date cell as YYYY-MM-DD, or '' when the cell is empty. */
function dayOf(row: Row): string {
  return JSON.stringify(getFieldValue(row, 'Needed by') ?? '').match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? '';
}

function showDay(day: string): string {
  if (day === '') return 'No date';
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Done nets go last. The others are in date order, and a net with no date follows the dated ones. */
function order(a: Row, b: Row): number {
  const done = Number(getFieldValue(a, 'Status') === 'Done') - Number(getFieldValue(b, 'Status') === 'Done');
  return done || (dayOf(a) || '9999').localeCompare(dayOf(b) || '9999');
}

function isNet(row: Row): boolean {
  const filled = ['Boat', 'Status', 'Needed by', 'Metres torn'].some((name) => {
    const value = getFieldValue(row, name);
    return value != null && String(value) !== '';
  });
  const title = getTitle(row).trim();
  return filled || (title !== '' && title !== HEADING);
}

export default function App() {
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  const [loadError, setLoadError] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [form, setForm] = React.useState(EMPTY);
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      setRows(await getNodes(NETS));
      setLoaded(true);
      setLoadError('');
    } catch (error) {
      setLoadError(`The list did not load: ${(error as Error).message}`);
    }
  }, []);

  // Read the list again every 15 seconds and when someone comes back to the page,
  // so a change made in Taskade shows here.
  React.useEffect(() => {
    load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener('focus', load);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, [load]);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      // The keys are the field names of the project. "/text" is the Net column.
      const { ignoredKeys } = await createNode(NETS, {
        '/text': form.net.trim(),
        Boat: form.boat.trim(),
        'Metres torn': Number(form.metres),
        'Needed by': form.needed,
        Status: 'Waiting',
      });
      setMessage(ignoredKeys.length > 0 ? `The net was added, but these were not saved: ${ignoredKeys.join(', ')}` : 'The net was added.');
      setForm(EMPTY);
      await load();
    } catch (error) {
      setMessage(`The net was not added: ${(error as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  const input = (key: keyof typeof EMPTY, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input
        {...props}
        className="rounded-md border bg-background px-3 py-2 text-base"
        onChange={(event) => setForm((old) => ({ ...old, [key]: event.target.value }))}
        required
        value={form[key]}
      />
    </label>
  );

  const nets = rows.filter(isNet).sort(order);

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
      <h1 className="text-2xl font-semibold">Nets in the Loft</h1>

      <form onSubmit={add} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
        {input('net', 'Net')}
        {input('boat', 'Boat')}
        {input('metres', 'Metres torn', { type: 'number', min: 0, step: 'any', inputMode: 'decimal' })}
        {input('needed', 'Needed by', { type: 'date' })}
        <button className="rounded-md bg-primary px-4 py-3 text-primary-foreground disabled:opacity-50 sm:col-span-2" disabled={saving}>
          {saving ? 'Adding...' : 'Add net'}
        </button>
      </form>
      {message !== '' && <p role="status">{message}</p>}
      {loadError !== '' && <p role="alert">{loadError}</p>}
      {!loaded && loadError === '' && <p>Loading...</p>}
      {loaded && nets.length === 0 && <p>No nets on the list.</p>}

      <ul className="divide-y rounded-lg border empty:hidden">
        {nets.map((row) => {
          const status = String(getFieldValue(row, 'Status') ?? '');
          const metres = getFieldNumber(row, 'Metres torn');
          return (
            <li key={row.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 p-3 ${status === 'Done' ? 'opacity-50' : ''}`}>
              <div className="min-w-48 flex-1">
                <p className="font-medium">{getTitle(row)}</p>
                <p className="text-sm text-muted-foreground">{getFieldValue(row, 'Boat')}</p>
              </div>
              <span className="text-sm">{metres != null ? `${metres} m torn` : ''}</span>
              <span className="text-sm">{showDay(dayOf(row))}</span>
              <span className="rounded bg-secondary px-2 py-1 text-xs">{status}</span>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
