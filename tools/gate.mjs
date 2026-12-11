#!/usr/bin/env node
/*
 * The LLM Field Guide - merge gate.
 *
 *   node tools/gate.mjs              run the gate  ->  "RESULT PASS" only when green
 *   node tools/gate.mjs --self-test  prove the gate fails each case for the right reason
 *
 * The gate runs the unit tests, checks index.html (the scene shell: its
 * 13 hash routes, lazy-loader conventions and any present scene modules)
 * and guide.html (ids, anchors, local assets, demo wiring), and scans the
 * tree for secrets/machine paths.
 * It never prints a matched secret value - only path:line category.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/* ------------------------------------------------------------------ *
 * Filesystem view (injectable so the self-test can use fixtures)
 * ------------------------------------------------------------------ */

function fsContext(root) {
  return {
    exists: (p) => existsSync(join(root, p)),
    read: (p) => readFileSync(join(root, p), "utf8"),
    list: (p) => {
      try {
        return readdirSync(join(root, p)).filter((name) =>
          statSync(join(root, p, name)).isFile()
        );
      } catch {
        return [];
      }
    }
  };
}

/* The 13 scene routes, in order. js/site.js must define exactly these. */
export const ROUTE_IDS = [
  "big-picture",
  "tokens",
  "embeddings",
  "attention",
  "transformer",
  "training",
  "posttraining",
  "inference",
  "context",
  "using",
  "limits",
  "efficiency",
  "safety"
];
const ROUTE_ID_SET = new Set(ROUTE_IDS);

/* ------------------------------------------------------------------ *
 * guide.html checks (the preserved long read, with its 7 demos)
 * ------------------------------------------------------------------ */

