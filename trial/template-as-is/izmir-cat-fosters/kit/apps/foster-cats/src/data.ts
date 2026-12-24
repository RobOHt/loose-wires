import {
  CATS_PROJECT_ID,
  CAT_FIELDS,
  REQUESTS_PROJECT_ID,
  REQUEST_FIELDS,
  STATUS_NAMES,
} from './config';

export interface Cat {
  id: string;
  name: string;
  home: string;
  age: string;
  vaccine: string; // YYYY-MM-DD, or ''
  status: string; // the name the user sees
}

interface Node {
  id: string;
  parentId?: string | null;
  fieldValues?: Record<string, unknown>;
}

const nodesUrl = (projectId: string) => `/api/taskade/projects/${projectId}/nodes`;

const text = (value: unknown) => (value == null ? '' : String(value).trim());

// A date can arrive as "2027-01-25" or as an object that holds it.
const day = (value: unknown) => /\d{4}-\d{2}-\d{2}/.exec(JSON.stringify(value ?? ''))?.[0] ?? '';

export async function loadCats(): Promise<Cat[]> {
  const response = await fetch(nodesUrl(CATS_PROJECT_ID));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.json();
  const nodes: Node[] | undefined = body?.payload?.nodes;
  if (!body?.ok || !Array.isArray(nodes)) throw new Error('Unexpected answer');

  return nodes.flatMap((node) => {
    const values = node.fieldValues ?? {};
    const get = (field: string) => values[`/attributes/${field}`];
    const name = text(values['/text']);
    const hasField = Object.values(CAT_FIELDS).some((field) => text(get(field)) !== '');
    // The heading of the list is not a cat.
    if (name === '' || (!hasField && name === 'Foster Cats')) return [];
    const status = text(get(CAT_FIELDS.status));
    return [
      {
        id: node.id,
        name,
        home: text(get(CAT_FIELDS.home)),
        age: text(get(CAT_FIELDS.age)),
        vaccine: day(get(CAT_FIELDS.vaccine)),
        status: STATUS_NAMES[status] ?? status,
      },
    ];
  });
}

export async function sendRequest(request: {
  person: string;
  phone: string;
  cat: string;
  pets: 'yes' | 'no';
}): Promise<void> {
  const response = await fetch(nodesUrl(REQUESTS_PROJECT_ID), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      '/text': request.person,
      [`/attributes/${REQUEST_FIELDS.phone}`]: request.phone,
      [`/attributes/${REQUEST_FIELDS.cat}`]: request.cat,
      [`/attributes/${REQUEST_FIELDS.pets}`]: request.pets,
    }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.json().catch(() => null);
  if (body?.ok === false) throw new Error('The request was not saved');
}
