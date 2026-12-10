Closes #

## What changed

<!-- One paragraph. -->

## Evidence

```
Demo: node tools/gate.mjs -> RESULT PASS
Reuses: <what it extends; for "nothing existing", the terms and paths searched>
Removes: <what was deleted or shortened; or "nothing" and why>
```

## Verification

- [ ] `node --test tests/lib.test.js` - all pass
- [ ] `node tools/gate.mjs` prints `RESULT PASS` on the head commit
- [ ] `node tools/gate.mjs --self-test` passes (if the gate changed)
- [ ] Browser smoke test: demos mount, no console errors
- [ ] Accessibility: keyboard operability and labels checked (if UI changed)

## Review

- [ ] Independent review requested on the head commit
- [ ] Every finding fixed with a test, or refused with a reason
- [ ] A "Reuses: nothing existing" claim names the search terms and paths
- [ ] Every review thread resolved
- [ ] Owner approved the merge