export function checkHtml(html, ctx, opts = {}) {
  const minChapters = opts.minChapters || 0;
  const label = opts.label || "index.html";
  const errors = [];
  const ids = new Set();
  const seen = new Map();

  const idRe = /\bid="([^"]+)"/g;
  let m;
  while ((m = idRe.exec(html))) {
    const id = m[1];
    if (seen.has(id)) errors.push(`duplicate id "${id}"`);
    seen.set(id, true);
    ids.add(id);
  }

  const refRe = /(?:href|src)="([^"]+)"/g;
  const localRefs = [];
  while ((m = refRe.exec(html))) {
    const ref = m[1];
    if (/^(https?:|mailto:|data:|#)/.test(ref)) {
      if (ref.startsWith("#") && ref.length > 1 && !ids.has(ref.slice(1))) {
        errors.push(`missing anchor "${ref}"`);
      }
      continue;
    }
    localRefs.push(ref);
  }
  for (const ref of localRefs) {
    const path = ref.split(/[?#]/)[0];
    if (!ctx.exists(path)) errors.push(`missing file "${path}" (referenced by ${label})`);
  }

  const demoRe = /data-demo="([^"]+)"/g;
  const demos = new Set();
  while ((m = demoRe.exec(html))) demos.add(m[1]);
  for (const name of demos) {
    const js = `js/demos/${name}.js`;
    const css = `css/demos/${name}.css`;
    if (!ctx.exists(js)) errors.push(`demo "${name}": ${js} does not exist`);
    if (!ctx.exists(css)) errors.push(`demo "${name}": ${css} does not exist`);
    if (!html.includes(`src="${js}"`)) errors.push(`demo "${name}": script not included (${js})`);
    if (!html.includes(`href="${css}"`)) errors.push(`demo "${name}": css not linked (${css})`);
    if (ctx.exists(js)) {
      const src = ctx.read(js);
      const registers =
        src.includes(`demos.${name}`) || src.includes(`demos["${name}"]`) || src.includes(`demos['${name}']`);
      if (!registers) errors.push(`demo "${name}": ${js} does not register LLMGuide.demos.${name}`);
    }
  }
  if (demos.size === 0) errors.push("no data-demo containers found");

  if (!/^<!doctype html>/i.test(html.trim())) errors.push("missing <!doctype html>");
  if (!/<html[^>]+lang="/.test(html)) errors.push("missing <html lang>");
  if (!/name="viewport"/.test(html)) errors.push("missing viewport meta");
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push("missing <title>");
  if (!/<link[^>]*\brel="icon"/.test(html)) errors.push("missing favicon link");
  if (!html.includes('href="css/styles.css"')) errors.push("missing css/styles.css link");
  if (!html.includes('src="js/lib.js"')) errors.push("missing js/lib.js script");
  if (!html.includes('src="js/app.js"')) errors.push("missing js/app.js script");
  const chapters = (html.match(/<section class="chapter"/g) || []).length;
  if (chapters < minChapters) errors.push(`expected at least ${minChapters} chapters, found ${chapters}`);
  if (/<!--\s*(PART\d|SCRIPTS)\s*-->/.test(html)) errors.push("unresolved build marker comment");

  return errors;
}

/* ------------------------------------------------------------------ *
 * index.html shell checks (routes, mounts, lazy-loader conventions)
 * ------------------------------------------------------------------ */

export function checkShellHtml(html, ctx) {
  const errors = [];
  const ids = new Set();
  const seen = new Map();

  const idRe = /\bid="([^"]+)"/g;
  let m;
  while ((m = idRe.exec(html))) {
    const id = m[1];
    if (seen.has(id)) errors.push(`duplicate id "${id}"`);
    seen.set(id, true);
    ids.add(id);
  }

  const refRe = /(?:href|src)="([^"]+)"/g;
  const localRefs = [];
  while ((m = refRe.exec(html))) {
    const ref = m[1];
    if (/^(https?:|mailto:|data:|#)/.test(ref)) {
      if (ref.startsWith("#") && ref.length > 1) {
        const anchor = ref.slice(1);
        /* Route hashes are router state, not element ids; the skip-link
           target (#scene) is a real id and is checked like any anchor. */
        if (!ids.has(anchor) && !ROUTE_ID_SET.has(anchor)) {
          errors.push(`missing anchor "${ref}"`);
        }
      }
      continue;
    }
    localRefs.push(ref);
  }
  for (const ref of localRefs) {
    const path = ref.split(/[?#]/)[0];
    if (!ctx.exists(path)) errors.push(`missing file "${path}" (referenced by index.html)`);
  }

  if (!/^<!doctype html>/i.test(html.trim())) errors.push("missing <!doctype html>");
  if (!/<html[^>]+lang="/.test(html)) errors.push("missing <html lang>");
  if (!/name="viewport"/.test(html)) errors.push("missing viewport meta");
  if (!/<title>[^<]+<\/title>/.test(html)) errors.push("missing <title>");
  if (!/<link[^>]*\brel="icon"/.test(html)) errors.push("missing favicon link");
  if (!html.includes('href="css/site.css"')) errors.push("missing css/site.css link");
  if (!html.includes('src="js/lib.js"')) errors.push("missing js/lib.js script");
  if (!html.includes('src="js/site.js"')) errors.push("missing js/site.js script");
  if (!/<link[^>]*stylesheet/.test(html)) errors.push("missing stylesheet link");

  /* Shell mounts the router and dialogs hang off of. */
  const required = [
    ["data-scene-list", "shell: missing [data-scene-list] sidebar mount"],
    ["data-index-list", "shell: missing [data-index-list] index mount"],
    ["data-open-index", "shell: missing [data-open-index] mobile index button"],
    ["data-scene-root", "shell: missing [data-scene-root] scene container"],
    ["data-pager-prev", "shell: missing [data-pager-prev] pager link"],
    ["data-pager-next", "shell: missing [data-pager-next] pager link"],
    ["data-pager-current", "shell: missing [data-pager-current] pager counter"],
    ['id="scene"', "shell: missing scene container (id=\"scene\")"],
    ['id="index-dialog"', "shell: missing scene index dialog (id=\"index-dialog\")"],
    ['href="guide.html"', "shell: missing link to guide.html (Current guide)"]
  ];
  for (const [needle, message] of required) {
    if (!html.includes(needle)) errors.push(message);
  }
  /* The shell renders no page-level heading: each scene module owns
     exactly one <h1>. (The <noscript> fallback card is exempt: without
     JS there is no scene to provide one.) */
  const shellMarkup = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<noscript>[\s\S]*?<\/noscript>/g, "");
  if (/<h1[\s>]/.test(shellMarkup)) {
    errors.push("shell: must not render a page-level <h1> (each scene owns its h1)");
  }
  const themeToggles = (html.match(/data-theme-toggle/g) || []).length;
  if (themeToggles < 2) {
    errors.push("shell: expected at least two [data-theme-toggle] buttons (sidebar and mobile bar)");
  }
  if (/<!--\s*(PART\d|SCRIPTS)\s*-->/.test(html)) errors.push("unresolved build marker comment");

  return errors;
}

export function extractRouteIds(siteJs) {
  const ids = [];
  const re = /\bid:\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(siteJs))) ids.push(m[1]);
  return ids;
}

