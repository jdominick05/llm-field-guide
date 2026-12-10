#!/usr/bin/env node
/*
 * The LLM Field Guide - merge gate.
 *
 *   node tools/gate.mjs              run the gate  ->  "RESULT PASS" only when green
 *   node tools/gate.mjs --self-test  prove the gate fails each case for the right reason
 *
 * The gate runs the unit tests, checks index.html's structure (ids, anchors,
 * local assets, demo wiring), and scans the tree for secrets/machine paths.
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
    read: (p) => readFileSync(join(root, p), "utf8")
  };
}

/* ------------------------------------------------------------------ *
 * index.html checks
 * ------------------------------------------------------------------ */

export function checkHtml(html, ctx, opts = {}) {
  const minChapters = opts.minChapters || 0;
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
    if (!ctx.exists(path)) errors.push(`missing file "${path}" (referenced by index.html)`);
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

  // Quiz content: prove the real question bank loads and is well-formed,
  // so a silent fallback to the tiny sample set cannot pass the gate.
  const quizMatch = html.match(
    /<script type="application\/json" class="quiz-data">([\s\S]*?)<\/script>/
  );
  if (quizMatch) {
    let questions = null;
    try {
      questions = JSON.parse(quizMatch[1]);
    } catch (e) {
      errors.push("quiz: embedded quiz-data is not valid JSON");
    }
    if (questions !== null) {
      if (!Array.isArray(questions)) {
        errors.push("quiz: quiz-data must be a JSON array");
      } else {
        if (questions.length < 10) {
          errors.push(`quiz: expected at least 10 questions, found ${questions.length}`);
        }
        const seenQuestions = new Set();
        questions.forEach((item, i) => {
          const where = `quiz: question ${i + 1}`;
          if (!item || typeof item.q !== "string" || !item.q.trim()) {
            errors.push(`${where}: missing question text`);
          } else if (seenQuestions.has(item.q)) {
            errors.push(`${where}: duplicate question text`);
          } else {
            seenQuestions.add(item.q);
          }
          const options = Array.isArray(item && item.options) ? item.options : [];
          if (options.length < 2) errors.push(`${where}: needs at least 2 options`);
          if (options.some((o) => typeof o !== "string" || !o.trim())) {
            errors.push(`${where}: empty option`);
          }
          if (!Number.isInteger(item.answer) || item.answer < 0 || item.answer >= options.length) {
            errors.push(`${where}: answer ${item.answer} outside 0..${options.length - 1}`);
          }
          if (typeof item.why !== "string" || !item.why.trim()) {
            errors.push(`${where}: missing explanation`);
          }
        });
      }
    }
  } else if (html.includes('data-demo="quiz"')) {
    errors.push("quiz: demo container has no embedded quiz-data");
  }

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

  const quizScript = (json) =>
    `<script type="application/json" class="quiz-data">${json}</script>`;
  const goodQuiz = JSON.stringify(
    Array.from({ length: 10 }, (_, i) => ({
      q: `Question ${i}?`,
      options: ["a", "b"],
      answer: i % 2,
      why: "because"
    }))
  );

  const cases = [
    { name: "clean fixture passes", html: clean, want: null },
    {
      name: "valid quiz data passes",
      html: clean.replace("</body>", quizScript(goodQuiz) + "</body>"),
      want: null
    },
    {
      name: "quiz JSON unreadable",
      html: clean.replace("</body>", quizScript("{not json") + "</body>"),
      want: "not valid JSON"
    },
    {
      name: "quiz answer out of range",
      html: clean.replace(
        "</body>",
        quizScript('[{"q":"Q?","options":["a","b"],"answer":5,"why":"w"}]') + "</body>"
      ),
      want: "outside 0..1"
    },
    {
      name: "quiz too few questions",
      html: clean.replace(
        "</body>",
        quizScript('[{"q":"Q?","options":["a","b"],"answer":0,"why":"w"}]') + "</body>"
      ),
      want: "at least 10 questions"
    },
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

  const htmlPath = join(ROOT, "index.html");
  if (!existsSync(htmlPath)) {
    problems.push("index.html: missing");
  } else {
    const errors = checkHtml(readFileSync(htmlPath, "utf8"), fsContext(ROOT), { minChapters: 13 });
    problems.push(...errors);
  }

  const privacy = privacyScan(ROOT);
  problems.push(...privacy);

  if (problems.length) {
    console.log("RESULT FAIL " + problems.join("; "));
    process.exit(1);
  }
  console.log("RESULT PASS");
}

main();
