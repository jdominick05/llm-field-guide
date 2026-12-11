# AGENTS.md

Guidance for AI coding agents working in this repository. Humans are welcome
to read it too.

## What this project is

The LLM Field Guide: a static, dependency-free educational website that
teaches how modern large language models work. Two entry points, no build
step, and both must work from `file://`:

- `index.html` - the visual experience: a scene shell with a hash router.
  Thirteen scenes (`#big-picture` ... `#safety`), lazily loaded, one idea
  at a time.
- `guide.html` - the preserved long read: all 13 chapters in one document,
  with a glossary, a 14-question quiz, a one-page summary and 7 demos.

## Commands

| Purpose | Command |
|---|---|
| Unit tests | `node --test tests/lib.test.js` (29 tests) |
| Merge gate | `node tools/gate.mjs` |
| Gate self-test | `node tools/gate.mjs --self-test` (21 cases) |
| Serve locally | `npx --yes serve .` |
| Demo (end to end) | `node tools/gate.mjs` -> `RESULT PASS` |

`RESULT PASS` is the only merge signal. A gate run that names an older commit
is not a pass.

## Repository map

- `index.html` - scene shell: sidebar, mobile bar, pager, index dialog,
  `[data-scene-root]` mount and a `<noscript>` fallback card. It loads
  `css/site.css`, `js/lib.js` and `js/site.js`, and renders **no**
  page-level `<h1>` (each scene owns exactly one).
- `guide.html` - the long read: 13 chapter sections whose ids match the
  scene route ids, plus `#glossary`, `#quiz` and `#cheatsheet`. Loads
  `css/styles.css`, `css/demos/<name>.css`, `js/demos/<name>.js` and
  `js/app.js`.
- `404.html`, `robots.txt`, `sitemap.xml` (lists `/` and `/guide.html`),
  `assets/social-card.png`.
- `css/site.css` - shell design tokens and chrome, shared by all scenes.
- `css/styles.css` - guide design tokens and shared components.
- `css/scenes/<id>.css` - styles owned by one scene, scoped under
  `[data-scene="<id>"]`.
- `css/demos/<name>.css` - styles owned by one guide demo.
- `js/lib.js` - shared pure helpers. UMD: `window.LLMGuide.lib` in the browser,
  `require()` in Node tests. Keep it dependency-free.
- `js/site.js` - the shell: `ROUTES` (the 13 hash routes, in order), the
  `AVAILABLE_SCENES` availability manifest, the hash router, the lazy
  scene loader, the theme toggle and the shared dialog helper
  (`LLMGuide.ui.openDialog` / `closeDialog`).
- `js/app.js` - guide glue only: mounts `[data-demo]` containers,
  scrollspy, progress bar, glossary filter. Loaded by `guide.html`, not
  by the shell.
