---
name: gate
description: Use when running, interpreting or extending this repository's merge gate (tools/gate.mjs), when a gate check fails, or when adding a new check. Covers the three layers, the self-test contract, and the privacy scan.
---

# The merge gate

`node tools/gate.mjs` is the only merge signal. It prints `RESULT PASS` or
`RESULT FAIL <reason>` and exits non-zero on failure.

## What it checks

1. **Unit tests** - `node --test tests/lib.test.js` for the pure helpers in
   `js/lib.js`.
2. **Page integrity** - `index.html`: duplicate ids, anchors that point nowhere,
   local `href`/`src` files that do not exist, demo containers whose script or
   stylesheet is missing, demos whose script does not register
   `LLMGuide.demos.<name>`, missing required tags, unresolved build markers.
3. **Privacy** - the whole tree (skipping `.git` and `node_modules`) for
   machine paths, session ids, GitHub/AWS/API keys and any terms listed in
   `tools/private-terms.txt`. It reports `path:line category`, never the value.

## When it fails

- Read the reason after `RESULT FAIL`. It names the file and the category.
- Fix the cause, not the check. Removing an anchor because it is broken is only
  correct if the link should not exist.
- For a privacy hit: remove or rewrite the value; if it is a false positive,
  narrow the pattern in `tools/gate.mjs` deliberately and add a fixture.

## The self-test contract

`node tools/gate.mjs --self-test` feeds fixtures to `checkHtml` and `scanText`
and requires each case to fail for the named reason. When you add a check:

1. Write the check.
2. Add a fixture that violates it.
3. Make sure the self-test goes red before the check exists and green after.
4. Never delete a self-test case to make it pass.

## Adding a private term

Put one term per line in `tools/private-terms.txt` (create it if absent; it is
gitignored if it contains real private terms). Blank lines and `#` comments are
ignored. The gate scans all text files case-insensitively.
