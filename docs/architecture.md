# Architecture

## Principles

1. **No build step.** `index.html` and `guide.html` open directly in a
   browser, including from `file://`. Classic scripts, not ES modules,
   because module imports are blocked by CORS on `file://`.
2. **No runtime dependencies.** No fonts, images, trackers or network
   calls. Everything is HTML, CSS, inline SVG and vanilla JS.
3. **Two entry points, one course.** `index.html` is a scene shell with a
   hash router (13 scenes, one idea at a time); `guide.html` is the
   preserved long read with the same 13 chapters plus glossary, quiz,
   summary and demos. The shell's fallback cards deep-link to the
   matching guide chapter, whose ids are the route ids.
4. **Scenes and demos are isolated modules.** Each builds its DOM inside
   its own container, reaches nothing outside it, and fails soft: the
   shell (or guide) shows a fallback instead of breaking the page.
5. **The gate is the contract.** Anything that can break the site is
   checked by `tools/gate.mjs`.

## File map

```
index.html                    scene shell + hash router; links css/site.css,
                              js/lib.js, js/site.js. Renders no page-level h1.
guide.html                    long read: 13 chapters, glossary, quiz, summary,
                              7 demos. Links css/styles.css + css/demos/*.css,
                              js/lib.js, js/demos/*.js, js/app.js.
404.html
css/
  site.css                    shell tokens and chrome (sidebar, mobile bar,
                              pager, dialogs, announcement)
  styles.css                  guide tokens and shared components
  scenes/<id>.css             one per scene, scoped under [data-scene="<id>"]
  demos/<name>.css            one per guide demo, scoped to its container
js/
  lib.js                      shared pure helpers (UMD: window.LLMGuide.lib / require())
  site.js                     shell: ROUTES, AVAILABLE_SCENES manifest, hash
                              router, lazy scene loader, theme, dialog helper
  app.js                      guide glue: mounts [data-demo], scrollspy,
                              progress bar, glossary filter, chapter pager
  scenes/<id>.js              13 scene modules, LLMGuide.scenes.<id>
  demos/<name>.js             7 guide demos, LLMGuide.demos.<name>
tests/lib.test.js             29 unit tests for js/lib.js
tools/gate.mjs                the merge gate (+ --self-test, 21 cases)
preview/                      night-lab prototype the scenes were promoted from;
                              not loaded by index.html or guide.html
assets/social-card.png        social preview image
sitemap.xml                   https://ignitionlabs.duckdns.org/ and /guide.html
```

## The scene shell (`index.html` + `js/site.js`)

`js/site.js` owns all page chrome: the numbered scene nav (sidebar and
mobile index dialog, both rendered from the one `ROUTES` array), the
pager, the document title, the theme toggle and the dialogs. It renders
**no page-level heading**; each scene owns exactly one `<h1>` hero and a
short lede, and dialog headings inside scenes are `<h2>`.

### Routes

Thirteen routes, in order. The hash is router state, not an element id:
`#big-picture`, `#tokens`, `#embeddings`, `#attention`, `#transformer`,
`#training`, `#posttraining`, `#inference`, `#context`, `#using`,
`#limits`, `#efficiency`, `#safety`. The same ids are the chapter
section ids in `guide.html`, so `guide.html#tokens` lands on the Tokens
chapter. Unknown or empty hashes fall back to the first route; `#scene`
(the skip-link target, the `<main>` landmark) is not a route change.

### Lazy loader and availability manifest

On navigation the shell creates (once) a `<section data-scene="<id>">`
inside `[data-scene-root]`, then:

1. **Manifest first.** `AVAILABLE_SCENES` in `js/site.js` lists the
   routes whose scene files have shipped. A route not listed renders
   the fallback card immediately - no stylesheet or script is requested
   for it, so unbuilt routes make no 404s and show no loading flash.
   A scene slice landing `js/scenes/<id>.js` + `css/scenes/<id>.css`
   adds its route id to `AVAILABLE_SCENES` in the same PR. All 13
   routes are currently available.
2. **Lazy load.** For an available route, the shell injects
   `css/scenes/<id>.css` (into `<head>`) and `js/scenes/<id>.js` (into
   `<body>`) in parallel, once per scene, with a 5-second script
   timeout, showing a "Loading scene..." status meanwhile.