- `js/scenes/<id>.js` - one self-contained scene per route. Contract:
  an IIFE that registers `window.LLMGuide.scenes.<id> = function (root) {}`
  and builds its DOM inside `root`, including exactly one `<h1>`. The
  shell lazy-loads the matching `css/scenes/<id>.css` by convention; a
  scene slice lands both files and adds its route id to
  `AVAILABLE_SCENES` in the same PR. No ES modules (file:// compatibility),
  no network, no external assets.
- `js/demos/<name>.js` - the 7 guide demos (`tokenizer`, `embeddings`,
  `attention`, `training`, `sampling`, `context`, `quiz`). Same shape,
  registering `window.LLMGuide.demos.<name>`; guide content only - new
  interactive teaching belongs in scenes.
- `preview/` - the night-lab prototype the scenes were promoted from.
  Not loaded by either entry point; cleanup is a known gap (see
  `HANDOFF.md`). Do not build on it.
- `tools/gate.mjs` - the gate. It has a `--self-test`; any new check must fail
  its fixture for the named reason before it is trusted.
- `tests/lib.test.js` - 29 unit tests for `js/lib.js`.
- `docs/architecture.md` - full shell/scene/guide/gate architecture.

## Ground rules

- **Run the gate before claiming done.** `node tools/gate.mjs` must print
  `RESULT PASS`. Do not weaken a check to get there; fix the cause.
- **No new dependencies** without an issue and owner approval. The whole site
  is deliberately dependency-free.
- **Scenes and demos are self-contained.** A scene or demo may use
  `LLMGuide.lib` and shared CSS classes, but must not reach into the
  shell, another scene's DOM or files, or another demo. Scenes must not
  duplicate shell chrome (theme, sidebar, mobile bar, pager, title) or
  touch global body classes/scroll locks - the shell owns those; use
  `LLMGuide.ui` for dialogs.
- **Accessibility is part of the acceptance.** Real buttons, labelled inputs,
  keyboard operability, focus-visible styles, no meaning encoded in color alone.
- **Privacy:** never commit secrets, API keys or session ids or
  machine-specific paths (the gate scans for them). The repo is public,
  but the rule is for every commit.
- **Content accuracy matters.** Plain language, yes; wrong explanations, no.
  When simplifying, say what is simplified.
- **No generated noise.** Prefer editing existing prose over appending
  duplicates.

## Issues, subagents and pull requests

Adopted from the `agent-workflow` playbook. Work is tracked as GitHub issues,
one per slice. The orchestrator (the primary session) creates the issue with a
goal, acceptance tests or demo readback, verification commands and out-of-scope
notes, then assigns a `slice-worker` subagent to the issue number.

A worker owns exactly one issue:

1. Create `<type>/<issue>-<slug>` from the base branch named in the issue
   (`feat/...`, `fix/...`, `docs/...`, `test/...`). During the epic #15
   integration that base is `feat/opencode-pivot` and the PR targets it,
   not `main`.
2. Implement, add the test or demo that proves it, and run the gate:
   `node tools/gate.mjs`.
3. Open a PR with `Closes #N` (plain text), the verification results and the
   evidence lines. Request review.
4. Report back ("PR up, review requested") and stop. The orchestrator
   re-engages the worker when the review lands. The worker fixes every finding
   with a test, pushes, and re-requests review.
5. When the review is clean and the gate passes on the head, report
   `RESULT PASS` and the head SHA. **The owner or orchestrator merges** - this
   repo reserves the merge for the owner until the ruleset says otherwise.

The orchestrator creates issues, spawns one worker per issue, checks that
branches do not collide on hot files, and does not implement the slice itself.
A worker never spawns another worker, never touches another PR, and never
pushes to `main` or to the integration branch directly. Hot files belong to
the foundation slice: `index.html`, `guide.html`, `css/site.css`,
`js/site.js`, `tools/gate.mjs` and `js/lib.js`. A scene slice owns exactly
its `js/scenes/<id>.js` and `css/scenes/<id>.css`, plus the one
`AVAILABLE_SCENES` line for its route when it lands the scene. A docs slice
owns only the docs it is assigned.

One PR is one issue. The branch name says what it is; the PR description states
the verification commands and results; `HANDOFF.md` records the issue, branch
and PR until it merges.

## PR evidence

A PR that changes the site must carry:

```
Demo: node tools/gate.mjs -> RESULT PASS
Reuses: <what it extends; or "nothing existing" and the searches performed>
Removes: <what was deleted or shortened; or "nothing" and why>
```

`Demo:` is the end-to-end proof, not a unit test. A PR that adds more lines
than it removes needs non-empty `Reuses:` and `Removes:` lines.

## Model and effort

Recorded routing for this repo (measure cost per merged slice before changing):

| Role | Model | Effort |
|---|---|---|
| Orchestrator | current session model | high |
| Slice worker | `opencode-go/muse-ember-1.1-free` | `max` (owner-directed bootstrap experiment) |
| Reviewer | independent session, different model or read-only profile | xhigh |
| Escalation | owner-approved flagship | high |

The playbook's default warns that `max` is a bounded experiment rather than a
production setting; the owner explicitly requested muse 1.1 at max effort for
the bootstrap. Revisit from measured cost per merged slice, not from vibes.

## Before compaction

Write `HANDOFF.md`: branch and commit, what landed with the proving commit, the
exact next step, decisions not to relitigate, known gaps, and the verification
commands. Keep it a snapshot, not a log.
