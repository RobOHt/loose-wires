// Finds every place where an app's source names a project, an agent, an automation or a field.
// It reads the syntax tree, so an id in a comment or a doc example is never counted, and it follows
// constants through imports and through helper functions such as useRows(projectId).
import { parse } from "@babel/parser";
import type { Expression, Node } from "@babel/types";

export type Wants = "project" | "agent" | "publicAgent" | "automation";

export interface CodeRef {
  wants: Wants;
  id: string;
  file: string;
  line: number;
  /** The call, attribute or address that uses the id. */
  via: string;
  writes: boolean;
}

export interface FieldUse {
  /** Any one of these is enough, because the code falls back from one key to the next. */
  keys: string[];
  file: string;
  line: number;
  writes: boolean;
  /** Set when the call itself names the project, as createNode(PROJECT, { ... }) does. */
  project?: string;
}

export interface AppUse {
  refs: CodeRef[];
  fields: FieldUse[];
  /** Ids that are only known when the app runs, so they cannot be checked here. */
  dynamic: { wants: Wants; file: string; line: number; via: string }[];
  /** Relative or "@/" imports that no file in the kit answers. */
  missingImports: { from: string; file: string; line: number }[];
  /** Rows filtered by parentId !== null, which returns nothing in a flat list. */
  parentFilters: { file: string; line: number }[];
  /** Files each file imports from inside the app. */
  imports: Map<string, Set<string>>;
  broken: { file: string; reason: string }[];
}

type Value =
  | { t: "str"; v: string }
  | { t: "obj"; props: Map<string, Value | undefined> }
  | { t: "arr"; items: (Value | undefined)[] };

/** Stands for a part of a string that is only known when the app runs. */
const HOLE = "\u0000";

interface Module {
  path: string;
  body: Node;
  consts: Map<string, Node>;
  functions: Map<string, FunctionLike>;
  imports: Map<string, { from: string; name: string }>;
  /** Exported name to local name. */
  exports: Map<string, string>;
  reexports: { from: string; names: Map<string, string> | "all" }[];
}

type FunctionLike = Extract<Node, { type: "FunctionDeclaration" | "ArrowFunctionExpression" | "FunctionExpression" | "ObjectMethod" }>;

/** Files that come with every Genesis app. Their own code names no item of this kit. */
const PLATFORM = /^src\/(components\/(ui|ai-elements|blocks)\/|lib\/(genesis|gateway|agent-chat|icons|utils|leaflet|theme|createPersistentStore)|styles\/|main\.tsx$)/;

/** Taskade's typed helpers, with the position of the id and whether the call saves something. */
const HELPERS: Record<string, { wants: Wants; writes?: boolean; keysAt?: number }> = {
  getNodes: { wants: "project" },
  getNodesIfChanged: { wants: "project" },
  useLiveNodes: { wants: "project" },
  createNode: { wants: "project", writes: true, keysAt: 1 },
  updateNode: { wants: "project", writes: true, keysAt: 2 },
  deleteNode: { wants: "project", writes: true },
  submitForm: { wants: "automation", writes: true },
  runFlow: { wants: "automation", writes: true },
  getFlowRuns: { wants: "automation" },
  createConversation: { wants: "agent" },
  createAgentChat: { wants: "agent" },
  listConversations: { wants: "agent" },
  getConversation: { wants: "agent" },
  getAgentProfile: { wants: "agent" },
};
/** getTitle is not here, because it falls back to the text of the row. */
const FIELD_READERS = new Set(["getFieldValue", "getFieldNumber"]);
const ATTRIBUTES: Record<string, Wants> = {
  agentId: "agent",
  publicAgentId: "publicAgent",
  projectId: "project",
  flowId: "automation",
};
const URL_PARTS: Record<string, Wants> = {
  projects: "project",
  agents: "agent",
  webhooks: "automation",
  forms: "automation",
  flows: "automation",
  automations: "automation",
};

