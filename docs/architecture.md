# Architecture

## Principles

1. **No build step.** `index.html` opens directly in a browser, including from
   `file://`. Classic scripts, not ES modules, because module imports are
   blocked by CORS on `file://`.
2. **No runtime dependencies.** No fonts, images, trackers or network calls.
   Everything is HTML, CSS, inline SVG and vanilla JS.
3. **One long page, many demos.** The course reads as a single document; each
   interactive demo is an isolated module mounted into its own container.
4. **The gate is the contract.** Anything that can break the page is checked
   by `tools/gate.mjs`.

## Runtime

```
index.html
  [data-demo="tokenizer"]  ...  7 containers
  <script src="js/lib.js">           shared helpers -> window.LLMGuide.lib
  <script src="js/demos/*.js">       each registers LLMGuide.demos.<name>
  <script src="js/app.js">           mounts every [data-demo], then UI glue
```

`js/app.js` scans for `[data-demo]`, calls the matching mount function with
the container element, and catches errors so one broken demo cannot take down
the rest of the page. It also owns the table-of-contents scrollspy, the reading
progress bar and the glossary filter.

### Demo contract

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

Rules: no cross-demo access, no network, no ES modules, own CSS file scoped
under `[data-demo="<name>"]`, use the design tokens from `css/styles.css`,
keyboard accessible, deterministic randomness via `LLMGuide.lib.mulberry32`.

## Shared library

`js/lib.js` is a UMD-style module: `window.LLMGuide.lib` in the browser and
`require()` in Node. It holds pure functions only - softmax, top-k/top-p,
sampling, cosine similarity, the toy tokenizer, KV-cache arithmetic, formatting
- so they can be unit-tested without a DOM.

## Styling

`css/styles.css` defines the design tokens (`--bg`, `--ink`, `--accent`, ...),
typography, layout, shared components (`.demo`, `.btn`, `.stat`, `.callout`)
and responsive/print/reduced-motion rules. Demo styles live in
`css/demos/<name>.css` and are scoped to their demo container.

## Tests and gate

Three layers:

| Layer | What | Run |
|---|---|---|
| Unit | Pure functions in `js/lib.js` | `node --test tests/lib.test.js` |
| Page integrity | Duplicate ids, broken anchors, missing assets, demo wiring | inside the gate |
| Privacy | Secrets, machine paths, session ids, private terms | inside the gate |

`node tools/gate.mjs` runs all three and prints `RESULT PASS` or
`RESULT FAIL <reason>`. `--self-test` feeds fixtures to `checkHtml` and
`scanText` and requires each failure case to trigger its named reason - a gate
that has never failed is not a gate.

The privacy scan is deliberately generic: patterns are assembled from pieces so
the scanner never matches itself, and matches are reported as
`path:line category`, never the value.

## Extending the guide

**Add a chapter:** add the `<section class="chapter" id="...">` with an
`aria-labelledby` heading, add the TOC link, and bump the chapter count in the
hero/topbar. Run the gate.

**Add a demo:**

1. Create `js/demos/<name>.js` following the contract, and
   `css/demos/<name>.css`.
2. Add `<div class="demo" data-demo="<name>" id="demo-<name>"></div>` where it
   belongs.
3. Link the CSS and the script in `index.html`.
4. Add a test for any logic that lands in `js/lib.js`.
5. Run `node tools/gate.mjs` - the gate checks that the demo is registered,
   included and styled.

## Accessibility

Semantic landmarks, one `h1`, ordered headings, labelled controls, real
buttons, focus-visible styles, `aria-pressed` on toggles, `aria-live` for quiz
feedback, and respect for `prefers-reduced-motion`. Demos must be usable with
the keyboard alone.

## Why not a framework?

The whole site is one page and seven isolated widgets. A framework would add a
build step, a dependency tree and a bundle for no structural benefit - and it
would break the "open the file, it works" promise. If the page ever grows a
router or shared state between demos, revisit this decision in an issue.
