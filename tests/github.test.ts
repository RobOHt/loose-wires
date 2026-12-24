import { describe, expect, it, vi } from "vitest";
import { filesFromGitHub, parseRepo } from "../src/github.ts";

const answer = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
/** A GitHub with these files, which records every address it is asked for. */
function github(files: Record<string, string>, more: { truncated?: boolean } = {}) {
  const asked: string[] = [];
  const get = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    asked.push(url);
    if (url.startsWith("https://api.github.com/")) return answer({ tree: Object.keys(files).map((path) => ({ path, type: "blob" })), ...more });
    const path = decodeURIComponent(url.split("/HEAD/")[1]);
    return path in files ? answer(files[path]) : answer("", 404);
  });
  return { get: get as unknown as typeof fetch, asked };
}

describe("parseRepo", () => {
  it.each(["owner/repo", "https://github.com/owner/repo", "github.com/owner/repo.git", "https://github.com/owner/repo/tree/main/apps", " owner/repo "])("reads %s", (text) =>
    expect(parseRepo(text)).toEqual({ owner: "owner", repo: "repo" }));
  it.each(["", "owner", "https://example.com/"])("refuses %j", (text) => expect(parseRepo(text)).toBeNull());
});

describe("filesFromGitHub", () => {
  it("reads the kit, and only names the shared files", async () => {
    const { get, asked } = github({
      "manifest.json": "{}",
      "projects/a.json": "{}",
      "apps/default/src/App.tsx": "code",
      "apps/default/src/components/ui/card.tsx": "shared",
      "apps/default/public/logo.png": "",
      "README.md": "",
    });
    const files = await filesFromGitHub("owner/repo", get);
    expect(files.get("apps/default/src/App.tsx")).toBe("code");
    expect(files.get("apps/default/src/components/ui/card.tsx")).toBe("");
    expect(files.has("README.md")).toBe(false);
    expect(asked.filter((url) => url.includes("raw.githubusercontent.com"))).toHaveLength(3);
  });
  it("says what is wrong in words", async () => {
    await expect(filesFromGitHub("nope", github({}).get)).rejects.toThrow(/Try owner\/repo/);
    await expect(filesFromGitHub("owner/repo", github({ "README.md": "" }).get)).rejects.toThrow(/not an App Kit/);
    await expect(filesFromGitHub("owner/repo", github({ "projects/a.json": "{}" }, { truncated: true }).get)).rejects.toThrow(/too big/);
    await expect(filesFromGitHub("owner/repo", (async () => answer("", 404)) as unknown as typeof fetch)).rejects.toThrow(/no public repository/);
    await expect(filesFromGitHub("owner/repo", (async () => answer("", 403)) as unknown as typeof fetch)).rejects.toThrow(/limiting requests/);
  });
});