const CODE = /\.(tsx?|jsx?|mjs)$/;
const EXTENSIONS = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".json", ".css", "/index.ts", "/index.tsx", "/index.js", "/index.jsx"];

const line = (node: Node) => node.loc?.start.line ?? 0;

function children(node: Node): Node[] {
  const out: Node[] = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc" || key.endsWith("Comments")) continue;
    if (Array.isArray(value)) for (const child of value) isNode(child) && out.push(child);
    else if (isNode(value)) out.push(value);
  }
  return out;
}
const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && typeof (value as Node).type === "string";

/** Drops the wrappers that TypeScript adds around a value. */
function bare(node: Node): Node {
  let at = node;
  while (
    at.type === "TSAsExpression" ||
    at.type === "TSSatisfiesExpression" ||
    at.type === "TSNonNullExpression" ||
    at.type === "ParenthesizedExpression" ||
    at.type === "AwaitExpression"
  )
    at = at.type === "AwaitExpression" ? at.argument : at.expression;
  return at;
}

const isFunction = (node: Node | null | undefined): node is FunctionLike =>
  node != null && ["FunctionDeclaration", "ArrowFunctionExpression", "FunctionExpression", "ObjectMethod"].includes(node.type);

/** A function wrapped in useCallback, useMemo, memo or React.memo still takes the same arguments. */
function unwrapFunction(node: Node): FunctionLike | undefined {
  const at = bare(node);
  if (isFunction(at)) return at;
  if (at.type === "CallExpression" && at.arguments[0] && isNode(at.arguments[0])) {
    const name = calleeName(at.callee as Node);
    if (name && /(^|\.)(useCallback|memo|forwardRef|cache|debounce)$/.test(name)) return unwrapFunction(at.arguments[0]);
  }
  return undefined;
}

function calleeName(node: Node): string | undefined {
  const at = bare(node);
  if (at.type === "Identifier") return at.name;
  if (at.type === "MemberExpression" || at.type === "OptionalMemberExpression") {
    const left = calleeName(at.object);
    const right = !at.computed && at.property.type === "Identifier" ? at.property.name : undefined;
    return left && right ? `${left}.${right}` : right;
  }
  return undefined;
}

const propName = (key: Node): string | undefined =>
  key.type === "Identifier" ? key.name : key.type === "StringLiteral" ? key.value : key.type === "NumericLiteral" ? String(key.value) : undefined;

function readModule(path: string, text: string): Module {
  const typed = !/\.(jsx?|mjs)$/.test(path);
  const ast = parse(text, {
    sourceType: "module",
    errorRecovery: true,
    plugins: path.endsWith(".ts") ? ["typescript"] : typed ? ["typescript", "jsx"] : ["jsx"],
  });
  const mod: Module = {
    path,
    body: ast.program,
    consts: new Map(),
    functions: new Map(),
    imports: new Map(),
    exports: new Map(),
    reexports: [],
  };
  const declare = (node: Node, exported: boolean) => {
    if (node.type === "FunctionDeclaration" && node.id) {
      mod.functions.set(node.id.name, node);
      if (exported) mod.exports.set(node.id.name, node.id.name);
    }
    if (node.type !== "VariableDeclaration") return;
    for (const item of node.declarations) {
      if (item.id.type !== "Identifier" || !item.init) continue;
      const fn = unwrapFunction(item.init);
      if (fn) mod.functions.set(item.id.name, fn);
      else if (node.kind === "const") mod.consts.set(item.id.name, item.init);
      if (exported) mod.exports.set(item.id.name, item.id.name);
      // const api = { rows: (id) => ... } is called as api.rows(id).
      const value = bare(item.init);
      if (value.type === "ObjectExpression")
        for (const prop of value.properties) {
          const key = prop.type === "SpreadElement" ? undefined : propName(prop.key);
          const method = prop.type === "ObjectMethod" ? prop : prop.type === "ObjectProperty" ? unwrapFunction(prop.value) : undefined;
          if (key && method) mod.functions.set(`${item.id.name}.${key}`, method);
        }
    }
  };
  for (const node of ast.program.body) {
    if (node.type === "ImportDeclaration") {
      for (const spec of node.specifiers) {
        const name =
          spec.type === "ImportDefaultSpecifier" ? "default" : spec.type === "ImportNamespaceSpecifier" ? "*" : propName(spec.imported);
        if (name) mod.imports.set(spec.local.name, { from: node.source.value, name });
      }
    } else if (node.type === "ExportNamedDeclaration") {
      if (node.declaration) declare(node.declaration, true);
      const names = new Map<string, string>();
      for (const spec of node.specifiers)
        if (spec.type === "ExportSpecifier") names.set(propName(spec.exported) ?? "", propName(spec.local as Node) ?? "");
      if (node.source) mod.reexports.push({ from: node.source.value, names });
      else for (const [exported, local] of names) mod.exports.set(exported, local);
    } else if (node.type === "ExportAllDeclaration") mod.reexports.push({ from: node.source.value, names: "all" });
    else if (node.type === "ExportDefaultDeclaration") {
      const value = node.declaration as Node;
      const fn = unwrapFunction(value);
      if (fn) {
        const name = value.type === "FunctionDeclaration" && value.id ? value.id.name : "default";
        mod.functions.set(name, fn);
        mod.exports.set("default", name);
      } else if (bare(value).type === "Identifier") mod.exports.set("default", (bare(value) as { name: string }).name);
      else {
        mod.consts.set("default", value);
        mod.exports.set("default", "default");
      }
    } else declare(node, false);
  }
  return mod;
}

