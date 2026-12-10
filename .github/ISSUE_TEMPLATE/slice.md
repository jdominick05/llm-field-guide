---
name: Slice
about: One small, evidence-backed unit of work
title: "[slice] "
labels: slice
---

## Goal

<!-- One paragraph: what this slice makes true. -->

## Acceptance

- [ ] The behaviour is implemented, or the shape is refused with a named error.
- [ ] A test or demo proves it by readback (not "probably right").
- [ ] The new end-to-end demo is added to the gate/CI script.
- [ ] `AGENTS.md` status and the test count are updated if they changed.

## Design slice?

<!-- If this changes an invariant, introduces a new cross-cutting mechanism, or
has already gone 3+ review rounds, stop: write a short RFC (problem, invariants,
chosen design, rejected alternatives, refusal cases) and merge it before
implementation resumes. -->

## Verification

<!-- Exact commands and the expected output. -->

```sh
node --test tests/lib.test.js
node tools/gate.mjs
```

## Out of scope

<!-- What this issue deliberately does not do, so the next one is clear. -->

## Notes

<!-- Traps, decisions, or anything the next issue should know. -->
