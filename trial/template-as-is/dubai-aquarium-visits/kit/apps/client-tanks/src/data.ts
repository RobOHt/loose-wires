import { CLIENT_TANKS_ID, EXTRA_VISITS_ID } from './ids';

export interface Tank {
  id: string;
  client: string;
  area: string;
  litres: string;
  water: string;
  nextVisit: string;
  technician: string;
}

interface Node {
  id: string;
  fieldValues: Record<string, unknown>;
}

const WATER = ['Fresh', 'Salt', 'Brackish'];

function raw(node: Node, key: string, name: string): unknown {
  return node.fieldValues[`/attributes/${key}`] ?? node.fieldValues[name];
}

// A value can arrive as plain text, a number or an object.
function text(value: unknown): string {
  if (value == null) return '';
  if (typeof value !== 'object') return String(value);
  const v = value as { optionId?: string; name?: string };
  return v.name ?? v.optionId ?? '';
}

function day(value: unknown): string {
  let v: any = value;
  if (typeof v === 'string' && v.startsWith('{')) {
    try {
      v = JSON.parse(v);
    } catch {
      return v;
    }
  }
  const found = v?.dateTime?.date ?? v?.startDate?.date ?? v?.date ?? (typeof v === 'string' ? v : '');
  return /^\d{4}-\d{2}-\d{2}/.test(found) ? found.slice(0, 10) : found;
}

function toTank(node: Node): Tank {
  const water = text(raw(node, '@watr1', 'Water'));
  return {
    id: node.id,
    client: text(node.fieldValues['/text']).trim(),
    area: text(raw(node, '@area1', 'Area')),
    litres: text(raw(node, '@litr1', 'Litres')),
    water: WATER.find((w) => w.toLowerCase() === water.toLowerCase()) ?? water,
    nextVisit: day(raw(node, '@next1', 'Next Visit')),
    technician: text(raw(node, '@tech1', 'Technician')).trim(),
  };
}

const url = (projectId: string) => `/api/taskade/projects/${projectId}/nodes`;

export async function loadTanks(): Promise<Tank[]> {
  const response = await fetch(url(CLIENT_TANKS_ID), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Cannot load Client Tanks (error ${response.status}).`);
  const body = await response.json();
  const nodes: unknown = body?.payload?.nodes;
  if (!Array.isArray(nodes)) throw new Error('Cannot read Client Tanks.');
  return (nodes as Node[])
    .map(toTank)
    .filter((t) => [t.client, t.area, t.litres, t.water, t.nextVisit, t.technician].some(Boolean));
}

export interface VisitRequest {
  client: string;
  problem: string;
  phone: string;
  preferredDay: string;
}

export async function requestVisit(request: VisitRequest): Promise<void> {
  const response = await fetch(url(EXTRA_VISITS_ID), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      '/text': request.client,
      '/attributes/@prob1': request.problem,
      '/attributes/@phon1': request.phone,
      '/attributes/@pref1': request.preferredDay,
    }),
  });
  if (!response.ok) throw new Error(`error ${response.status}`);
  const body = await response.json().catch(() => null);
  if (body?.ok === false || body?.payload?.ignoredKeys?.length) throw new Error('not all details were saved');
}
