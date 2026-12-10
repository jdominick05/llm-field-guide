# Contributing

Thanks for helping the guide get better. It is a static site on purpose:
plain HTML, CSS and vanilla JS, no build step, no dependencies.

## Before you start

- Open an issue (or use an existing one) describing the change and why.
- Small, focused changes are easier to review than drive-by rewrites.
- Read [AGENTS.md](AGENTS.md) for the workflow contract.

## Ground rules

- **No new runtime dependencies.** The site must keep working offline and from
  `file://`.
- **Accessibility is part of done:** semantic HTML, keyboard support, visible
  focus, labels, no meaning encoded only in color.
- **Content accuracy:** if you simplify, say so. Cite a source for claims that
  are not common knowledge.
- **No secrets, machine paths or session ids** in commits; the gate scans for
  them.

## Workflow

1. Branch from `main`: `<type>/<issue>-<slug>` (`feat/`, `fix/`, `docs/`,
   `test/`).
2. Make the change. If it touches `js/lib.js`, add or update a unit test in
   `tests/lib.test.js`. If it adds a demo, follow the contract in
   [docs/architecture.md](docs/architecture.md).
3. Run the gate:

   ```sh
   node tools/gate.mjs
   ```

   It must end with `RESULT PASS`. If you changed the gate, also run
   `node tools/gate.mjs --self-test`.
4. Open a PR with `Closes #N` (plain text) and the evidence lines:

   ```
   Demo: node tools/gate.mjs -> RESULT PASS
   Reuses: <what it extends; or "nothing existing" + the searches performed>
   Removes: <what was deleted or shortened; or "nothing" + why>
   ```

5. Address review findings with a test or a reasoned refusal. Merge is
   reserved for the owner.

## Commit style

Imperative subject, short body explaining the why. One logical change per
commit. Example:

```
Add top-p filtering to the sampling demo

The demo showed top-k only, which hides the difference between
fixed and adaptive cutoffs. Keeps the seeded RNG so draws stay
reproducible.
```

## Code of conduct

See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Be decent.