export function readAppCode(files: Map<string, string>): AppUse {
  const use: AppUse = { refs: [], fields: [], dynamic: [], missingImports: [], parentFilters: [], imports: new Map(), broken: [] };
  const modules = new Map<string, Module>();
  for (const [path, text] of files) {
    if (!CODE.test(path) || /\.(test|spec|d)\.[jt]sx?$/.test(path)) continue;
    if (!path.startsWith("src/")) continue;
    try {
      modules.set(path, readModule(path, text));
    } catch (error) {
      use.broken.push({ file: path, reason: (error as Error).message });
    }
  }

  const locate = (from: string, spec: string): string | undefined => {
    let base: string;
    if (spec.startsWith("@/")) base = `src/${spec.slice(2)}`;
    else if (spec.startsWith(".")) {
      const parts = from.split("/").slice(0, -1);
      for (const part of spec.split("/")) {
        if (part === "..") parts.pop();
        else if (part !== ".") parts.push(part);
      }
      base = parts.join("/");
    } else return undefined;
    base = base.replace(/\?.*$/, "");
    const stem = base.replace(/\.jsx?$/, "");
    return EXTENSIONS.map((ext) => base + ext).concat(EXTENSIONS.map((ext) => stem + ext)).find((path) => files.has(path));
  };

  /** Follows an imported or re-exported name to the module that declares it. */
  const origin = (mod: Module, name: string, depth = 0): { mod: Module; name: string } | undefined => {
    if (depth > 8) return undefined;
    if (mod.consts.has(name) || mod.functions.has(name)) return { mod, name };
    const imported = mod.imports.get(name);
    if (!imported) return undefined;
    const target = modules.get(locate(mod.path, imported.from) ?? "");
    return target ? exported(target, imported.name, depth + 1) : undefined;
  };
  const exported = (mod: Module, name: string, depth: number): { mod: Module; name: string } | undefined => {
    if (depth > 8) return undefined;
    const local = mod.exports.get(name);
    if (local) return origin(mod, local, depth + 1) ?? { mod, name: local };
    for (const again of mod.reexports) {
      const wanted = again.names === "all" ? name : again.names.get(name);
      const target = wanted ? modules.get(locate(mod.path, again.from) ?? "") : undefined;
      const found = target && wanted ? exported(target, wanted, depth + 1) : undefined;
      if (found) return found;
    }
    return undefined;
  };

  type Scope = Map<string, Value | undefined>;

  const evaluate = (mod: Module, raw: Node | null | undefined, scope: Scope, depth = 0): Value | undefined => {
    if (!raw || depth > 25) return undefined;
    const node = bare(raw);
    const next = (child: Node | null | undefined) => evaluate(mod, child, scope, depth + 1);
    switch (node.type) {
      case "StringLiteral":
        return { t: "str", v: node.value };
      case "NumericLiteral":
        return { t: "str", v: String(node.value) };
      case "TemplateLiteral": {
        let text = "";
        node.quasis.forEach((quasi, i) => {
          text += quasi.value.cooked ?? quasi.value.raw;
          const hole = node.expressions[i];
          if (!hole) return;
          const value = next(hole as Node);
          text += value?.t === "str" ? value.v : HOLE;
        });
        return { t: "str", v: text };
      }
      case "BinaryExpression": {
        if (node.operator !== "+") return undefined;
        const left = next(node.left as Node);
        const right = next(node.right);
        if (left?.t !== "str" && right?.t !== "str") return undefined;
        return { t: "str", v: (left?.t === "str" ? left.v : HOLE) + (right?.t === "str" ? right.v : HOLE) };
      }
      case "LogicalExpression":
        return next(node.left) ?? next(node.right);
      case "ConditionalExpression":
        return next(node.consequent) ?? next(node.alternate);
      case "CallExpression": {
        // encodeURIComponent(id) and String(id) do not change which item is named.
        const name = calleeName(node.callee as Node);
        const first = node.arguments[0];
        if (name && /^(encodeURIComponent|encodeURI|String|Object\.freeze)$/.test(name) && first && isNode(first)) return next(first);
        return undefined;
      }
      case "ObjectExpression": {
        const props = new Map<string, Value | undefined>();
        for (const prop of node.properties) {
          if (prop.type === "SpreadElement") {
            const spread = next(prop.argument);
            if (spread?.t === "obj") for (const [key, value] of spread.props) props.set(key, value);
          } else if (prop.type === "ObjectProperty") {
            const computed = prop.computed ? next(prop.key as Node) : undefined;
            const key = prop.computed ? (computed?.t === "str" ? computed.v : undefined) : propName(prop.key as Node);
            if (key != null) props.set(key, next(prop.value as Node));
          }
        }
        return { t: "obj", props };
      }
      case "ArrayExpression":
        return { t: "arr", items: node.elements.map((element) => (element && element.type !== "SpreadElement" ? next(element) : undefined)) };
      case "Identifier": {
        if (scope.has(node.name)) return scope.get(node.name);
        const found = origin(mod, node.name);
        const init = found?.mod.consts.get(found.name);
        return init && found ? evaluate(found.mod, init, new Map(), depth + 1) : undefined;
      }
      case "MemberExpression":
      case "OptionalMemberExpression": {
        const object = next(node.object);
        if (!object) {
          // import * as IDS from "./ids", then IDS.ROADMAP
          if (node.object.type === "Identifier" && !node.computed && node.property.type === "Identifier") {
            const star = mod.imports.get(node.object.name);
            const target = star?.name === "*" ? modules.get(locate(mod.path, star.from) ?? "") : undefined;
            const found = target && exported(target, node.property.name, 0);
            const init = found?.mod.consts.get(found.name);
            if (init && found) return evaluate(found.mod, init, new Map(), depth + 1);
          }
          return undefined;
        }
        const computed = node.computed ? next(node.property) : undefined;
        const key = node.computed ? (computed?.t === "str" ? computed.v : undefined) : propName(node.property);
        if (key == null) return undefined;
        if (object.t === "obj") return object.props.get(key);
        if (object.t === "arr") return object.items[Number(key)];
        return undefined;
      }
      default:
        return undefined;
    }
  };

  // A function whose parameter ends up in one of the places above passes the question on to its callers.
  type Sink = { wants: Wants; writes: boolean; via: string; keysAt?: number };
  const sinks = new Map<string, Map<number, Sink>>();
  const seen = new Set<string>();
  const noteRef = (ref: CodeRef) => {
    const key = `${ref.wants}|${ref.id}|${ref.file}|${ref.line}|${ref.writes}`;
    if (seen.has(key)) return;
    seen.add(key);
    use.refs.push(ref);
  };

  type Frame = { params: Map<string, { fn: string; index: number }>; scope: Scope };

  /** Records what `node` names, or marks the enclosing function when the name is one of its parameters. */
  const sinkValue = (mod: Module, node: Node, frame: Frame, sink: Sink, report: boolean, at: Node): boolean => {
    let grew = false;
    const value = evaluate(mod, node, frame.scope);
    const texts = value?.t === "str" ? [value.v] : value?.t === "arr" ? value.items.flatMap((item) => (item?.t === "str" ? [item.v] : [])) : [];
    for (const text of texts)
      if (report && text && !text.includes(HOLE))
        noteRef({ wants: sink.wants, id: text, file: mod.path, line: line(at), via: sink.via, writes: sink.writes });
    if (texts.length) return grew;
    const inner = bare(node);
    // A parameter used directly, or a property of a parameter object: useRows({ projectId }).
    const name = inner.type === "Identifier" ? inner.name : undefined;
    const param = name ? frame.params.get(name) : undefined;
    if (param) {
      const known = sinks.get(param.fn) ?? new Map<number, Sink>();
      if (!known.has(param.index)) {
        known.set(param.index, sink);
        sinks.set(param.fn, known);
        grew = true;
      }
      return grew;
    }
    if (report && inner.type !== "NullLiteral" && !(inner.type === "Identifier" && inner.name === "undefined"))
      use.dynamic.push({ wants: sink.wants, file: mod.path, line: line(at), via: sink.via });
    return grew;
  };

  const visit = (mod: Module, node: Node, frame: Frame, report: boolean): boolean => {
    let grew = false;

    if (isFunction(node)) {
      const own = [...mod.functions].find(([, fn]) => fn === node)?.[0];
      const params = new Map(frame.params);
      const scope: Scope = new Map(frame.scope);
      node.params.forEach((param, index) => {
        const target = param.type === "AssignmentPattern" ? param.left : param;
        if (target.type === "Identifier") {
          params.delete(target.name);
          if (own) params.set(target.name, { fn: `${mod.path}#${own}`, index });
          // An unknown parameter hides a constant with the same name. A default value is used as is.
          scope.set(target.name, param.type === "AssignmentPattern" ? evaluate(mod, param.right, frame.scope) : undefined);
        } else if (target.type === "ObjectPattern")
          for (const prop of target.properties)
            if (prop.type === "ObjectProperty") {
              const local = prop.value.type === "AssignmentPattern" ? prop.value.left : prop.value;
              if (local.type === "Identifier") {
                params.delete(local.name);
                scope.set(local.name, undefined);
              }
            }
      });
      frame = { params, scope };
    }

    // Constants declared inside a function are visible to the code after them.
    if (node.type === "BlockStatement") {
      const scope: Scope = new Map(frame.scope);
      frame = { params: frame.params, scope };
      for (const statement of node.body)
        if (statement.type === "VariableDeclaration" && statement.kind === "const")
          for (const item of statement.declarations)
            if (item.id.type === "Identifier" && item.init) {
              const value = evaluate(mod, item.init, scope);
              if (value) scope.set(item.id.name, value);
              else if (scope.has(item.id.name)) scope.set(item.id.name, undefined);
            }
    }

    if (node.type === "StringLiteral" || node.type === "TemplateLiteral") {
      const value = evaluate(mod, node, frame.scope);
      if (value?.t === "str") grew = address(mod, node, value.v, frame, report) || grew;
    }

    if (node.type === "CallExpression" || node.type === "OptionalCallExpression") {
      const name = calleeName(node.callee as Node);
      const args = node.arguments.filter(isNode) as Node[];
      const last = name?.split(".").pop();
      const local = name ? origin(mod, name) : undefined;
      const platform = last != null && HELPERS[last] && (!local || PLATFORM.test(local.mod.path)) ? HELPERS[last] : undefined;
      if (platform && last && args[0]) {
        const sink: Sink = { wants: platform.wants, writes: platform.writes ?? false, via: last, keysAt: platform.keysAt };
        grew = sinkValue(mod, args[0], frame, sink, report, node) || grew;
        if (report && platform.keysAt != null && args[platform.keysAt]) {
          const id = evaluate(mod, args[0], frame.scope);
          writeKeys(mod, args[platform.keysAt], id?.t === "str" && !id.v.includes(HOLE) ? id.v : undefined);
        }
      }
      if (report && last && FIELD_READERS.has(last) && args.length > 1) {
        const keys = args.slice(1).flatMap((arg) => {
          const value = evaluate(mod, arg, frame.scope);
          return value?.t === "str" && !value.v.includes(HOLE) ? [value.v] : [];
        });
        if (keys.length) use.fields.push({ keys, file: mod.path, line: line(node), writes: false });
      }
      if (local && !platform)
        for (const [index, sink] of sinks.get(`${local.mod.path}#${local.name}`) ?? [])
          if (args[index]) grew = sinkValue(mod, args[index], frame, { ...sink, via: `${name}()` }, report, node) || grew;
      if (report && last === "filter" && args[0] && filtersParents(args[0])) use.parentFilters.push({ file: mod.path, line: line(node) });
    }

    if (node.type === "JSXAttribute" && node.name.type === "JSXIdentifier" && ATTRIBUTES[node.name.name] && node.value) {
      const value = node.value.type === "JSXExpressionContainer" ? node.value.expression : node.value;
      const wants = ATTRIBUTES[node.name.name];
      if (value.type !== "JSXEmptyExpression")
        grew = sinkValue(mod, value as Node, frame, { wants, writes: false, via: `${node.name.name}=` }, report, node) || grew;
    }

    if (report) fieldReads(mod, node, frame.scope);
    for (const child of children(node)) grew = visit(mod, child, frame, report) || grew;
    return grew;
  };

  /** Reads ids out of an address such as `/api/taskade/projects/${id}/nodes`. */
  const address = (mod: Module, node: Node, text: string, frame: Frame, report: boolean): boolean => {
    let grew = false;
    const pattern = /(^|\/)(projects|agents|webhooks|forms|flows|automations)\/([^/?#\s"'`]+)(?=[/?#]|$)/g;
    // A plain path like "src/projects/list" is not a call, so ask for the gateway or a known ending.
    if (!/\/api\/taskade\//.test(text) && !/^\/(projects|agents|webhooks|forms|flows)\/[^/]+\/(nodes|public-conversations|conversations|run|runs|submit)/.test(text)) return false;
    for (const match of text.matchAll(pattern)) {
      const wants = URL_PARTS[match[2]];
      const id = match[3];
      const sink: Sink = { wants, writes: false, via: "address" };
      if (id === HOLE && node.type === "TemplateLiteral") {
        const before = text.slice(0, (match.index ?? 0) + match[0].length - 1);
        const holes = before.split(HOLE).length - 1;
        // Count only the parts that stayed unknown, to find which expression this one is.
        const unknown = node.expressions.filter((part) => evaluate(mod, part as Node, frame.scope)?.t !== "str");
        const part = unknown[holes] as Node | undefined;
        if (part) grew = sinkValue(mod, unwrapEncode(part), frame, sink, report, node) || grew;
      } else if (report && !id.includes(HOLE)) noteRef({ wants, id: safeDecode(id), file: mod.path, line: line(node), via: "address", writes: false });
      else if (report) use.dynamic.push({ wants, file: mod.path, line: line(node), via: "address" });
    }
    return grew;
  };

  const writeKeys = (mod: Module, node: Node, project: string | undefined) => {
    const object = bare(node);
    if (object.type !== "ObjectExpression") return;
    for (const prop of object.properties) {
      if (prop.type !== "ObjectProperty" || prop.computed) continue;
      const key = propName(prop.key as Node);
      if (key && key !== "parentId") use.fields.push({ keys: [key], file: mod.path, line: line(prop), writes: true, project });
    }
  };

  const inFallback = new Set<Node>();
  const fieldKey = (mod: Module, raw: Node, scope: Scope): string | undefined => {
    const node = bare(raw);
    if (node.type !== "MemberExpression" && node.type !== "OptionalMemberExpression") return undefined;
    const object = bare(node.object);
    const holder =
      object.type === "Identifier" ? object.name : object.type === "MemberExpression" || object.type === "OptionalMemberExpression" ? propName(object.property) : undefined;
    const value = node.computed ? evaluate(mod, node.property, scope) : undefined;
    const key = node.computed ? (value?.t === "str" && !value.v.includes(HOLE) ? value.v : undefined) : propName(node.property);
    if (key == null) return undefined;
    if (holder === "fieldValues") return key;
    return key.startsWith("/attributes/@") ? key : undefined;
  };
  const fieldReads = (mod: Module, node: Node, scope: Scope) => {
    if (node.type === "LogicalExpression" && !inFallback.has(node)) {
      const keys: string[] = [];
      const collect = (part: Node) => {
        const at = bare(part);
        inFallback.add(at);
        if (at.type === "LogicalExpression") [at.left, at.right].forEach(collect);
        else {
          const key = fieldKey(mod, at, scope);
          if (key) keys.push(key);
        }
      };
      collect(node);
      if (keys.length) use.fields.push({ keys, file: mod.path, line: line(node), writes: false });
      return;
    }
    if (inFallback.has(node)) return;
    const key = fieldKey(mod, node, scope);
    if (key) use.fields.push({ keys: [key], file: mod.path, line: line(node), writes: false });
  };

  const own = [...modules.values()].filter((mod) => !PLATFORM.test(mod.path));
  const top: Frame = { params: new Map(), scope: new Map() };
  for (let round = 0; round < 6; round++) {
    let grew = false;
    for (const mod of own) grew = visit(mod, mod.body, top, false) || grew;
    if (!grew) break;
  }
  for (const mod of own) visit(mod, mod.body, top, true);

  // The entry file is Taskade's in an export and the author's in a kit made by hand. Check its imports too.
  const entry = modules.get("src/main.tsx");
  for (const mod of entry && !own.includes(entry) ? [...own, entry] : own) {
    const found = new Set<string>();
    use.imports.set(mod.path, found);
    const check = (spec: string, node: Node) => {
      const target = locate(mod.path, spec);
      if (target) found.add(target);
      else if (/^(\.|@\/)/.test(spec)) use.missingImports.push({ from: spec, file: mod.path, line: line(node) });
    };
    for (const node of (mod.body as { body: Node[] }).body)
      if ((node.type === "ImportDeclaration" || node.type === "ExportNamedDeclaration" || node.type === "ExportAllDeclaration") && node.source)
        if (!("importKind" in node && node.importKind === "type")) check(node.source.value, node);
  }
  return use;
}

function filtersParents(node: Node): boolean {
  let hit = false;
  const look = (at: Node) => {
    if (at.type === "BinaryExpression" && (at.operator === "!==" || at.operator === "!=")) {
      const sides = [at.left as Expression, at.right].map((side) => bare(side));
      const parent = sides.some((side) => (side.type === "MemberExpression" || side.type === "OptionalMemberExpression") && propName(side.property) === "parentId");
      const none = sides.some((side) => side.type === "NullLiteral" || (side.type === "Identifier" && side.name === "undefined"));
      if (parent && none) hit = true;
    }
    children(at).forEach(look);
  };
  look(node);
  return hit;
}

function unwrapEncode(node: Node): Node {
  const at = bare(node);
  if (at.type === "CallExpression" && /^(encodeURIComponent|encodeURI|String)$/.test(calleeName(at.callee as Node) ?? "") && isNode(at.arguments[0]))
    return at.arguments[0];
  return at;
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
