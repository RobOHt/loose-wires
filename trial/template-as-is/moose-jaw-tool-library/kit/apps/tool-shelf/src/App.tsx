import * as React from 'react';
import Helper from './Helper';
import { loadTools, offerTool, type Tool } from './tools';

const REFRESH_MS = 15000;

export default function App() {
  const [tools, setTools] = React.useState<Tool[] | null>(null);
  const [loadError, setLoadError] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [name, setName] = React.useState('');
  const [condition, setCondition] = React.useState('Good');
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState('');

  const refresh = React.useCallback(async () => {
    try {
      setTools(await loadTools());
      setLoadError('');
    } catch (error) {
      setLoadError((error as Error).message);
    }
  }, []);

  // Read the list again from time to time, so that edits made in Taskade show up here.
  React.useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setNotice('');
    try {
      await offerTool(name.trim(), condition);
      setName('');
      setCondition('Good');
      setNotice('Thank you! Your offer is on the list.');
      await refresh();
    } catch (error) {
      setNotice(`${(error as Error).message}. Please try again.`);
    } finally {
      setSaving(false);
    }
  }

  const query = search.trim().toLowerCase();
  const shown = (tools ?? []).filter((tool) => !query || tool.name.toLowerCase().includes(query) || tool.bin === query);

  return (
    <div className="min-h-screen bg-background p-4 sm:p-8">
      <main className="mx-auto max-w-3xl space-y-6">
        <header>
          <h1 className="text-3xl font-bold">Tool Shelf</h1>
          <p className="text-muted-foreground">Moose Jaw Tool Library · Saturdays in the church basement</p>
        </header>

        <section>
          <input
            className="w-full rounded-md border bg-background px-3 py-2"
            aria-label="Search by tool or bin number"
            placeholder="Search by tool or bin number"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {loadError && <p className="mt-2 text-sm text-red-600">{loadError}</p>}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  {['Tool', 'Bin Number', 'Condition', 'Last Checked', 'Status'].map((heading) => (
                    <th key={heading} className="p-2">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((tool) => (
                  <tr key={tool.id} className="border-b">
                    <td className="p-2 font-medium">{tool.name}</td>
                    <td className="p-2">{tool.bin}</td>
                    <td className="p-2">{tool.condition}</td>
                    <td className="p-2 whitespace-nowrap">{tool.checked}</td>
                    <td className="p-2">{tool.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {tools === null && !loadError && <p className="p-2 text-sm">Loading…</p>}
          {tools !== null && shown.length === 0 && <p className="p-2 text-sm">No tools found.</p>}
        </section>

        <section className="rounded-lg border p-4">
          <h2 className="text-lg font-semibold">Offer us a tool</h2>
          <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2">
            <label className="min-w-48 flex-1 text-sm">
              Tool
              <input
                className="mt-1 w-full rounded-md border bg-background px-3 py-2"
                required
                maxLength={120}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="text-sm">
              Condition
              <select
                className="mt-1 block rounded-md border bg-background px-3 py-2"
                value={condition}
                onChange={(event) => setCondition(event.target.value)}
              >
                <option>Good</option>
                <option>Worn</option>
                <option>Broken</option>
              </select>
            </label>
            <button className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" disabled={saving}>
              {saving ? 'Sending…' : 'Offer it'}
            </button>
          </form>
          <p className="mt-2 text-sm" role="status">{notice}</p>
        </section>

        <Helper />
      </main>
    </div>
  );
}