export function checkRoutes(siteJs) {
  const errors = [];
  const ids = extractRouteIds(siteJs);

  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) errors.push(`duplicate route "${id}"`);
    seen.add(id);
  }
  for (const id of ROUTE_IDS) {
    if (!seen.has(id)) errors.push(`missing route "${id}"`);
  }
  for (const id of seen) {
    if (!ROUTE_ID_SET.has(id)) errors.push(`unknown route "${id}"`);
  }
  if (
    !errors.length &&
    (ids.length !== ROUTE_IDS.length || ids.some((id, i) => id !== ROUTE_IDS[i]))
  ) {
    errors.push("route order mismatch: expected " + ROUTE_IDS.join(", "));
  }

  /* Lazy-loader conventions the shell must implement by name. */
  if (!siteJs.includes("css/scenes/")) errors.push("shell: lazy loader missing css/scenes/ convention");
  if (!siteJs.includes("js/scenes/")) errors.push("shell: lazy loader missing js/scenes/ convention");
  if (!siteJs.includes("LLMGuide.scenes")) errors.push("shell: lazy loader missing LLMGuide.scenes lookup");
  if (!siteJs.includes("guide.html#")) errors.push("shell: fallback card missing guide.html# link");
  if (!siteJs.includes("llm-guide-theme")) errors.push("shell: theme persistence missing llm-guide-theme key");

  return errors;
}

/* ------------------------------------------------------------------ *
 * Availability manifest (AVAILABLE_SCENES in js/site.js)
 *
 * The manifest is the loader's allow-list: only listed routes request
 * their scene files; unlisted routes render the fallback immediately
 * with no requests. The manifest and the files on disk must not drift:
 * every available route needs both files (registration, <h1> and CSS
 * scoping are checked by checkScenes), and every scene file on disk
 * must be listed. A scene slice landing new files adds its route id
 * to AVAILABLE_SCENES in the same PR.
 * ------------------------------------------------------------------ */

