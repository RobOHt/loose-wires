// Reads a kit from a public GitHub repository, straight from the browser. One call lists the files,
// and the ones that matter come from raw.githubusercontent.com. Nothing is sent anywhere else.

const NEEDED = /^(manifest\.json|(projects|agents|automations|templates|agent-teams)\/[^/]+\.json|apps\/[^/]+\.json|apps\/[^/]+\/src\/.+\.(tsx?|jsx?|json))$/;
/** Files that every Genesis app has. Their names matter for imports, and their contents do not. */
const SHARED = /^apps\/[^/]+\/src\/(components\/(ui|ai-elements|blocks)|lib\/(agent-chat|genesis))/;
const MOST = 400;

export function parseRepo(text: string): { owner: string; repo: string } | null {
  const match = text.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/#?].*)?$/);
  return match ? { owner: match[1], repo: match[2] } : null;
}

export async function filesFromGitHub(text: string, get: typeof fetch = fetch): Promise<Map<string, string>> {
  const at = parseRepo(text);
  if (!at) throw new Error("that is not a GitHub address. Try owner/repo");
  const listing = await get(`https://api.github.com/repos/${at.owner}/${at.repo}/git/trees/HEAD?recursive=1`);
  if (listing.status === 404) throw new Error(`there is no public repository called ${at.owner}/${at.repo}`);
  if (listing.status === 403 || listing.status === 429) throw new Error("GitHub is limiting requests from your network. Try again in an hour, or drop the file here");
  if (!listing.ok) throw new Error(`GitHub answered ${listing.status}`);
  const { tree, truncated } = (await listing.json()) as { tree: { path: string; type: string }[]; truncated?: boolean };
  if (truncated) throw new Error("this repository is too big to read from the browser. Drop the .tsk file here instead");
  const paths = tree.filter((entry) => entry.type === "blob").map((entry) => entry.path);
  const wanted = paths.filter((path) => NEEDED.test(path) && !SHARED.test(path));
  if (!wanted.some((path) => /^(projects|apps)\//.test(path))) throw new Error("no projects/ or apps/ folder here, so this is not an App Kit");
  if (wanted.length > MOST) throw new Error(`this kit has ${wanted.length} files, more than this page reads. Drop the .tsk file here instead`);

  // Names of the files that are not read still count, or every import of them would look broken.
  const files = new Map(paths.filter((path) => path.startsWith("apps/")).map((path) => [path, ""]));
  const queue = [...wanted];
  const next = async (): Promise<void> => {
    for (let path = queue.shift(); path; path = queue.shift()) {
      const response = await get(`https://raw.githubusercontent.com/${at.owner}/${at.repo}/HEAD/${path.split("/").map(encodeURIComponent).join("/")}`);
      if (!response.ok) throw new Error(`could not read ${path}`);
      files.set(path, await response.text());
    }
  };
  await Promise.all(Array.from({ length: 12 }, next));
  return files;
}
