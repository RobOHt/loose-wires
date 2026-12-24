import * as React from 'react';
import { fetchLots, sendSampleRequest, type Lot } from './data';

const REFRESH_MS = 10000;
const COLUMNS = ['Lot', 'Farm', 'Process', 'Cup Score', 'Bags', 'Status'];
const INPUT = 'mt-1 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base';

// Reads the list again every few seconds and when the visitor returns to the page.
function useLots() {
  const [lots, setLots] = React.useState<Lot[] | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    let latest = 0;
    const load = async () => {
      if (document.hidden) return;
      const request = ++latest;
      try {
        const next = await fetchLots();
        if (active && request === latest) {
          setLots(next);
          setFailed(false);
        }
      } catch {
        if (active && request === latest) setFailed(true);
      }
    };
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, []);

  return { lots, failed };
}

function RequestForm({ lots }: { lots: Lot[] }) {
  const [buyer, setBuyer] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [lot, setLot] = React.useState('');
  const [grams, setGrams] = React.useState('');
  const [state, setState] = React.useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const available = lots.filter((l) => l.lot && l.status !== 'Sold');
  // A lot can be sold or renamed while the form is open.
  const chosen = available.some((l) => l.lot === lot) ? lot : '';

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState('sending');
    try {
      await sendSampleRequest({ buyer: buyer.trim(), email: email.trim(), lot: chosen, grams: Number(grams) });
      setState('sent');
      setLot('');
      setGrams('');
    } catch {
      setState('error');
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-lg border border-stone-200 bg-white p-4 sm:grid-cols-2">
      <label className="text-sm font-medium">
        Buyer
        <input className={INPUT} required maxLength={100} value={buyer} onChange={(e) => setBuyer(e.target.value)} />
      </label>
      <label className="text-sm font-medium">
        Email
        <input className={INPUT} type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="text-sm font-medium">
        Lot
        <select className={INPUT} required value={chosen} onChange={(e) => setLot(e.target.value)}>
          <option value="">Choose a lot</option>
          {available.map((l) => (
            <option key={l.id} value={l.lot}>
              {l.lot}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium">
        Grams
        <input className={INPUT} type="number" required min={1} step={1} value={grams} onChange={(e) => setGrams(e.target.value)} />
      </label>
      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={state === 'sending'}
          className="rounded-md bg-emerald-900 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {state === 'sending' ? 'Sending…' : 'Ask for a sample'}
        </button>
        <p role="status" className="mt-2 text-sm">
          {state === 'sent' && 'Thank you. We received your request.'}
          {state === 'error' && 'We could not send your request. Please try again, or send us a message.'}
        </p>
      </div>
    </form>
  );
}

export default function App() {
  const { lots, failed } = useLots();

  return (
    <main className="mx-auto min-h-screen max-w-4xl space-y-8 p-4 sm:p-8">
      <header>
        <h1 className="text-3xl font-semibold">Sample Lots</h1>
        <p className="text-stone-600">Green coffee from our farms, Manizales, Colombia.</p>
      </header>

      {failed && (
        <p role="alert" className="text-sm text-red-700">
          {lots ? 'We could not refresh the list. It may be out of date.' : 'We could not load the list. We will try again.'}
        </p>
      )}
      {!lots && !failed && <p>Loading…</p>}

      {lots && (
        <>
          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-100">
                <tr>
                  {COLUMNS.map((column) => (
                    <th key={column} scope="col" className="px-3 py-2 font-semibold">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lots.map((l) => (
                  <tr key={l.id} className="border-b border-stone-100 last:border-0">
                    <td className="px-3 py-2 font-medium">{l.lot}</td>
                    <td className="px-3 py-2">{l.farm}</td>
                    <td className="px-3 py-2">{l.process}</td>
                    <td className="px-3 py-2 tabular-nums">{l.cupScore}</td>
                    <td className="px-3 py-2 tabular-nums">{l.bags}</td>
                    <td className="px-3 py-2">{l.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {lots.length === 0 && <p className="p-3 text-sm">There are no lots in the list.</p>}
          </div>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">Ask for a sample</h2>
            <RequestForm lots={lots} />
          </section>
        </>
      )}
    </main>
  );
}
