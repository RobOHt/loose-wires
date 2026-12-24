// The Found Items list. An import gives the project a new id. If the page cannot
// load the list after an import, put the new project id here.
const PROJECT_ID = 'proj-found-items';

// The app engine adds the access token to this relative path.
const NODES_URL = `/api/taskade/projects/${PROJECT_ID}/nodes`;

export const STATUSES = ['Waiting', 'Claimed', 'Sent to charity'] as const;

export interface FoundItem {
  id: string;
  item: string;
  route: string;
  foundOn: string;
  shelf: string;
  status: string;
}

interface Row {
  id: string;
  content?: string;
  fieldValues: Record<string, unknown>;
}

// A value is keyed by the column name, or by its field path if the column was renamed.
function read(row: Row, name: string, key: string): string {
  const value = row.fieldValues[name] ?? row.fieldValues[`/attributes/${key}`];
  return value == null ? '' : String(value).trim();
}

export async function loadItems(): Promise<FoundItem[]> {
  const response = await fetch(NODES_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Could not load the list (${response.status})`);
  const body = await response.json();
  const rows: Row[] | undefined = body?.payload?.nodes;
  if (!Array.isArray(rows)) throw new Error('Could not load the list (unexpected answer)');
  return rows
    .map((row) => ({
      id: row.id,
      // A name typed in the first column of a new row, not under Item, still shows.
      item: read(row, 'Item', '@item') || (row.content ?? '').trim(),
      route: read(row, 'Bus route', '@route'),
      foundOn: read(row, 'Found on', '@found'),
      shelf: read(row, 'Shelf', '@shelf'),
      status: read(row, 'Status', '@status'),
    }))
    // The list title and blank lines are not items.
    .filter((row) => row.status || row.route || row.shelf || row.foundOn);
}

export async function addItem(entry: { item: string; route: number; foundOn: string; shelf: string }) {
  const response = await fetch(NODES_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      Item: entry.item,
      'Bus route': entry.route,
      'Found on': entry.foundOn,
      Shelf: entry.shelf,
      Status: 'Waiting',
    }),
  });
  if (!response.ok) throw new Error(`Not saved (${response.status})`);
  const body = await response.json();
  // A column that was renamed in Taskade is dropped without an error status.
  const ignored: string[] = body?.payload?.ignoredKeys ?? [];
  if (ignored.length > 0) throw new Error(`Saved without: ${ignored.join(', ')}. Tell the office.`);
}
