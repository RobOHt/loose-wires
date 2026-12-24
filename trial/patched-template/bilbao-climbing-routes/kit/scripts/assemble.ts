/**
 * Assembles individual JSON files from agents/, automations/, projects/, templates/, apps/ and
 * agent-teams/ into a single SpaceBundleData workspace.json file.
 *
 * Reads both kit layouts (see docs/APP-KIT-SPEC.md):
 *   - format 1.0: an app is one JSON file, apps/<id>.json (a FileSystemTree)
 *   - format 1.1: an app is a directory of source files, apps/<id>/**
 *     ("Export to GitHub" writes this layout)
 *
 * Also copies manifest.json to dist/manifest.json. The import route accepts
 * only the bundle keys, so manifest fields such as version and
 * minPlatformVersion stay in that file and are not sent.
 *
 * Usage: npx tsx scripts/assemble.ts [kit-directory]
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

import { readAppDirectory, selectAppSources } from './app-directory';
import { fieldsOfFile, ITEM_KINDS, type Fields, type ItemKind } from './kit-items';

const ROOT = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '..'));
const OUT = path.join(ROOT, 'dist');

interface SpaceBundleData {
  version: '1';
  name?: string;
  description?: string;
  items: Record<string, unknown>;
}

function readJsonFiles(dir: string): Array<{ name: string; data: unknown }> {
  const fullPath = path.join(ROOT, dir);
  if (!fs.existsSync(fullPath)) return [];
  const results: Array<{ name: string; data: unknown }> = [];
  for (const f of fs.readdirSync(fullPath).filter((f) => f.endsWith('.json'))) {
    const filePath = path.join(fullPath, f);
    try {
      results.push({
        name: path.basename(f, '.json'),
        data: JSON.parse(fs.readFileSync(filePath, 'utf-8')),
      });
    } catch (err) {
      console.error(`Error: Failed to parse ${dir}/${f}: ${(err as Error).message}`);
      process.exit(1);
    }
  }
  return results;
}

// Apps in both layouts. selectAppSources applies the rule that the directory wins.
function readApps(): Array<{ name: string; files: unknown; branding?: unknown }> {
  const { sources, warnings } = selectAppSources(path.join(ROOT, 'apps'));
  for (const warning of warnings) console.warn(`Warning: ${warning}`);
  const apps: Array<{ name: string; files: unknown; branding?: unknown }> = [];
  let failed = false;
  for (const source of sources) {
    if (source.layout === 'json') {
      try {
        apps.push({ name: source.name, files: JSON.parse(fs.readFileSync(source.path, 'utf-8')) });
      } catch (err) {
        console.error(`Error: Failed to parse apps/${source.name}.json: ${(err as Error).message}`);
        process.exit(1);
      }
      continue;
    }
    const app = readAppDirectory(source.path, `apps/${source.name}`);
    for (const skipped of app.skipped) console.warn(`Warning: skipped ${skipped}`);
    for (const error of app.errors) console.error(`Error: ${error}`);
    if (app.errors.length > 0) failed = true;
    apps.push({ name: source.name, files: app.files, ...(app.branding != null ? { branding: app.branding } : {}) });
  }
  if (failed) process.exit(1);
  return apps;
}

function generateRank(index: number): string {
  return `a${index}`;
}

// Read manifest
const manifestPath = path.join(ROOT, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error('Error: manifest.json not found');
  process.exit(1);
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

// npm run export lists its items here, each with the fields that the file has no place for.
const exportedItems: Record<string, Fields> = manifest.exportedItems ?? {};
const exportedIds = Object.keys(exportedItems);

function exportedFields(kind: ItemKind, name: string): Fields | undefined {
  const fields = Object.hasOwn(exportedItems, name) ? exportedItems[name] : undefined;
  return fields?.type === kind.type ? fields : undefined;
}

// Other items use the id of an item for their links, so an exported item keeps its id: the file name.
// A manifest with no formatVersion comes from "Export to GitHub". Its file names are the ids too, as
// in the product import. Every other file gets an id with a type prefix (agent-<file name>).
// An app is the exception: Taskade opens the app with the id "default", whatever its file is called.
// With any other id the import reports success, and the preview stays on the empty start page.
function itemId(kind: ItemKind, name: string): string {
  const isId = manifest.formatVersion == null || exportedFields(kind, name) != null;
  if (isId) return name;
  return kind.dir === 'apps' ? 'default' : `${kind.prefix}-${name}`;
}

// Exported media is media/<mediaId>/ (metadata.json and the file). A flat file such as media/icon.svg is not a media item.
const mediaDir = path.join(ROOT, 'media');
if (fs.existsSync(mediaDir) && fs.readdirSync(mediaDir, { withFileTypes: true }).some((e) => e.isDirectory())) {
  console.warn('Warning: media/ is skipped. The JSON import does not accept media. Use the ZIP import for media.');
}

// Read the item files
const entries: Array<{ kind: ItemKind; name: string; id: string; fields: Fields }> = [];
for (const kind of ITEM_KINDS) {
  const files =
    kind.dir === 'apps'
      ? readApps().map(({ name, ...fields }) => ({ name, fields }))
      : readJsonFiles(kind.dir).map(({ name, data }) => ({ name, fields: fieldsOfFile(kind, data) }));
  for (const { name, fields } of files) entries.push({ kind, name, id: itemId(kind, name), fields });
}

const apps = entries.filter(({ kind }) => kind.dir === 'apps');
if (apps.length > 1) {
  console.error(`Error: a kit holds one app, and apps/ has ${apps.length}: ${apps.map(({ name }) => name).join(', ')}.`);
  process.exit(1);
}

// Exported items keep the order of the export, and new items follow them.
const exportedPlace = new Map(exportedIds.map((id, index) => [id, index]));
const place = ({ id }: { id: string }) => exportedPlace.get(id) ?? exportedIds.length;
entries.sort((a, b) => place(a) - place(b));

// The import creates the items in this order, and it links an agent to the projects that the agent
// uses as knowledge. So each of these projects must stand before the agent. The same goes for the
// project that an automation starts from.
for (const item of [...entries]) {
  const template = item.fields.template as any;
  const knowledge = template?.addToKnowledgeProjectVariables;
  const links = [...(Array.isArray(knowledge) ? knowledge : []), { id: template?.trigger?.settings?.input?.projectId }];
  for (const link of links) {
    const from = entries.findIndex(({ id }) => id === link?.id);
    const to = entries.indexOf(item);
    if (from > to) entries.splice(to, 0, ...entries.splice(from, 1));
  }
}

// The import replaces the old ids in the app source with the new ones, item by item, as plain text.
// If proj-stock comes before proj-stock-log, the second id is changed halfway and points at nothing.
// So an id that holds another id in it stands first.
for (const longer of [...entries]) {
  const from = entries.indexOf(longer);
  const to = entries.findIndex(({ id }, index) => index < from && longer.id !== id && longer.id.includes(id));
  if (to !== -1) entries.splice(to, 0, ...entries.splice(from, 1));
}

// Assemble items
// No prototype: an item id such as __proto__ (a file name in an exported kit) must stay a normal key.
const items: Record<string, unknown> = Object.create(null);
for (const [index, { kind, name, id, fields }] of entries.entries()) {
  if (Object.hasOwn(items, id)) {
    console.error(`Error: two files have the item id "${id}". One of them is in ${kind.dir}/. Rename one file.`);
    process.exit(1);
  }
  items[id] = {
    type: kind.type,
    [kind.idField]: id,
    rank: generateRank(index),
    ...exportedFields(kind, name),
    ...fields,
  };
}

for (const id of exportedIds) {
  if (Object.hasOwn(items, id)) continue;
  const dir = ITEM_KINDS.find((kind) => kind.type === exportedItems[id]?.type)?.dir;
  console.warn(
    `Warning: ${dir}/${id}.json does not exist, but manifest.json lists it in exportedItems. If you renamed the file, rename it back: other items use this id for their links. If you deleted it, delete its entry too.`,
  );
}

const bundle: SpaceBundleData = {
  version: '1',
  name: manifest.name,
  description: manifest.description,
  items,
};

// Write output
fs.mkdirSync(OUT, { recursive: true });
const outPath = path.join(OUT, 'workspace.json');
fs.writeFileSync(outPath, JSON.stringify(bundle, null, 2));
fs.copyFileSync(manifestPath, path.join(OUT, 'manifest.json'));

console.log(`Assembled ${Object.keys(items).length} items into ${outPath}`);

const counts = ITEM_KINDS.map(({ label, type }) => `${label}: ${entries.filter((entry) => entry.kind.type === type).length}`);
console.log(`  ${counts.join(', ')}`);
console.log(
  `  manifest.json (version ${manifest.version ?? '(none)'}, minPlatformVersion ${manifest.minPlatformVersion ?? '(none)'}) copied to dist/manifest.json`,
);
