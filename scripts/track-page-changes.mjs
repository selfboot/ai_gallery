import { execFileSync } from "node:child_process";
import { dirname } from "node:path/posix";
import { parse } from "acorn";

export const ORIGIN = "https://gallery.selfboot.cn";
const APP = "src/app/";
const localized = APP + "[lang]/";
const configs = {
  "tools/chartrace/dynamic/[chartId]": ["tools/chartrace/dynamicChartConfigs.js", "dynamicChartConfigs"],
  "tools/gendocx/temp/[id]": ["tools/gendocx/templates.js", "documentTemplates"],
};

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
}

// Read only literal entries. Never execute configuration code from historical commits.
function arrayEntries(source, name) {
  const body = parse(source, { ecmaVersion: "latest", sourceType: "module" }).body;
  let entries;
  for (const statement of body) {
    const node = statement.declaration ?? statement;
    if (node.type === "VariableDeclaration" && node.kind === "const" && node.declarations.length === 1) {
      const [item] = node.declarations;
      if (item.id.name === name && item.init?.type === "ArrayExpression") {
        entries = item.init.elements;
        continue;
      }
    }
    if (name === "SUPPORTED_LANGUAGES" && node.type === "FunctionDeclaration") continue;
    const expression = node.expression;
    if (expression?.type === "AssignmentExpression" && expression.operator === "=" &&
        expression.left.object?.name === "module" && expression.left.property?.name === "exports" &&
        expression.right.type === "ObjectExpression" && expression.right.properties.length === 1 &&
        expression.right.properties[0].shorthand && expression.right.properties[0].key.name === name) continue;
    throw new Error("Cannot statically enumerate " + name);
  }
  if (!entries) throw new Error("Missing route configuration: " + name);
  return entries;
}

function configEntries(source, name) {
  return arrayEntries(source, name).map(entry => {
    if (entry?.type !== "ObjectExpression" || entry.properties.some(p => p.computed || p.type === "SpreadElement")) {
      throw new Error("Unsupported entry in " + name);
    }
    const ids = entry.properties.filter(p => (p.key.name ?? p.key.value) === "id");
    if (ids.length !== 1 || ids[0].value.type !== "Literal") throw new Error("Expected a literal id in " + name);
    return [segment(ids[0].value.value), source.slice(entry.start, entry.end)];
  });
}

