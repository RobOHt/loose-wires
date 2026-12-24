/** Turns the rows of Reserve Repacks into what the desk page shows. When in doubt, the answer is NO. */

export interface Row {
  id: string;
  content?: string;
  fieldValues: Record<string, unknown>;
}

export interface Rig {
  id: string;
  rig: string;
  owner: string;
  jumps: string;
  due: string | null; // YYYY-MM-DD
  status: string;
  days: number | null; // days from today to the due date, negative when overdue
  mayFly: boolean;
  why: string;
}

/** A column by its name, or by its field id. */
function read(row: Row, name: string, key: string): string {
  const value = row.fieldValues[name] ?? row.fieldValues[`/attributes/${key}`];
  if (value == null) return '';
  return (typeof value === 'object' ? JSON.stringify(value) : String(value)).trim();
}

const STATUS: Record<string, string> = {
  flying: 'Flying',
  loft: 'In the loft',
  'in the loft': 'In the loft',
  grounded: 'Grounded',
};

/** Today at the field, whatever the clock zone of the desk computer is. */
export function todayInBoituva(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function isoDate(value: string): string | null {
  const match = value.match(/\d{4}-\d{2}-\d{2}/);
  return match && !Number.isNaN(Date.parse(match[0])) ? match[0] : null;
}

export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

export function toRigs(rows: Row[], today: string): Rig[] {
  const rigs = rows.flatMap((row): Rig[] => {
    const name = (row.content ?? '').trim() || read(row, 'Rig', '/text');
    const owner = read(row, 'Owner', '@owner');
    const rawDue = read(row, 'Repack due', '@rpdue');
    const rawStatus = read(row, 'Status', '@stat0');
    // Skip blank lines and the title line of the list.
    if (!owner && !rawDue && !rawStatus && (!name || name === 'Reserve Repacks')) return [];

    const due = isoDate(rawDue);
    const status = STATUS[rawStatus.toLowerCase()] ?? rawStatus;
    const days = due == null ? null : Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000);

    let why = '';
    if (days == null) why = rawDue ? 'DATE NOT READABLE' : 'NO DATE';
    else if (days < 0) why = `OVERDUE ${-days} ${days === -1 ? 'DAY' : 'DAYS'}`;
    else if (status !== 'Flying') why = status ? status.toUpperCase() : 'NO STATUS';

    const mayFly = why === '';
    if (mayFly) why = days === 0 ? 'LAST DAY' : `${days} ${days === 1 ? 'day' : 'days'} left`;

    return [{ id: row.id, rig: name || '(no name)', owner, jumps: read(row, 'Jumps since service', '@jumps'), due, status, days, mayFly, why }];
  });
  // Rows with no readable date first, then the earliest date.
  return rigs.sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || a.rig.localeCompare(b.rig));
}
