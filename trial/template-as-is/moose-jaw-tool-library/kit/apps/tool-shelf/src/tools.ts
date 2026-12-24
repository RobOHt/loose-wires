import { PROJECT_ID } from './config';

// Reads and writes the rows of the Tool Shelf list. Nothing is stored in the page.
const NODES_URL = `/api/taskade/projects/${PROJECT_ID}/nodes`;

export interface Tool {
  id: string;
  name: string;
  bin: string;
  condition: string;
  checked: string;
  status: string;
}

// A field value can be plain or an object, for example { optionId } or { dateTime: { date } }.
function plain(value: any): string {
  if (value == null) return '';
  if (typeof value !== 'object') return String(value);
  return plain(value.optionId ?? value.dateTime?.date ?? value.start?.date ?? value.date);
}

export async function loadTools(): Promise<Tool[]> {
  const response = await fetch(NODES_URL);
  if (!response.ok) throw new Error(`Could not read the list (${response.status})`);
  const body = await response.json();
  const nodes: any[] = body?.payload?.nodes ?? [];
  return nodes
    .map((node) => {
      const values = node.fieldValues ?? {};
      return {
        id: node.id,
        name: plain(values['/text'] ?? node.content).trim(),
        bin: plain(values['/attributes/@bin']),
        condition: plain(values['/attributes/@cond']),
        checked: plain(values['/attributes/@checked']).slice(0, 10),
        status: plain(values['/attributes/@status']),
      };
    })
    // Skip empty rows and the heading of the list.
    .filter((tool) => tool.name && !(tool.name === 'Tool Shelf' && !tool.status && !tool.condition));
}

export async function offerTool(name: string, condition: string): Promise<void> {
  const response = await fetch(NODES_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      '/text': name,
      '/attributes/@cond': condition,
      '/attributes/@status': 'Offered',
    }),
  });
  if (!response.ok) throw new Error(`Could not save (${response.status})`);
  const body = await response.json().catch(() => null);
  // A field that the list does not have is dropped, not refused.
  if (body?.ok === false || body?.payload?.ignoredKeys?.length) throw new Error('The offer was not saved completely');
}
