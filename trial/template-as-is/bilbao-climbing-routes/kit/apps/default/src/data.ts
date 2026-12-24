import { HOLDS_PROJECT_ID, REPORT_FLOW_ID, ROUTES_PROJECT_ID } from './ids';

export type Route = { id: string; name: string; grade: string; setOn: string; status: string };
export type Report = { route: string; colour: string; what: string; climber: string };

type Node = { id: string; content?: string; fieldValues?: Record<string, unknown> };

async function request(path: string, body?: unknown) {
  const response = await fetch(`/api/taskade${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

// A field comes under its column name, or under its path if the column was renamed.
function field(node: Node, name: string, key: string): string {
  const values = node.fieldValues ?? {};
  return String(values[name] ?? values[`/attributes/${key}`] ?? '').trim();
}

export async function getRoutes(): Promise<Route[]> {
  const data = await request(`/projects/${ROUTES_PROJECT_ID}/nodes`);
  const nodes: Node[] = data?.payload?.nodes ?? [];
  return nodes
    .map((node) => ({
      id: node.id,
      name: field(node, 'Route', '@route') || (node.content ?? '').trim(),
      grade: field(node, 'Grade', '@grade'),
      setOn: field(node, 'Set on', '@seton'),
      status: field(node, 'Status', '@status'),
    }))
    .filter((route) => route.name !== '' && route.name !== 'Routes Up Now');
}

/** Saves the report as a row in Loose Holds. */
export async function saveReport(report: Report): Promise<void> {
  const data = await request(`/projects/${HOLDS_PROJECT_ID}/nodes`, {
    Route: report.route,
    'Hold colour': report.colour,
    'What happens': report.what,
    Climber: report.climber,
  });
  // A renamed column is dropped without an error. Do not call that a saved report.
  if (data?.payload?.ignoredKeys?.length > 0) throw new Error('Some answers were not saved');
}

/** Runs the automation that emails the setters. It fails while the automation is off. */
export async function emailSetters(report: Report): Promise<void> {
  const data = await request(`/forms/${REPORT_FLOW_ID}/run`, report);
  if (data?.payload?.ignoredKeys?.length > 0) throw new Error('The email is missing answers');
}
