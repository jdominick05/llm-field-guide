# HANDOFF

Snapshot, not a log. Read this first, then `AGENTS.md`.

## State

- Branch: `docs/30-docs` (issue #30, docs slice), based on
  `feat/opencode-pivot` at `65dcb7e` - all 13 scenes integrated. The PR
  head is the commit carrying this file; see `git log -1`.
- PR base: `feat/opencode-pivot` (not `main` - epic #15 integration).

## What landed

- The scene shell: `index.html` + `js/site.js` + `css/site.css` - hash
  router over 13 routes, sidebar/mobile index, pager, theme, shared
  dialog helper, and the lazy loader with its `AVAILABLE_SCENES`
  availability manifest and `guide.html#<id>` fallback cards.
- All **13 scenes** built (`js/scenes/<id>.js` + `css/scenes/<id>.css`,
  one `<h1>` each, CSS scoped under `[data-scene="<id>"]`) and listed
  in the manifest: big-picture, tokens, embeddings, attention,
  transformer, training, posttraining, inference, context, using,
  limits, efficiency, safety.
- The guide preserved as `guide.html`: 13 chapters (ids matching the
  route ids), glossary, 14-question quiz, one-page summary and the 7
  demos in `js/demos/` mounted by `js/app.js`.
- Shared helpers in `js/lib.js`; gate in
  `tools/gate.mjs` covering shell, routes, manifest, scenes, guide and
  privacy. 29 unit tests in `tests/lib.test.js`; gate `--self-test`
  covers 21 cases.
- This docs slice (#30): `README.md`, `AGENTS.md`,
  `docs/architecture.md`, this `HANDOFF.md` and `sitemap.xml` rewritten
  for the shell architecture; stale one-page / 20-test / 8-case claims
  removed; `sitemap.xml` now lists `/guide.html` (its canonical URL).

## Evidence

```
Demo: node tools/gate.mjs -> RESULT PASS
Docs link check: every local path and guide.html#anchor named in
  README.md / AGENTS.md / docs/architecture.md / HANDOFF.md exists
  (script run in the worktree, not committed)
Unit tests: 29 pass    Gate self-test: 21 cases -> PASS
```

## Next step

1. Review and land this docs PR into `feat/opencode-pivot` (owner merges;
   workers never merge). Re-run `node tools/gate.mjs` on the PR head
   before merge - a verdict bound to an older commit is not a pass.
2. Owner-run deploy of the integration branch when the epic is ready.
3. Decide the `preview/` night-lab prototype cleanup in its own slice
   (it is not loaded by either entry point).

## Decisions not to relitigate

- Static site, no framework, no build step; both entry points must run
  from `file://`. Classic scripts, no ES modules.
- Two entry points: `index.html` is the scene shell (hash router, lazy
  scenes, availability manifest); `guide.html` is the preserved long
  read and the fallback target. The shell renders no page-level `<h1>`;
  each scene owns exactly one.
- Scene contract: `LLMGuide.scenes.<id>` building DOM inside its root,
  CSS scoped under `[data-scene="<id>"]`; guide demos keep the separate
  `LLMGuide.demos.<name>` contract in `guide.html` only.
- Landing a scene includes its `AVAILABLE_SCENES` line; the gate fails
  manifest/file drift.
- The gate is the only merge signal; `RESULT PASS` on the head commit.
- Merge is reserved for the owner in this repo.

## Known gaps

- Deploy is owner-run; nothing in this repo deploys itself.
- `preview/` cleanup is still open (night-lab prototype, unloaded by
  the site).
- Visual/mobile QA of the scenes is manual spot-checking, not an
  automated pass at every breakpoint.
- No review bot: review is an independent read-only session plus owner
  approval.
- Effort routing (`muse-ember-1.1-free` at `max`) is an owner-directed
  bootstrap experiment; cost per merged slice is unmeasured.

## Verification commands

```sh
node --test tests/lib.test.js
node tools/gate.mjs
node tools/gate.mjs --self-test
```