export function extractAvailableScenes(siteJs) {
  const block = /AVAILABLE_SCENES\s*=\s*\[([\s\S]*?)\]/.exec(siteJs);
  if (!block) return null;
  const ids = [];
  const re = /["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(block[1]))) ids.push(m[1]);
  return ids;
}

export function checkAvailability(siteJs, ctx) {
  const errors = [];
  const ids = extractAvailableScenes(siteJs);
  if (ids === null) {
    errors.push("shell: missing AVAILABLE_SCENES availability manifest in js/site.js");
    return { errors, available: new Set() };
  }

  const available = new Set();
  for (const id of ids) {
    if (available.has(id)) errors.push(`duplicate available scene "${id}"`);
    available.add(id);
  }
  for (const id of available) {
    if (!ROUTE_ID_SET.has(id)) {
      errors.push(`unknown route "${id}" in availability manifest`);
      continue;
    }
    const js = `js/scenes/${id}.js`;
    const css = `css/scenes/${id}.css`;
    if (!ctx.exists(js)) errors.push(`available scene "${id}": ${js} does not exist`);
    if (!ctx.exists(css)) errors.push(`available scene "${id}": ${css} does not exist`);
  }

  return { errors, available };
}

/* Strip comments so the scene checks below cannot be satisfied by a
   comment alone (a header mentioning an <h1> or a scoping selector is
   not a heading or a rule). String and template literals are copied
   verbatim. JS regex literals are recognised heuristically — a "/"
   where a value could start — so a quote or "//" inside a regex (or
   inside a string such as a URL) does not derail the scan. CSS uses
   the same scanner with line comments, regexes and templates off. */
export function stripComments(text, opts = {}) {
  const lineComments = opts.lineComments !== false;
  const regexLiterals = opts.regexLiterals !== false;
  const templateStrings = opts.templateStrings !== false;
  let out = "";
  let lastSignificant = "";
  let lastWord = "";
  function note(ch) {
    if (/\s/.test(ch)) return;
    lastSignificant = ch;
    lastWord = /[A-Za-z_$]/.test(ch) ? lastWord + ch : "";
  }
  function regexAllowed() {
    if (!lastSignificant) return true;
    if (
      ["return", "typeof", "case", "in", "of", "new", "delete", "void", "do", "else", "yield", "await"].includes(lastWord)
    ) {
      return true;
    }
    return (
      !/[A-Za-z0-9_$)\]}]/.test(lastSignificant) &&
      lastSignificant !== '"' &&
      lastSignificant !== "'" &&
      lastSignificant !== "`"
    );
  }
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
      out += " ";
      continue;
    }
    if (lineComments && ch === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    if (ch === '"' || ch === "'" || (templateStrings && ch === "`")) {
      const quote = ch;
      out += ch;
      i++;
      while (i < text.length) {
        const c = text[i];
        out += c;
        i++;
        if (c === "\\") {
          if (i < text.length) {
            out += text[i];
            i++;
          }
          continue;
        }
        if (c === quote) break;
        if (quote !== "`" && c === "\n") break;
      }
      lastSignificant = quote;
      lastWord = "";
      continue;
    }
    if (regexLiterals && ch === "/" && regexAllowed()) {
      out += ch;
      i++;
      let inClass = false;
      while (i < text.length) {
        const c = text[i];
        out += c;
        i++;
        if (c === "\\") {
          if (i < text.length) {
            out += text[i];
            i++;
          }
          continue;
        }
        if (c === "[") inClass = true;
        else if (c === "]") inClass = false;
        else if (c === "/" && !inClass) break;
        else if (c === "\n") break;
      }
      while (i < text.length && /[a-z]/i.test(text[i])) {
        out += text[i];
        i++;
      }
      lastSignificant = '"';
      lastWord = "";
      continue;
    }
    out += ch;
    note(ch);
    i++;
  }
  return out;
}

/* Any scene module present on disk must be complete: a known route id,
   listed in the availability manifest when one is supplied, its CSS
   partner (scoped), and a registration of LLMGuide.scenes.<id>. */
