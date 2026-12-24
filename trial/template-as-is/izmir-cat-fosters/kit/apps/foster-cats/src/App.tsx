import * as React from 'react';
import { loadCats, sendRequest, type Cat } from './data';

const formatDay = (day: string) =>
  day
    ? new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'not set';

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time

const inputClass = 'mt-1 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base';

function RequestForm({ cat, onClose }: { cat: Cat; onClose: () => void }) {
  const [person, setPerson] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [pets, setPets] = React.useState<'' | 'yes' | 'no'>('');
  const [state, setState] = React.useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!person.trim() || !phone.trim() || !pets) return;
    setState('sending');
    try {
      await sendRequest({ person: person.trim(), phone: phone.trim(), cat: cat.name, pets });
      setState('sent');
    } catch {
      setState('failed');
    }
  }

  if (state === 'sent') {
    return (
      <div className="mt-3 rounded-md bg-emerald-50 p-3 text-sm">
        <p>Thank you. Your request for {cat.name} is saved.</p>
        <button type="button" className="mt-2 underline" onClick={onClose}>Close</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 border-t border-stone-200 pt-3 text-sm">
      <label className="block">
        Your name
        <input required className={inputClass} autoComplete="name" value={person} onChange={(e) => setPerson(e.target.value)} />
      </label>
      <label className="block">
        Phone
        <input required type="tel" className={inputClass} autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>
      <label className="block">
        Do you have other pets?
        <select required className={inputClass} value={pets} onChange={(e) => setPets(e.target.value as 'yes' | 'no')}>
          <option value="" disabled>Choose</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </label>
      {state === 'failed' && <p role="alert" className="text-red-700">Your request was not saved. Please try again.</p>}
      <div className="flex gap-3">
        <button type="submit" disabled={state === 'sending'} className="rounded-md bg-stone-900 px-4 py-2 text-white disabled:opacity-50">
          {state === 'sending' ? 'Sending…' : `Ask for ${cat.name}`}
        </button>
        <button type="button" className="underline" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

export default function App() {
  const [cats, setCats] = React.useState<Cat[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [asking, setAsking] = React.useState<string | null>(null);

  // Read the list again every 30 seconds, so changes made in Taskade show up.
  React.useEffect(() => {
    let active = true;
    const load = () =>
      loadCats().then(
        (rows) => {
          if (!active) return;
          setCats(rows);
          setFailed(false);
        },
        () => active && setFailed(true),
      );
    load();
    const timer = window.setInterval(load, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <main className="min-h-screen bg-stone-50 p-4 text-stone-900">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-semibold">Foster Cats</h1>
        {failed && (
          <p role="alert" className="mt-3 text-red-700">
            {cats ? 'Could not refresh. This list may be out of date.' : 'Could not load the cats. Please try again later.'}
          </p>
        )}
        {!cats && !failed && <p className="mt-3">Loading…</p>}
        {cats?.length === 0 && <p className="mt-3">There are no cats in the list.</p>}
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {cats?.map((cat) => {
            const adopted = cat.status === 'Adopted';
            const passed = !adopted && cat.vaccine !== '' && cat.vaccine < today();
            return (
              <li key={cat.id} className="rounded-lg border border-stone-200 bg-white p-4">
                <h2 className="text-lg font-semibold break-words">{cat.name}</h2>
                <p className="text-sm font-medium text-stone-600">{cat.status || 'No status'}</p>
                <dl className="mt-2 grid grid-cols-[auto,1fr] gap-x-3 text-sm">
                  <dt className="text-stone-500">Foster home</dt>
                  <dd>{cat.home || 'not set'}</dd>
                  <dt className="text-stone-500">Age in months</dt>
                  <dd>{cat.age || 'not set'}</dd>
                  <dt className="text-stone-500">Next vaccine</dt>
                  <dd className={passed ? 'font-semibold text-red-700' : ''}>
                    {formatDay(cat.vaccine)}
                    {passed && ' (date has passed)'}
                  </dd>
                </dl>
                {!adopted &&
                  (asking === cat.id ? (
                    <RequestForm cat={cat} onClose={() => setAsking(null)} />
                  ) : (
                    <button type="button" className="mt-3 rounded-md border border-stone-300 px-3 py-2 text-sm" onClick={() => setAsking(cat.id)}>
                      I would like to adopt {cat.name}
                    </button>
                  ))}
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
