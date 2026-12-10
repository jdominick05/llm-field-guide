# HANDOFF

Snapshot, not a log. Read this first, then `AGENTS.md`.

## State

- Branch: `main`
- Head: the initial bootstrap commit (see `git log -1`)
- Uncommitted: none at handoff time

## What landed

- The complete guide: `index.html` (13 chapters, glossary, 14-question quiz,
  one-page summary) with 7 self-contained demos in `js/demos/`.
- Shared helpers in `js/lib.js`, runtime glue in `js/app.js`.
- The gate: `tools/gate.mjs` (unit tests + HTML integrity + privacy scan),
  with `--self-test` covering 8 failure modes. 20 unit tests in
  `tests/lib.test.js`.
- Repo docs: `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `SECURITY.md`,
  `CODE_OF_CONDUCT.md`, `docs/architecture.md`, issue/PR templates, CI.

## Evidence

```
Demo: node tools/gate.mjs -> RESULT PASS
Browser smoke: 7/7 demos mounted, 0 runtime errors (headless Chrome, file://)
```

## Next step

1. Create the private GitHub repo, push `main`.
2. Apply `rulesets/main.json` to the default branch (required check `gate`).
3. Create the first adversarial issue (labelled `adversarial`) and run it
   through one slice worker.

## Decisions not to relitigate

- Static site, no framework, no build step; it must run from `file://`.
- Demo contract: classic-script IIFE registering `LLMGuide.demos.<name>`.
- The gate is the only merge signal; `RESULT PASS` on the head commit.
- Merge is reserved for the owner in this repo.

## Known gaps

- Visual/mobile QA is manual; the demos were smoke-tested, not pixel-reviewed
  at every breakpoint.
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