export function checkScenes(ctx, available = null) {
  const errors = [];
  if (typeof ctx.list !== "function") return errors;

  let files;
  try {
    files = ctx.list("js/scenes");
  } catch {
    return errors;
  }

  for (const file of [...files].sort()) {
    if (!file.endsWith(".js")) continue;
    const id = file.slice(0, -".js".length);
    const js = `js/scenes/${id}.js`;
    const css = `css/scenes/${id}.css`;

    if (!ROUTE_ID_SET.has(id)) {
      errors.push(`unknown scene "${id}" (${js} is not one of the 13 routes)`);
      continue;
    }
    if (available !== null && !available.has(id)) {
      errors.push(
        `scene "${id}": ${js} present on disk but route is not listed in AVAILABLE_SCENES availability manifest`
      );
    }
    if (!ctx.exists(css)) errors.push(`scene "${id}": ${css} does not exist`);
    if (ctx.exists(css)) {
      const cssText = stripComments(ctx.read(css), {
        lineComments: false,
        regexLiterals: false,
        templateStrings: false
      });
      if (!cssText.includes(`[data-scene="${id}"]`) && !cssText.includes(`[data-scene='${id}']`)) {
        errors.push(`scene "${id}": ${css} is not scoped under [data-scene="${id}"]`);
      }
    }
    if (ctx.exists(js)) {
      const src = stripComments(ctx.read(js));
      const registers =
        src.includes(`scenes.${id}`) || src.includes(`scenes["${id}"]`) || src.includes(`scenes['${id}']`);
      if (!registers) errors.push(`scene "${id}": ${js} does not register LLMGuide.scenes.${id}`);
      /* An <h1> counts only as markup in a string or a real
         createElement("h1") call — the bare word h1 (even quoted)
         anywhere else, comments included, proves nothing. */
      const buildsH1 =
        /<h1[\s>]/.test(src) || /createElement\(\s*["']h1["']\s*\)/.test(src);
      if (!buildsH1) {
        errors.push(`scene "${id}": ${js} does not build an <h1> (each scene owns exactly one h1)`);
      }
    }
  }

  return errors;
}

/* The whole site structure: shell + guide + router + scenes. */
export function checkSite(ctx, opts = {}) {
  const errors = [];

  if (!ctx.exists("index.html")) {
    errors.push("index.html: missing");
  } else {
    errors.push(...checkShellHtml(ctx.read("index.html"), ctx));
  }

  if (!ctx.exists("guide.html")) {
    errors.push("guide.html: missing");
  } else {
    errors.push(
      ...checkHtml(ctx.read("guide.html"), ctx, {
        minChapters: opts.minChapters ?? 13,
        label: "guide.html"
      })
    );
  }

  let available = null;
  if (!ctx.exists("js/site.js")) {
    errors.push("js/site.js: missing");
  } else {
    const siteJs = ctx.read("js/site.js");
    errors.push(...checkRoutes(siteJs));
    const availability = checkAvailability(siteJs, ctx);
    errors.push(...availability.errors);
    available = availability.available;
  }

  errors.push(...checkScenes(ctx, available));
  return errors;
}

/* ------------------------------------------------------------------ *
 * Privacy scan - reports path:line category, never the value
 * ------------------------------------------------------------------ */

function privacyPatterns(privateTerms) {
  // Patterns are assembled from pieces so this file never contains a
  // literal secret-shaped string itself.
  const patterns = [
    { category: "machine-path", re: new RegExp("C:" + "\\\\" + "Users" + "\\\\", "i") },
    { category: "session-id", re: new RegExp("\\b" + "se" + "s_[A-Za-z0-9]{6,}") },
    { category: "github-token", re: new RegExp("\\b" + "gh" + "[pousr]_[A-Za-z0-9]{20,}") },
    { category: "api-key", re: new RegExp("\\b" + "s" + "k-[A-Za-z0-9_-]{20,}") },
    { category: "aws-key", re: new RegExp("\\b" + "AK" + "IA[0-9A-Z]{16}\\b") }
  ];
  for (const term of privateTerms) {
    if (!term) continue;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    patterns.push({ category: "private-term", re: new RegExp(escaped, "i") });
  }
  return patterns;
}

export function scanText(text, path, patterns) {
  const hits = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    for (const { category, re } of patterns) {
      re.lastIndex = 0;
      if (re.test(lines[i])) hits.push(`${path}:${i + 1} ${category}`);
    }
  }
  return hits;
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === ".git" || entry === "node_modules") continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function readPrivateTerms(root) {
  const file = join(root, "tools", "private-terms.txt");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}

function privacyScan(root) {
  const patterns = privacyPatterns(readPrivateTerms(root));
  const hits = [];
  for (const file of walk(root)) {
    const rel = relative(root, file).replace(/\\/g, "/");
    const buf = readFileSync(file);
    if (buf.includes(0)) continue; // binary
    if (buf.length > 2 * 1024 * 1024) continue;
    hits.push(...scanText(buf.toString("utf8"), rel, patterns));
  }
  return hits;
}

/* ------------------------------------------------------------------ *
 * Self-test: every failure case must fail for the named reason
 * ------------------------------------------------------------------ */

function selfTest() {
  const demoJs = 'window.LLMGuide.demos.foo = function (root) {};';
  const ctx = {
    exists: (p) => ["css/styles.css", "css/demos/foo.css", "js/lib.js", "js/app.js", "js/demos/foo.js"].includes(p),
    read: (p) => (p === "js/demos/foo.js" ? demoJs : "")
  };

  const clean = `<!doctype html>
<html lang="en"><head>
<meta name="viewport" content="width=device-width">
<title>Fixture</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg%3E">
<link rel="stylesheet" href="css/styles.css">
<link rel="stylesheet" href="css/demos/foo.css">
</head><body>
<section class="chapter" id="a"><h2 id="a-title">A</h2><a href="#a">self</a>
<div data-demo="foo"></div></section>
<script src="js/lib.js"></script>
<script src="js/demos/foo.js"></script>
<script src="js/app.js"></script>
</body></html>`;

  const cases = [
    { name: "clean fixture passes", html: clean, want: null },
    {
      name: "duplicate id",
      html: clean.replace('<section class="chapter" id="a">', '<section class="chapter" id="a"><span id="a"></span>'),
      want: "duplicate id"
    },
    {
      name: "broken anchor",
      html: clean.replace('<a href="#a">self</a>', '<a href="#nowhere">self</a>'),
      want: "missing anchor"
    },
    {
      name: "missing local asset",
      html: clean.replace('href="css/styles.css"', 'href="css/nope.css"'),
      want: "missing file"
    },
    {
      name: "demo script not included",
      html: clean.replace('<script src="js/demos/foo.js"></script>', ""),
      want: "script not included"
    },
    {
      name: "demo css not linked",
      html: clean.replace('<link rel="stylesheet" href="css/demos/foo.css">', ""),
      want: "css not linked"
    },
    {
      name: "missing favicon link",
      html: clean.replace('<link rel="icon" href="data:image/svg+xml,%3Csvg%3E">', ""),
      want: "missing favicon"
    },
    {
      name: "demo does not register",
      html: clean,
      ctx: { ...ctx, read: () => "/* registers nothing */" },
      want: "does not register"
    }
  ];

  let ok = true;
  for (const c of cases) {
    const errors = checkHtml(c.html, c.ctx || ctx);
    const hit = c.want === null ? errors.length === 0 : errors.some((e) => e.includes(c.want));
    console.log(`self-test: ${c.name} -> ${hit ? "PASS" : "FAIL"}`);
    if (!hit) {
      ok = false;
      if (errors.length) console.log("  errors: " + errors.join(" | "));
    }
  }

  const patterns = privacyPatterns(["AcmeInternal"]);
  const dirty = "contact me at C:" + "\\" + "Users\\someone\\secret and key " + "gh" + "p_" + "abcdefghijklmnopqrstuvwxyz";
  const cleanText = "nothing private here";
  const dirtyHits = scanText(dirty, "fixture.txt", patterns);
  const cleanHits = scanText(cleanText, "fixture.txt", patterns);
  const privacyOk =
    dirtyHits.some((h) => h.endsWith("machine-path")) &&
    dirtyHits.some((h) => h.endsWith("github-token")) &&
    cleanHits.length === 0;
  console.log(`self-test: privacy scan -> ${privacyOk ? "PASS" : "FAIL"}`);
  if (!privacyOk) {
    ok = false;
    console.log("  hits: " + JSON.stringify(dirtyHits));
  }

  /* Shell / router / scene cases, exercised through checkSite. */
  const siteJsClean =
    "var ROUTES = [\n" +
    ROUTE_IDS.map((id) => `  { id: "${id}", no: "00", name: "Scene" }`).join(",\n") +
    '\n];\nvar a = "css/scenes/", b = "js/scenes/";' +
    '\nvar reg = window.LLMGuide.scenes; var fb = "guide.html#" + id;' +
    '\ntry { localStorage.setItem("llm-guide-theme", "dark"); } catch (e) {}' +
    "\nvar AVAILABLE_SCENES = [];";

  const shellClean = `<!doctype html>
<html lang="en"><head>
<meta name="viewport" content="width=device-width">
<title>Fixture shell</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg%3E">
<link rel="stylesheet" href="css/site.css">
</head><body>
<a href="#scene">Skip to the scene</a>
<aside><ol data-scene-list></ol>
<button type="button" data-theme-toggle>Dark</button></aside>
<header><button type="button" data-theme-toggle>Dark</button>
<button type="button" data-open-index>Index</button></header>
<main id="scene" tabindex="-1">
<div data-scene-root></div>
<a href="guide.html">Current guide</a>
<nav><a data-pager-prev href="#big-picture"></a><span data-pager-current>01 / 13</span><a data-pager-next href="#tokens"></a></nav>
</main>
<dialog id="index-dialog" aria-labelledby="index-title"><h2 id="index-title">Scenes</h2><ol data-index-list></ol></dialog>
<script src="js/lib.js"></script>
<script src="js/site.js"></script>
</body></html>`;

  const guideClean = (() => {
    const sections = Array.from({ length: 13 }, (_, i) => {
      const n = i + 1;
      const demo = n === 1 ? '<div data-demo="foo"></div>' : "";
      return `<section class="chapter" id="c${n}"><h2 id="c${n}-title">C${n}</h2>${demo}</section>`;
    }).join("\n");
    return `<!doctype html>
<html lang="en"><head>
<meta name="viewport" content="width=device-width">
<title>Fixture guide</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg%3E">
<link rel="stylesheet" href="css/styles.css">
<link rel="stylesheet" href="css/demos/foo.css">
</head><body>
${sections}
<script src="js/lib.js"></script>
<script src="js/demos/foo.js"></script>
<script src="js/app.js"></script>
</body></html>`;
  })();

  function siteCtx(over = {}) {
    const texts = {
      "index.html": over.shell || shellClean,
      "guide.html": guideClean,
      "js/site.js": over.siteJs || siteJsClean,
      "js/lib.js": "",
      "js/app.js": "",
      "css/styles.css": "",
      "css/site.css": "",
      "css/demos/foo.css": "",
      "js/demos/foo.js": demoJs
    };
    if (over.sceneJsText !== undefined) texts["js/scenes/tokens.js"] = over.sceneJsText;
    if (over.sceneCssText !== undefined) texts["css/scenes/tokens.css"] = over.sceneCssText;

    const files = new Set(Object.keys(texts));
    if (over.guide === false) files.delete("guide.html");
    for (const p of over.extraFiles || []) files.add(p);

    return {
      exists: (p) => files.has(p),
      read: (p) => texts[p] || "",
      list: (dir) => (dir === "js/scenes" ? [...(over.sceneFiles || [])] : [])
    };
  }

  const dupRouteJs = siteJsClean.replace(
    '{ id: "tokens", no: "00", name: "Scene" }',
    '{ id: "tokens", no: "00", name: "Scene" },\n  { id: "tokens", no: "02", name: "Again" }'
  );

  const siteCases = [
    { name: "shell clean fixture passes", ctx: siteCtx(), want: null },
    { name: "missing guide", ctx: siteCtx({ guide: false }), want: "guide.html: missing" },
    { name: "duplicate route", ctx: siteCtx({ siteJs: dupRouteJs }), want: "duplicate route" },
    {
      name: "scene module missing its CSS",
      ctx: siteCtx({
        sceneFiles: ["tokens.js"],
        sceneJsText: "window.LLMGuide.scenes.tokens = function (root) {};"
      }),
      want: "css/scenes/tokens.css does not exist"
    },
    {
      name: "scene module does not register",
      ctx: siteCtx({
        sceneFiles: ["tokens.js"],
        sceneJsText: "/* registers nothing */",
        sceneCssText: '[data-scene="tokens"] .x { color: red; }'
      }),
      want: "does not register"
    },
    {
      name: "missing route",
      ctx: siteCtx({ siteJs: siteJsClean.replace('{ id: "safety", no: "00", name: "Scene" }', "") }),
      want: "missing route"
    },
    {
      name: "shell renders a page-level h1",
      ctx: siteCtx({
        shell: shellClean.replace(
          "<div data-scene-root></div>",
          "<h1>Shell heading</h1><div data-scene-root></div>"
        )
      }),
      want: "page-level <h1>"
    },
    {
      name: "scene module builds no h1",
      ctx: siteCtx({
        sceneFiles: ["tokens.js"],
        sceneJsText: "window.LLMGuide.scenes.tokens = function (root) {};",
        sceneCssText: '[data-scene="tokens"] .x { color: red; }'
      }),
      want: "does not build an <h1>"
    },
    {
      name: "unknown scene file",
      ctx: siteCtx({
        sceneFiles: ["nope.js"],
        extraFiles: ["css/scenes/nope.css"]
      }),
      want: "unknown scene"
    },
    {
      name: "available scene with both files passes",
      ctx: siteCtx({
        siteJs: siteJsClean.replace("AVAILABLE_SCENES = []", 'AVAILABLE_SCENES = ["tokens"]'),
        sceneFiles: ["tokens.js"],
        sceneJsText:
          'window.LLMGuide.scenes.tokens = function (root) { var h = document.createElement("h1"); root.appendChild(h); };',
        sceneCssText: '[data-scene="tokens"] .x { color: red; }'
      }),
      want: null
    },
    {
      name: "available route missing its files",
      ctx: siteCtx({
        siteJs: siteJsClean.replace("AVAILABLE_SCENES = []", 'AVAILABLE_SCENES = ["tokens"]')
      }),
      want: 'available scene "tokens": js/scenes/tokens.js does not exist'
    },
    {
      name: "scene file present but not in manifest",
      ctx: siteCtx({
        sceneFiles: ["tokens.js"],
        sceneJsText:
          'window.LLMGuide.scenes.tokens = function (root) { var h = document.createElement("h1"); root.appendChild(h); };',
        sceneCssText: '[data-scene="tokens"] .x { color: red; }'
      }),
      want: "not listed in AVAILABLE_SCENES"
    },
    {
      name: "duplicate available scene in manifest",
      ctx: siteCtx({
        siteJs: siteJsClean.replace("AVAILABLE_SCENES = []", 'AVAILABLE_SCENES = ["tokens", "tokens"]'),
        sceneFiles: ["tokens.js"],
        sceneJsText:
          'window.LLMGuide.scenes.tokens = function (root) { var h = document.createElement("h1"); root.appendChild(h); };',
        sceneCssText: '[data-scene="tokens"] .x { color: red; }'
      }),
      want: 'duplicate available scene "tokens"'
    },
    {
      name: "unknown scene in availability manifest",
      ctx: siteCtx({
        siteJs: siteJsClean.replace("AVAILABLE_SCENES = []", 'AVAILABLE_SCENES = ["nope"]')
      }),
      want: 'unknown route "nope" in availability manifest'
    },
    {
      name: "available route missing only its CSS",
      ctx: siteCtx({
        siteJs: siteJsClean.replace("AVAILABLE_SCENES = []", 'AVAILABLE_SCENES = ["tokens"]'),
        sceneFiles: ["tokens.js"],
        sceneJsText:
          'window.LLMGuide.scenes.tokens = function (root) { var h = document.createElement("h1"); root.appendChild(h); };'
      }),
      want: 'available scene "tokens": css/scenes/tokens.css does not exist'
    },
    {
      name: "h1 mentioned only in comments does not count",
      ctx: siteCtx({
        sceneFiles: ["tokens.js"],
        sceneJsText:
          'window.LLMGuide.scenes.tokens = function (root) {};\n' +
          "/* builds an <h1> here */\n" +
          '// document.createElement("h1") in a line comment\n',
        sceneCssText: '[data-scene="tokens"] .x { color: red; }'
      }),
      want: "does not build an <h1>"
    },
    {
      name: "CSS scoping mentioned only in a comment does not count",
      ctx: siteCtx({
        sceneFiles: ["tokens.js"],
        sceneJsText:
          'window.LLMGuide.scenes.tokens = function (root) { var h = document.createElement("h1"); root.appendChild(h); };',
        sceneCssText: '/* scoped under [data-scene="tokens"] */\n.x { color: red; }'
      }),
      want: 'is not scoped under [data-scene="tokens"]'
    }
  ];

  for (const c of siteCases) {
    const errors = checkSite(c.ctx);
    const hit = c.want === null ? errors.length === 0 : errors.some((e) => e.includes(c.want));
    console.log(`self-test: ${c.name} -> ${hit ? "PASS" : "FAIL"}`);
    if (!hit) {
      ok = false;
      if (errors.length) console.log("  errors: " + errors.join(" | "));
    }
  }

  console.log(ok ? "RESULT PASS" : "RESULT FAIL");
  process.exit(ok ? 0 : 1);
}

/* ------------------------------------------------------------------ *
 * Main
 * ------------------------------------------------------------------ */

function main() {
  if (process.argv.includes("--self-test")) {
    selfTest();
    return;
  }

  const problems = [];

  const tests = spawnSync(process.execPath, ["--test", "tests/lib.test.js"], {
    cwd: ROOT,
    encoding: "utf8"
  });
  if (tests.stdout) process.stdout.write(tests.stdout);
  if (tests.stderr) process.stderr.write(tests.stderr);
  if (tests.status !== 0) problems.push("tests: unit tests failed");

  problems.push(...checkSite(fsContext(ROOT)));

  const privacy = privacyScan(ROOT);
  problems.push(...privacy);

  if (problems.length) {
    console.log("RESULT FAIL " + problems.join("; "));
    process.exit(1);
  }
  console.log("RESULT PASS");
}

main();