function segment(value) {
  if (typeof value !== "string" || !value || /[/\\?#\x00-\x1f]/.test(value) || /^\.{1,2}$/.test(value)) {
    throw new Error("Invalid route segment: " + value);
  }
  return encodeURIComponent(value);
}

function inventory(cwd, sha) {
  const files = git(cwd, "ls-tree", "-rz", "--name-only", sha, "src/app", "src/posts").split("\0").filter(Boolean);
  const read = file => git(cwd, "show", sha + ":" + file);
  const langs = arrayEntries(read(APP + "i18n/locales.js"), "SUPPORTED_LANGUAGES").map(node => segment(node?.value));
  if (!langs.length) throw new Error("Empty locale list");
  const routes = new Set();
  const dynamic = new Map();
  const posts = files.map(f => f.match(/^src\/posts\/([^/]+)\/([^/]+)\.md$/)).filter(Boolean);
  for (const file of files.filter(f => /\/page\.[jt]sx?$/.test(f))) {
    const directory = dirname(file);
    const relative = directory === "src/app" ? "" : directory.slice(APP.length);
    const paths = relative === "[lang]" || relative.startsWith("[lang]/")
      ? langs.map(lang => relative.replace("[lang]", lang))
      : [relative];
    for (const path of paths) {
      if (!path) {
        routes.add("/");
        continue;
      }
      const [lang, ...parts] = path.split("/");
      const route = parts.join("/");
      if (route === "blog/[slug]") {
        for (const [, slug, locale] of posts) {
          if (locale === lang) routes.add("/" + lang + "/blog/" + segment(slug));
        }
      } else if (Object.hasOwn(configs, route)) {
        const [file, name] = configs[route];
        const configFile = localized + file;
        if (!dynamic.has(configFile)) dynamic.set(configFile, new Map());
        for (const [id, content] of configEntries(read(configFile), name)) {
          const url = "/" + dirname(path) + "/" + id;
          if (dynamic.get(configFile).has(url)) throw new Error("Duplicate dynamic URL: " + url);
          routes.add(url);
          dynamic.get(configFile).set(url, content);
        }
      } else {
        if (/[\[\]()@]/.test(path)) throw new Error("Unsupported page route: " + file);
        routes.add("/" + path.split("/").map(segment).join("/"));
      }
    }
  }
  return { routes, dynamic };
}

function affected(before, after, files) {
  const routes = new Set([...before.routes, ...after.routes]);
  const selected = new Set();
  for (const file of files) {
    if (/(^|\/)(__tests__|\.github)\//.test(file) || /^(README[^/]*\.md|AGENTS\.md)$/.test(file)) continue;
    if (/^scripts\/(indexnow[-/]|track-page-changes\.mjs$|submit-to-bing\.mjs$)/.test(file)) continue;
    if (before.dynamic.has(file) || after.dynamic.has(file)) {
      const oldEntries = before.dynamic.get(file) ?? new Map();
      const newEntries = after.dynamic.get(file) ?? new Map();
      for (const url of new Set([...oldEntries.keys(), ...newEntries.keys()])) {
        if (oldEntries.get(url) !== newEntries.get(url)) selected.add(url);
        // A list may change even when the only change was entry ordering.
        for (let parent = dirname(url); parent !== "/"; parent = dirname(parent)) {
          if (routes.has(parent)) selected.add(parent);
        }
      }
      continue;
    }
    const post = file.match(/^src\/posts\/([^/]+)\/([^/]+)\.md$/);
    if (post) {
      const list = "/" + segment(post[2]) + "/blog";
      for (const path of [list, list + "/" + segment(post[1])]) if (routes.has(path)) selected.add(path);
      continue;
    }
    const feature = file.match(/^src\/app\/(\[lang\]|[a-z]{2}(?:-[A-Z]{2})?)\/(algorithms|games|tools)\/([^/]+)\//);
    if (!feature) return routes; // Shared code, assets or build inputs can affect any page.
    const [, locale, category, slug] = feature;
    const prefix = "/" + category + "/" + segment(slug);
    let matched = false;
    for (const path of routes) {
      const [, lang, ...parts] = path.split("/");
      if (locale !== "[lang]" && locale !== lang) continue;
      const suffix = "/" + parts.join("/");
      if (suffix === prefix || suffix.startsWith(prefix + "/")) {
        selected.add(path);
        if (routes.has("/" + lang + "/" + category)) selected.add("/" + lang + "/" + category);
        matched = true;
      }
    }
    if (!matched) return routes; // A shared feature directory without its own route.
  }
  return selected;
}

export function collectUrls({ cwd = process.cwd(), base, head = "HEAD", bootstrap } = {}) {
  const resolve = revision => git(cwd, "rev-parse", "--verify", "--end-of-options", revision + "^{commit}").trim();
  const target = resolve(head);
  const start = base ? resolve(base) : bootstrap && resolve(bootstrap);
  const urls = new Set();
  const include = paths => { for (const path of paths) urls.add(ORIGIN + path); };
  if (!start) include(inventory(cwd, target).routes);
  else {
    let previous = start;
    if (!base) include(inventory(cwd, start).routes); // Resume an interrupted first full submission.
    const commits = git(cwd, "rev-list", "--reverse", "--first-parent", start + ".." + target).trim();
    let before;
    for (const sha of commits.split("\n").filter(Boolean)) {
      if (git(cwd, "rev-parse", sha + "^1").trim() !== previous) {
        throw new Error("IndexNow checkpoint is outside the main first-parent history");
      }
      before ??= inventory(cwd, previous);
      const after = inventory(cwd, sha);
      const paths = git(cwd, "diff", "--name-only", "-z", "--no-renames", previous, sha).split("\0").filter(Boolean);
      include(affected(before, after, paths));
      before = after;
      previous = sha;
    }
    if (previous !== target) throw new Error("IndexNow target precedes its checkpoint");
  }
  return { base: base ? start : null, head: target, urls: [...urls].sort() };
}
