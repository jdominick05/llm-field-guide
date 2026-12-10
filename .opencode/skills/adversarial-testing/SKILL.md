---
name: adversarial-testing
description: Use when trying to break a component instead of proving it works - boundary shapes, nasty inputs, keyboard-only use, malformed data - and when deciding whether a failure is a finding, a refusal or a fix. Applies to the demos, the gate and the shared library.
---

# Adversarial testing

The goal is to make the component fail in a way a user could hit. A feature
test asks "does it work?"; an adversarial test asks "how does it break, and
does it break honestly?"

## Method

1. **Pick one component and its invariants.** Example: the tokenizer demo must
   never crash and must always reconstruct the input text.
2. **Enumerate boundary shapes** before writing any test:
   - empty, one item, the last item, overlapping, nested;
   - maximum length, minimum length, exactly at a limit;
   - weird but valid: emoji, combining accents, RTL text, `</script>` in text,
     very long unbroken words;
   - invalid: malformed JSON, missing fields, a slider at its extremes, rapid
     repeated clicks;
   - environment: keyboard only, 320px viewport, reduced motion, no JS in a
     second tab.
3. **Hand-encode each case.** Do not use private data.
4. **Choose an oracle**: a validator, a readback, a named refusal, or an
   expected error message. "It didn't crash" is a weak oracle; "it printed the
   round-tripped string" is a strong one.
5. **Classify the outcome.** A panic, an invalid artifact, a wrong result, or a
   valid input refused without a named reason is a **finding**. A clean pass or
   a named refusal is not.
6. **Minimize** the failing case, add it as a regression test, then fix it or
   refuse it with a named reason and file a follow-up. Never leave a failing or
   skipped test behind.

## For this project specifically

- Demos must survive garbage in the textarea, max-length input, emoji, and
  rapid slider changes.
- Every demo must be usable with the keyboard alone.
- The quiz must handle malformed question JSON by falling back, not crashing.
- The gate must fail its own fixtures for the right reason; a check that cannot
  fail is worse than no check.
- Nothing may make a network request or depend on `file://` being served.
