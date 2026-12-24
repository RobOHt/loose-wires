// Builds an app the way the platform does, as far as I could see from outside: the kit's own files
// first, then the files every app shares (UI components, data helpers), then npm packages.
// The shared files belong to Taskade and are not part of this repository. PLATFORM_DIR points at a
// local copy, taken from a public export, and only this test uses it.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { build, type Plugin } from "esbuild";

const PLATFORM = process.env.PLATFORM_DIR ?? "";
const EXTENSIONS = ["", ".tsx", ".ts", ".jsx", ".js", ".json", ".css", "/index.tsx", "/index.ts", "/index.js"];

export interface Built {
  ok: boolean;
  js: string;
  css: string;
  error?: string;
}

export async function buildApp(files: Map<string, string>): Promise<Built> {
  // Seen on the real thing: without src/main.tsx the build fails, and the platform does not add it.
  if (!files.has("src/main.tsx")) return { ok: false, js: "", css: "", error: "src/main.tsx is not in the kit" };
  const loader = (path: string) => (path.endsWith(".css") ? "css" : path.endsWith(".json") ? "json" : path.endsWith(".ts") ? "ts" : "tsx");
  const kit: Plugin = {
    name: "kit",
    setup(b) {
      const find = (base: string): { path: string; namespace: string } | undefined => {
        for (const ext of EXTENSIONS) if (files.has(base + ext)) return { path: base + ext, namespace: "kit" };
        // main.tsx and index.css are the kit's own, so the shared copy is no stand-in for them.
        for (const ext of EXTENSIONS) {
          const path = join(PLATFORM, base + ext);
          if (!/^src\/(main\.tsx|index\.css|App\.tsx)$/.test(base + ext) && base + ext !== base + "" && existsSync(path)) return { path: base + ext, namespace: "platform" };
          if (ext === "" && /\.\w+$/.test(base) && !/^src\/(main\.tsx|index\.css|App\.tsx)$/.test(base) && existsSync(path)) return { path: base, namespace: "platform" };
        }
        return undefined;
      };
      b.onResolve({ filter: /.*/ }, (args) => {
        if (args.kind === "entry-point") return { path: "src/main.tsx", namespace: "kit" };
        if (args.path === "@taskade/genesis-client") return { path: args.path, namespace: "stub" };
        if (args.namespace !== "kit" && args.namespace !== "platform") return undefined;
        let base: string | undefined;
        if (args.path.startsWith("@/")) base = `src/${args.path.slice(2)}`;
        else if (args.path.startsWith(".")) {
          const parts = args.importer.split("/").slice(0, -1);
          for (const part of args.path.split("/")) part === ".." ? parts.pop() : part !== "." && parts.push(part);
          base = parts.join("/");
        } else if (/^(https?:|data:)/.test(args.path) || args.kind === "url-token") return { path: args.path, external: true };
        else return b.resolve(args.path, { resolveDir: PLATFORM, kind: args.kind });
        return find(base) ?? { errors: [{ text: `"${args.path}" is not in the kit or the platform (from ${args.importer})` }] };
      });
      b.onLoad({ filter: /.*/, namespace: "kit" }, (args) => ({ contents: files.get(args.path) ?? "", loader: loader(args.path), resolveDir: PLATFORM }));
      b.onLoad({ filter: /.*/, namespace: "platform" }, (args) => ({ contents: readFileSync(join(PLATFORM, args.path), "utf8"), loader: loader(args.path), resolveDir: PLATFORM }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export class GenesisClient { static proxy() { throw new Error('not here') } }; export default GenesisClient;", loader: "js" }));
    },
  };
  try {
    const out = await build({
      entryPoints: ["src/main.tsx"],
      bundle: true,
      write: false,
      outdir: "out",
      format: "iife",
      jsx: "automatic",
      target: "es2022",
      minify: true,
      logLevel: "silent",
      define: { "process.env.NODE_ENV": '"production"' },
      loader: { ".svg": "dataurl", ".png": "dataurl", ".woff": "empty", ".woff2": "empty", ".ttf": "empty" },
      plugins: [kit],
    });
    return {
      ok: true,
      js: out.outputFiles.find((file) => file.path.endsWith(".js"))?.text ?? "",
      css: out.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "",
    };
  } catch (error) {
    return { ok: false, js: "", css: "", error: (error as Error).message.split("\n").slice(0, 4).join(" ").slice(0, 400) };
  }
}
