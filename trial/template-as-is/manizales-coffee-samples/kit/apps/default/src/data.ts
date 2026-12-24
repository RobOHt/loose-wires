import { SAMPLE_LOTS_PROJECT_ID, SAMPLE_REQUEST_FORM_ID } from './ids';

export interface Lot {
  id: string;
  lot: string;
  farm: string;
  process: string;
  cupScore: string;
  bags: string;
  status: string;
}

interface Row {
  id: string;
  fieldValues: Record<string, unknown>;
}

// A dropdown value can arrive as the option id or as its name. Show the name in both cases.
const OPTION_NAMES: Record<string, string> = {
  washed: 'Washed',
  honey: 'Honey',
  natural: 'Natural',
  roasting: 'Roasting',
  'ready-to-send': 'Ready To Send',
  sent: 'Sent',
  sold: 'Sold',
};

// A value is keyed by the column name, or by the field path.
function read(row: Row, ...keys: string[]): string {
  for (const key of keys) {
    const value = row.fieldValues[key];
    if (value != null) return String(value).trim();
  }
  return '';
}

function option(value: string): string {
  return OPTION_NAMES[value] ?? value;
}

export async function fetchLots(): Promise<Lot[]> {
  const response = await fetch(`/api/taskade/projects/${SAMPLE_LOTS_PROJECT_ID}/nodes`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Could not read the lots (${response.status})`);
  const data = await response.json();
  if (!data.ok || !Array.isArray(data.payload?.nodes)) throw new Error('Could not read the lots');
  return (data.payload.nodes as Row[])
    .map((row) => ({
      id: row.id,
      lot: read(row, '/text'),
      farm: read(row, 'Farm', '/attributes/@farm1'),
      process: option(read(row, 'Process', '/attributes/@proc1')),
      cupScore: read(row, 'Cup Score', '/attributes/@score'),
      bags: read(row, 'Bags', '/attributes/@bags1'),
      status: option(read(row, 'Status', '/attributes/@stat1')),
    }))
    // Leave out rows that are completely empty.
    .filter((l) => l.lot || l.farm || l.process || l.cupScore || l.bags || l.status);
}

export interface SampleRequest {
  buyer: string;
  email: string;
  lot: string;
  grams: number;
}

// The form automation saves the request in Sample Requests and sends the email.
export async function sendSampleRequest(request: SampleRequest): Promise<void> {
  const response = await fetch(`/api/taskade/forms/${SAMPLE_REQUEST_FORM_ID}/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  const data = await response.json();
  if (!data.ok) throw new Error('Request failed');
}
