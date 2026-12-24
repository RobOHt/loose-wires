import { APPLICATION_FLOW_ID, STALLS_PROJECT_ID } from './config';

interface Row {
  id: string;
  content?: string;
  fieldValues: Record<string, unknown>;
}

export interface Stall {
  id: string;
  name: string;
  sells: string;
  pitch: string;
  paidUntil: string;
  status: string;
}

// A field value arrives under the field's name, its path, or both.
function read(row: Row, name: string, key: string): string {
  const value = row.fieldValues[name] ?? row.fieldValues[`/attributes/${key}`];
  return value == null ? '' : String(value);
}

function formatDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  return new Date(Date.UTC(+year, +month - 1, +day)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export async function loadStalls(): Promise<Stall[]> {
  const response = await fetch(`/api/taskade/projects/${STALLS_PROJECT_ID}/nodes`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Loading failed (${response.status})`);
  const body = await response.json();
  const rows: Row[] | undefined = body?.payload?.nodes;
  if (!Array.isArray(rows)) throw new Error('Loading failed (no rows in the answer)');
  return rows
    .map((row) => ({
      id: row.id,
      name: (row.content ?? '').trim(),
      sells: read(row, 'Sells', '@sells'),
      pitch: read(row, 'Pitch number', '@pitch'),
      paidUntil: formatDate(read(row, 'Paid until', '@paidu')),
      status: read(row, 'Status', '@stats'),
    }))
    // Leaves out blank lines and the list's own title.
    .filter((stall) => stall.name !== '' && (stall.sells !== '' || stall.status !== ''))
    .sort((a, b) => (Number(a.pitch) || Infinity) - (Number(b.pitch) || Infinity) || a.name.localeCompare(b.name));
}

export async function applyForStall(stall: string, sells: string): Promise<void> {
  const response = await fetch(`/api/taskade/forms/${APPLICATION_FLOW_ID}/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stall, sells }),
  });
  if (!response.ok) throw new Error(`Sending failed (${response.status})`);
}
