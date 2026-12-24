import * as React from 'react';

import { DropOffForm } from './DropOffForm';
import { REPACKS_ID } from './ids';
import { formatDate, todayInBoituva, toRigs, type Row } from './rigs';

const REFRESH_MS = 30_000;
/** After this long without a good read, the page stops saying YES. */
const STALE_MS = 5 * 60_000;

export default function App() {
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [readAt, setReadAt] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  const [now, setNow] = React.useState(Date.now());

  React.useEffect(() => {
    let stopped = false;
    async function load() {
      setNow(Date.now());
      try {
        const response = await fetch(`/api/taskade/projects/${REPACKS_ID}/nodes`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) throw new Error(String(response.status));
        const nodes = (await response.json())?.payload?.nodes;
        if (!Array.isArray(nodes)) throw new Error('no rows in the answer');
        if (stopped) return;
        setRows(nodes);
        setReadAt(Date.now());
        setFailed(false);
      } catch {
        if (!stopped) setFailed(true);
      }
    }
    load();
    const timer = setInterval(load, REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, []);

  const today = todayInBoituva(new Date(now));
  const rigs = rows == null ? [] : toRigs(rows, today);
  const stale = rows != null && now - readAt > STALE_MS;
  const time = new Date(readAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  return (
    <main>
      <header>
        <h1>Reserve Repacks</h1>
        <p>
          Today {formatDate(today)}
          {rows != null && ` · list read ${time}`}
        </p>
      </header>

      {failed && (
        <p className="alarm" role="alert">
          CANNOT READ THE LIST.{' '}
          {rows == null ? 'Ask the rigger.' : `This is the list of ${time}. Ask the rigger.`}
        </p>
      )}
      {rows == null && !failed && <p className="note">Reading the list…</p>}
      {rows != null && rigs.length === 0 && <p className="alarm">THE LIST IS EMPTY. Ask the rigger.</p>}

      {rigs.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>May fly?</th>
              <th>Rig</th>
              <th>Repack due</th>
              <th>Status</th>
              <th>Jumps</th>
            </tr>
          </thead>
          <tbody>
            {rigs.map((r) => (
              <tr key={r.id}>
                <td className={stale ? 'verdict' : r.mayFly ? (r.days! <= 14 ? 'verdict soon' : 'verdict yes') : 'verdict no'}>
                  <strong>{stale ? '?' : r.mayFly ? 'YES' : 'NO'}</strong>
                  <span>{stale ? 'old list' : r.why}</span>
                </td>
                <td>
                  <strong>{r.rig}</strong>
                  <span>{r.owner}</span>
                </td>
                <td className="date">{r.due ? formatDate(r.due) : '—'}</td>
                <td>{r.status || '—'}</td>
                <td>{r.jumps || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <DropOffForm />
    </main>
  );
}