3. **Mount.** If both loads succeed and `LLMGuide.scenes.<id>` is a
   function, the shell hands it the section to build into, then moves
   focus to the scene's `<h1>`.
4. **Fallback.** If a file fails to load, the module is missing,
   throws, or builds nothing, the shell renders a fallback card (with
   its own `<h1>`) linking to `guide.html#<id>` instead of raising an
   error. The `<noscript>` card in `index.html` does the same for
   no-JavaScript readers.

Router navigation closes any open dialog before switching scenes,
updates the title/nav/pager, scrolls to the top, and moves focus to the
new scene heading. Back/forward and direct `#<id>` links work through
`hashchange`.

### Theme

The shell follows the system colour scheme by default
(`light-dark()` tokens in `css/site.css`). A small inline script in
`index.html` applies a saved choice (`localStorage` key
`llm-guide-theme`) to `<html data-theme>` before first paint; every
`[data-theme-toggle]` button (sidebar, mobile bar, index dialog) stays
in sync and persists the choice. The guide keeps its own styling in
`css/styles.css`.

### Dialog helper

`window.LLMGuide.ui.openDialog(dialog, trigger)` /
`closeDialog(dialog)` wrap `<dialog>.showModal()` with a body scroll
lock, backdrop-click close, `[data-close]` handling and focus return to
the trigger. The shell uses it for the scene index; scenes use it for
their fine-print drawers. Scenes must not invent their own global body
classes or scroll locks.

## Scene contract

```js
(function () {
  "use strict";
  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};
  window.LLMGuide.scenes.<id> = function (root) {
    // build all DOM inside root, including exactly one <h1> and a lede
  };
})();
```

Rules:

- Build everything inside `root` (a `<section data-scene="<id>">`). Do
  not touch the shell, other scenes, or page chrome (theme, sidebar,
  mobile bar, pager, title - the shell owns those).
- Exactly one `<h1>` per scene; further headings are `<h2>` and below.
- Its CSS is `css/scenes/<id>.css`, loaded with it by convention, and
  **every selector is scoped under `[data-scene="<id>"]`**.
- Use the shell tokens from `css/site.css` (`--bg`, `--bg-raised`,
  `--ink`, `--muted`, `--faint`, `--line`, `--line-soft`, `--blue`,
  `--button-bg`, `--button-ink`, `--panel`, `--panel-ink`,
  `--panel-muted`, `--panel-line`, `--panel-blue`, `--font-sans`,
  `--font-mono`), with sensible fallbacks where it matters.
- Each scene gets its own fine-print `<dialog>`: keyboard, backdrop and
  Escape closable, focus returned to the trigger (use
  `LLMGuide.ui.openDialog`/`closeDialog`).
- No network, no external assets or fonts, no ES modules, no
  dependencies. Real buttons, labelled inputs, keyboard operation,
  visible focus, no meaning by colour alone, `prefers-reduced-motion`.
- Landing a scene means: both files, registration, **and** adding the
  route id to `AVAILABLE_SCENES` in `js/site.js` in the same PR. The
  gate fails if the manifest and the files on disk drift apart.

## The guide (`guide.html` + `js/app.js`)

The long read is preserved unchanged in structure: 13 chapter sections
(ids matching the route ids), a glossary (`#glossary`), a quiz
(`#quiz`) and a one-page summary (`#cheatsheet`). It loads
`css/styles.css` plus one stylesheet per demo, `js/lib.js`, the seven
demo scripts, and `js/app.js`, which mounts every `[data-demo]`
container (catching errors per demo), runs the table-of-contents
scrollspy, the reading progress bar, prev/next chapter navigation and
the glossary filter.

### Demo contract (guide only)

```js
(function () {
  "use strict";
  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.demos = window.LLMGuide.demos || {};
  window.LLMGuide.demos.<name> = function (root) {
    // build DOM inside root, wire listeners
  };
})();
```

Rules: no cross-demo access, no network, no ES modules, own CSS file in
`css/demos/<name>.css` scoped under `[data-demo="<name>"]`, guide tokens
from `css/styles.css`, keyboard accessible, deterministic randomness via
`LLMGuide.lib.mulberry32`. The seven demos are `tokenizer`,
`embeddings`, `attention`, `training`, `sampling`, `context` and `quiz`.
Demos are guide content now; new interactive teaching belongs in scenes.

