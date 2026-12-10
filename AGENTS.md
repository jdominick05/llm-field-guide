# AGENTS.md

Guidance for AI coding agents working in this repository. Humans are welcome
to read it too.

## What this project is

The LLM Field Guide: a static, dependency-free educational website that
teaches how modern large language models work. One long `index.html` backed by
small vanilla-JS demo modules. No build step; it must work from `file://`.

## Commands

| Purpose | Command |
|---|---|
| Unit tests | `node --test tests/lib.test.js` |
| Merge gate | `node tools/gate.mjs` |
| Gate self-test | `node tools/gate.mjs --self-test` |
| Serve locally | `npx --yes serve .` |
| Demo (end to end) | `node tools/gate.mjs` -> `RESULT PASS` |

`RESULT PASS` is the only merge signal. A gate run that names an older commit
is not a pass.

## Repository map

- `index.html` - all course content, one page, anchor navigation.
- `css/styles.css` - design tokens and shared components.
- `css/demos/<name>.css` - styles owned by one demo.
- `js/lib.js` - shared pure helpers. UMD: `window.LLMGuide.lib` in the browser,
  `require()` in Node tests. Keep it dependency-free.
- `js/app.js` - mounts `[data-demo]` containers, scrollspy, progress bar,
  glossary filter.
- `js/demos/<name>.js` - one self-contained demo each. Contract:
  an IIFE that registers `window.LLMGuide.demos.<name> = function (root) {}`
  and builds its DOM inside `root`. No ES modules (file:// compatibility), no
  network, no external assets.
- `tools/gate.mjs` - the gate. It has a `--self-test`; any new check must fail
  its fixture for the named reason before it is trusted.
- `tests/lib.test.js` - unit tests for `js/lib.js`.

## Ground rules

- **Run the gate before claiming done.** `node tools/gate.mjs` must print
  `RESULT PASS`. Do not weaken a check to get there; fix the cause.
- **No new dependencies** without an issue and owner approval. The whole site
  is deliberately dependency-free.
- **Demos are self-contained.** A demo may use `LLMGuide.lib` and shared CSS
  classes, but must not reach into another demo's DOM or files.
- **Accessibility is part of the acceptance.** Real buttons, labelled inputs,
  keyboard operability, focus-visible styles, no meaning encoded in color alone.
- **Privacy:** never commit secrets, API keys, session ids or machine-specific
  paths (the gate scans for them). The repo is private now, but the rule is
  for every commit.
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

1. Create `<type>/<issue>-<slug>` from `main` (`feat/...`, `fix/...`,
   `docs/...`, `test/...`).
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
pushes to `main`.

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
