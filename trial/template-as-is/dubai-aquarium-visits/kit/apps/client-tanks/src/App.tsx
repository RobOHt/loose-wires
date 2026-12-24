import * as React from 'react';
import { loadTanks, requestVisit, type Tank, type VisitRequest } from './data';

const REFRESH_MS = 10_000;

// Today in Dubai as YYYY-MM-DD, whatever the clock of the viewer says.
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date());

function showDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || 'No date';
  return new Date(`${value}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function useTanks() {
  const [tanks, setTanks] = React.useState<Tank[] | null>(null);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let active = true;
    let busy = false;
    const refresh = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const rows = await loadTanks();
        if (active) {
          setTanks(rows);
          setError('');
        }
      } catch (err) {
        if (active) setError((err as Error).message);
      } finally {
        busy = false;
      }
    };
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return { tanks, error };
}

function TankList() {
  const { tanks, error } = useTanks();
  const [technician, setTechnician] = React.useState('');
  const names = [...new Set((tanks ?? []).map((t) => t.technician).filter(Boolean))].sort();
  // Rows with no date go last.
  const shown = (tanks ?? [])
    .filter((t) => !technician || t.technician === technician)
    .sort((a, b) => (a.nextVisit || '9999').localeCompare(b.nextVisit || '9999'));
  const now = today();

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Client Tanks</h2>
        <label className="text-sm">
          Technician{' '}
          <select className="rounded border bg-white p-1" value={technician} onChange={(e) => setTechnician(e.target.value)}>
            <option value="">All</option>
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">
          {error} {tanks && 'The list below may be out of date.'}
        </p>
      )}
      {!tanks && !error && <p className="text-sm text-slate-500">Loading…</p>}
      {tanks && (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100">
              <tr>
                {['Client', 'Area', 'Litres', 'Water', 'Next Visit', 'Technician'].map((h) => (
                  <th key={h} className="whitespace-nowrap px-3 py-2">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => {
                const overdue = t.nextVisit !== '' && t.nextVisit < now;
                return (
                  <tr key={t.id} className={`border-t ${overdue ? 'bg-red-50' : ''}`}>
                    <td className="px-3 py-2 font-medium">{t.client}</td>
                    <td className="px-3 py-2">{t.area}</td>
                    <td className="px-3 py-2">{t.litres}</td>
                    <td className="px-3 py-2">{t.water}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {showDay(t.nextVisit)}
                      {overdue && <span className="ml-2 font-semibold text-red-700">Overdue</span>}
                      {t.nextVisit === now && <span className="ml-2 font-semibold text-amber-700">Today</span>}
                    </td>
                    <td className="px-3 py-2">{t.technician}</td>
                  </tr>
                );
              })}
              {shown.length === 0 && (
                <tr>
                  <td className="px-3 py-4 text-slate-500" colSpan={6}>No tanks in the list.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const EMPTY: VisitRequest = { client: '', problem: '', phone: '', preferredDay: '' };

function RequestForm() {
  const [form, setForm] = React.useState(EMPTY);
  const [state, setState] = React.useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const field = (key: keyof VisitRequest) => ({
    required: true,
    value: form[key],
    className: 'mt-1 w-full rounded border bg-white p-2',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setForm({ ...form, [key]: e.target.value });
      setState('idle');
    },
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const request = {
      client: form.client.trim(),
      problem: form.problem.trim(),
      phone: form.phone.trim(),
      preferredDay: form.preferredDay,
    };
    if (!request.client || !request.problem || !request.phone) return;
    setState('sending');
    try {
      await requestVisit(request);
      setForm(EMPTY);
      setState('sent');
    } catch {
      setState('failed');
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Request an extra visit</h2>
      <form onSubmit={submit} className="grid gap-3 rounded-lg border bg-white p-4 text-sm sm:grid-cols-2">
        <label>Client<input {...field('client')} /></label>
        <label>Phone<input type="tel" {...field('phone')} /></label>
        <label className="sm:col-span-2">Problem<textarea rows={3} {...field('problem')} /></label>
        <label>Preferred Day<input type="date" min={today()} {...field('preferredDay')} /></label>
        <div className="flex items-end">
          <button disabled={state === 'sending'} className="rounded bg-teal-700 px-4 py-2 font-medium text-white disabled:opacity-50">
            {state === 'sending' ? 'Sending…' : 'Send request'}
          </button>
        </div>
        <p role="status" className="sm:col-span-2">
          {state === 'sent' && 'Thank you. Your request has been received.'}
          {state === 'failed' && 'Your request could not be saved. Please try again or phone us.'}
        </p>
      </form>
    </section>
  );
}

export default function App() {
  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-900 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <h1 className="text-2xl font-bold">Aquarium Service</h1>
        <TankList />
        <RequestForm />
      </div>
    </main>
  );
}
