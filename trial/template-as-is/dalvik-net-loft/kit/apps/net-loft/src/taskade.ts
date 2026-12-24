// Everything the page knows about Taskade is in this file: the ids, the columns and the two calls.
// The ids are the ones in this kit. If the page cannot find the list after an import, compare them
// with the ids of the project, its columns and the automation in the workspace.
const PROJECT_ID = 'proj-nets-in-the-loft';
const EMAIL_FLOW_ID = 'flow-new-net-email';
const LIST_TITLE = 'Nets in the Loft';

const BOAT = '/attributes/@boat1';
const TORN = '/attributes/@torn1';
const NEEDED = '/attributes/@need1';
const STATUS = '/attributes/@stat1';

const STATUS_NAMES: Record<string, string> = { waiting: 'Waiting', floor: 'On the floor', done: 'Done' };

export interface Net {
  id: string;
  net: string;
  boat: string;
  metresTorn: number | null;
  neededBy: string; // YYYY-MM-DD, or '' when the row has no date
  status: string;
}

export type NewNet = { net: string; boat: string; metresTorn: number; neededBy: string };

// A date can come as "2027-01-21", as an ISO date-time or as an object that holds one.
function readDate(value: any): string {
  const raw = typeof value === 'string' ? value : (value?.start?.date ?? value?.date ?? '');
  return String(raw).slice(0, 10);
}

export async function listNets(): Promise<Net[]> {
  const response = await fetch(`/api/taskade/projects/${PROJECT_ID}/nodes`);
  if (!response.ok) throw new Error(`Could not read the list (${response.status})`);
  const data = await response.json();
  const nodes: any[] | undefined = data?.payload?.nodes;
  if (!Array.isArray(nodes)) throw new Error('Could not read the list (unexpected answer)');

  return nodes.flatMap((node) => {
    const values = node.fieldValues ?? {};
    const net = String(values['/text'] ?? '').trim();
    const hasColumns = [BOAT, TORN, NEEDED, STATUS].some((key) => values[key] != null);
    // Skip the title of the list and empty lines.
    if (net === '' || (!hasColumns && (net === LIST_TITLE || node.parentId == null))) return [];
    const torn = values[TORN];
    const status = String(values[STATUS] ?? '');
    return [
      {
        id: String(node.id),
        net,
        boat: String(values[BOAT] ?? ''),
        metresTorn: torn == null || torn === '' ? null : Number(torn),
        neededBy: readDate(values[NEEDED]),
        status: STATUS_NAMES[status] ?? status,
      },
    ];
  });
}

/** Writes the row into the same list, as Waiting. */
export async function addNet(entry: NewNet): Promise<void> {
  const response = await fetch(`/api/taskade/projects/${PROJECT_ID}/nodes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      '/text': entry.net,
      [BOAT]: entry.boat,
      [TORN]: entry.metresTorn,
      [NEEDED]: entry.neededBy,
      [STATUS]: 'waiting',
    }),
  });
  if (!response.ok) throw new Error(`Could not add the net (${response.status})`);
}

/** Starts the automation that emails the loft. */
export async function sendNewNetEmail(entry: NewNet): Promise<void> {
  const response = await fetch(`/api/taskade/webhooks/${EMAIL_FLOW_ID}/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  });
  if (!response.ok) throw new Error(`Email not started (${response.status})`);
}