## Shared library

`js/lib.js` is a UMD-style module: `window.LLMGuide.lib` in the browser
and `require()` in Node. It holds pure functions only - softmax,
top-k/top-p, sampling, cosine similarity, the toy tokenizer, KV-cache
arithmetic, formatting - so they can be unit-tested without a DOM. Both
the guide demos and the scenes use it.

## Styling

Two token sets, one per entry point, and they do not mix:

- `css/site.css` (shell + scenes): `--bg`, `--bg-raised`, `--ink`,
  `--muted`, `--faint`, `--line`, `--line-soft`, `--blue`,
  `--button-bg`, `--button-ink`, the `--panel*` tokens and
  `--font-sans`/`--font-mono`, with `light-dark()` light/dark values.
  Scene styles live in `css/scenes/<id>.css`, scoped per scene.
- `css/styles.css` (guide + demos): `--bg`, `--bg-soft`, `--accent`,
  `--accent-2`, `--accent-3`, typography, layout, shared components
  (`.demo`, `.btn`, `.stat`, `.callout`) and responsive/print/
  reduced-motion rules. Demo styles live in `css/demos/<name>.css`.

## Tests and gate

`node tools/gate.mjs` runs three layers and prints `RESULT PASS` or
`RESULT FAIL <reason>`:

| Layer | What | Run |
|---|---|---|
| Unit | 29 pure-function tests for `js/lib.js` in `tests/lib.test.js` | `node --test tests/lib.test.js` |
| Shell + scenes | Shell structure, the 13 routes in order, lazy-loader conventions, the `AVAILABLE_SCENES` manifest vs files on disk, scene registration, one-h1 and CSS scoping | inside the gate (against `index.html`, `js/site.js`, `js/scenes/`, `css/scenes/`) |
| Guide + privacy | Duplicate ids, broken anchors, missing assets, demo wiring in `guide.html`; secrets/machine paths in the whole tree | inside the gate |

`--self-test` feeds fixtures to the checks (guide, shell, routes,
manifest, scenes, privacy) and requires each failure case to trigger
its named reason - **21 cases** in total, each printed as
`self-test: <name> -> PASS`. A gate that has never failed is not a gate.

The privacy scan is deliberately generic: patterns are assembled from
pieces so the scanner never matches itself, and matches are reported as
`path:line category`, never the value.

## Extending the guide

**Add or change a scene:** follow the scene contract above (pair of
files, one `<h1>`, scoped CSS, registration). Landing a *new* route
also means adding it to `ROUTES` and `AVAILABLE_SCENES` in `js/site.js`,
to the gate's `ROUTE_IDS` in `tools/gate.mjs`, and a matching chapter
section in `guide.html` - a foundation change, not a scene slice. Run
the gate; it checks registration, scoping, manifest agreement and the
h1.

**Add a guide demo:** create `js/demos/<name>.js` and
`css/demos/<name>.css`, add
`<div class="demo" data-demo="<name>" id="demo-<name>"></div>` in
`guide.html`, link the CSS and script there, and add a test for any
logic that lands in `js/lib.js`. The gate checks that the demo is
registered, included and styled.

**Add a chapter to the guide:** add the
`<section class="chapter" id="...">` with an `aria-labelledby` heading
and the TOC link. If it is also a scene route, use the route id as the
section id so shell fallbacks deep-link correctly.

## Accessibility

Shell: skip link to the scene landmark, labelled nav landmarks,
`aria-current` on the current scene, focus moved to the scene's `<h1>`
on route change, dialogs closable by keyboard/backdrop/Escape with
focus returned, `prefers-reduced-motion` respected. Guide: semantic
landmarks, one `<h1>`, ordered headings thereafter, labelled controls,
real buttons, focus-visible styles,
`aria-pressed` on toggles, `aria-live` for quiz feedback. Scenes and
demos must be usable with the keyboard alone.

## Why not a framework?

The site is two static documents and twenty small isolated modules (13
scenes, 7 guide demos). A framework would add a build step, a
dependency tree and a bundle for no structural benefit - and it would
break the "open the file, it works" promise, including offline and from
`file://`. The hash router and lazy loader in `js/site.js` are the
whole routing story; revisit only if scenes ever need shared state.
