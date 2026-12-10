# The LLM Field Guide

An interactive, plain-language course on how modern large language models
work - from tokens and embeddings to attention, training, sampling, context,
agents, limits, efficiency and safety. No PhD required.

![The guide's cover page](docs/screenshot.png)

## What this is

A single static website that teaches the mechanics of modern LLMs with
prose, diagrams and **seven hands-on demos** you can poke at in the browser:
a tokenizer, an embedding map, an attention heatmap, a tiny training loop,
a sampling playground, a KV-cache cost calculator and a quiz.

It is written for curious adults - designers, product people, writers,
engineers in other fields, students - who want the real mechanism, not a
mystical hand-wave. Every term is explained when it first appears, and the
[glossary](index.html#glossary) covers the rest.

## Quick start

```sh
# no build step, no dependencies
start index.html          # Windows
open index.html           # macOS
# or serve it if you prefer
npx serve .
```

It works fully offline: no fonts, images, trackers or network calls.

## What's inside

| # | Chapter | What it covers |
|---|---|---|
| 01 | The big picture | Next-token prediction, the generation loop |
| 02 | Tokens | BPE, vocabularies, why spelling is hard |
| 03 | Embeddings | Meaning as geometry, cosine similarity, positions |
| 04 | Attention | Q/K/V, causal masks, multi-head, cost |
| 05 | The transformer block | Residual stream, MLP, normalization, depth |
| 06 | How models learn | Loss, gradient descent, scaling laws |
| 07 | From base model to assistant | SFT, RLHF/DPO, reasoning RL, distillation |
| 08 | Inference and sampling | Logits, temperature, top-k/top-p, prefill/decode |
| 09 | Context and memory | Context windows, KV cache, long-context tricks |
| 10 | Using LLMs well | Prompting, RAG, tools, agents, guardrails |
| 11 | Where they fail | Hallucination, staleness, evals, privacy |
| 12 | Speed and efficiency | Quantization, MoE, batching, speculative decoding |
| 13 | Safety and alignment | Prompt injection, jailbreaks, deployment hygiene |

Plus a **glossary**, a **14-question quiz** and a **one-page summary**.

## Project layout

```
index.html                 the whole course (one page, anchor navigation)
css/
  styles.css               design system and shared components
  demos/                   one stylesheet per interactive demo
js/
  lib.js                   dependency-free shared helpers (UMD: browser + Node)
  app.js                   mounts demos, scrollspy, progress, glossary filter
  demos/                   seven self-contained demo modules
tests/
  lib.test.js              20 unit tests for the shared library
tools/
  gate.mjs                 the merge gate (tests + HTML checks + privacy scan)
docs/
  architecture.md          how the site, demos and gate fit together
  screenshot.png
```

## Development

Requirements: **Node 20+** (only for the gate and tests; the site itself
needs nothing).

```sh
npm test                    # unit tests for js/lib.js
node tools/gate.mjs         # the full gate -> RESULT PASS
node tools/gate.mjs --self-test   # prove the gate fails each case for the right reason
```

`RESULT PASS` is the only merge signal. The gate runs the unit tests, checks
`index.html` for duplicate ids, broken anchors, missing local assets and
demo-wiring mistakes, and scans the tree for secrets, machine paths and
private terms.

## Status

| Area | State |
|---|---|
| Content | 13 chapters + glossary + quiz + summary |
| Demos | 7 interactive, vanilla JS, no dependencies |
| Tests | 20 unit tests; gate self-test covers 8 failure modes |
| CI | GitHub Actions runs the gate on every push and PR |
| Deploy | Static - open `index.html` or host the folder anywhere |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md). The short
version: one issue, one branch, one PR, a `Demo:` line with the evidence, and
a green gate before merge.

## License

[MIT](LICENSE) - code and prose.
