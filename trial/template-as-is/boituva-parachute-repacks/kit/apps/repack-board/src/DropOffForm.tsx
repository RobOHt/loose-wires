import * as React from 'react';

import { DROPOFFS_ID } from './ids';
import { formatDate, todayInBoituva } from './rigs';

const EMPTY = { Jumper: '', Rig: '', Problem: '' };

export function DropOffForm() {
  const [values, setValues] = React.useState(EMPTY);
  const [sending, setSending] = React.useState(false);
  const [result, setResult] = React.useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (Object.values(values).some((v) => !v.trim())) {
      setResult({ ok: false, text: 'Fill in all three boxes.' });
      return;
    }
    setSending(true);
    setResult(null);
    const leftOn = todayInBoituva();
    try {
      const response = await fetch(`/api/taskade/projects/${DROPOFFS_ID}/nodes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, 'Left on': leftOn }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(String(response.status));
      // The server names the columns that it did not save.
      const ignored = (await response.json())?.payload?.ignoredKeys;
      if (ignored?.length) throw new Error(`not saved: ${ignored.join(', ')}`);
      setResult({ ok: true, text: `Saved: ${values.Rig}, left on ${formatDate(leftOn)}.` });
      setValues(EMPTY);
    } catch {
      setResult({ ok: false, text: 'NOT SAVED. Tell the rigger yourself.' });
    } finally {
      setSending(false);
    }
  }

  const bind = (key: keyof typeof EMPTY) => ({
    value: values[key],
    required: true,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValues((v) => ({ ...v, [key]: e.target.value })),
  });

  return (
    <form onSubmit={submit}>
      <h2>Leave a rig with the rigger</h2>
      <label>
        Your name
        <input {...bind('Jumper')} />
      </label>
      <label>
        Rig
        <input {...bind('Rig')} />
      </label>
      <label>
        Problem
        <textarea rows={3} {...bind('Problem')} />
      </label>
      <button type="submit" disabled={sending}>
        {sending ? 'Saving…' : 'Save'}
      </button>
      {result && (
        <p className={result.ok ? 'note' : 'alarm'} role="status">
          {result.text}
        </p>
      )}
    </form>
  );
}
