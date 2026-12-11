# The LLM Field Guide

An interactive, plain-language course on how modern large language models
work - from tokens and embeddings to attention, training, sampling, context,
agents, limits, efficiency and safety. No PhD required.

![The guide's cover page](docs/screenshot.png)

## What this is

A static website with two entry points:

- **`index.html`** - the visual experience: a scene shell with a hash
  router. **All 13 scenes are built.** One idea at a time, one dominant
  interaction per scene, with the full explanation in each scene's
  fine-print dialog. Scenes load lazily (`js/scenes/<id>.js` +
  `css/scenes/<id>.css`); if a scene cannot load, the shell shows a
  fallback card linking to the matching chapter in the guide.
- **`guide.html`** - the preserved long read: the complete course as one
  document, with 13 chapters, a glossary, a 14-question quiz, a one-page
  summary and **seven hands-on demos** you can poke at in the browser: a
  tokenizer, an embedding map, an attention heatmap, a tiny training loop,
  a sampling playground, a KV-cache cost calculator and a quiz.

It is written for curious adults - designers, product people, writers,
engineers in other fields, students - who want the real mechanism, not a
mystical hand-wave. Every term is explained when it first appears, and the
[glossary](guide.html#glossary) covers the rest.

## Quick start

```sh
# no build step, no dependencies
start index.html          # Windows
open index.html           # macOS
# or serve it if you prefer
npx serve .
```

Opening `index.html` gives the scene shell; opening `guide.html` gives the
long read (also linked as "Current guide" from the shell). Both work from
`file://` and fully offline: no fonts, images, trackers or network calls.

## What's inside

One route per scene in the shell; the same ids are the chapter anchors in
`guide.html`.

| # | Scene (`#<id>`) | What it covers |
|---|---|---|
| 01 | The big picture (`#big-picture`) | Next-token prediction, the generation loop |
| 02 | Tokens (`#tokens`) | BPE, vocabularies, why spelling is hard |
| 03 | Embeddings (`#embeddings`) | Meaning as geometry, cosine similarity, positions |
| 04 | Attention (`#attention`) | Q/K/V, causal masks, multi-head, cost |
| 05 | The transformer block (`#transformer`) | Residual stream, MLP, normalization, depth |
| 06 | How models learn (`#training`) | Loss, gradient descent, scaling laws |
| 07 | Base to assistant (`#posttraining`) | SFT, RLHF/DPO, reasoning RL, distillation |
| 08 | Inference and sampling (`#inference`) | Logits, temperature, top-k/top-p, prefill/decode |
| 09 | Context and memory (`#context`) | Context windows, KV cache, long-context tricks |
| 10 | Using LLMs well (`#using`) | Prompting, RAG, tools, agents, guardrails |
| 11 | Where they fail (`#limits`) | Hallucination, staleness, evals, privacy |
| 12 | Speed and efficiency (`#efficiency`) | Quantization, MoE, batching, speculative decoding |
| 13 | Safety and alignment (`#safety`) | Prompt injection, jailbreaks, deployment hygiene |

Plus, in the guide: a **glossary**, a **14-question quiz** and a
**one-page summary**.

## Project layout

```
index.html                 scene shell + hash router (13 routes, lazy scenes)
guide.html                 the preserved long read (13 chapters + demos)
404.html
css/
  site.css                 shell tokens, sidebar, pager, dialogs
  styles.css               guide design system and shared components
  scenes/<id>.css          one stylesheet per scene, scoped to its scene
  demos/<name>.css         one stylesheet per guide demo
js/
  lib.js                   dependency-free shared helpers (UMD: browser + Node)
  site.js                  shell: router, lazy loader, availability manifest, theme
  app.js                   guide only: mounts demos, scrollspy, progress, glossary filter
  scenes/<id>.js           thirteen scene modules (LLMGuide.scenes.<id>)
  demos/<name>.js          seven guide demo modules (LLMGuide.demos.<name>)
tests/
  lib.test.js              29 unit tests for the shared library
tools/
  gate.mjs                 the merge gate (tests + shell/guide checks + privacy scan)
docs/
  architecture.md          how the shell, scenes, guide, demos and gate fit together
  screenshot.png
preview/                   night-lab prototype the scenes were promoted from
assets/
  social-card.png          social preview image
sitemap.xml                lists / and /guide.html
```

## Development

Requirements: **Node 20+** (only for the gate and tests; the site itself
needs nothing).

```sh
npm test                          # 29 unit tests for js/lib.js
node tools/gate.mjs               # the full gate -> RESULT PASS
node tools/gate.mjs --self-test   # 21 cases: prove the gate fails each for the right reason
```

`RESULT PASS` is the only merge signal. The gate runs the unit tests,
checks `index.html` (the shell: its 13 hash routes, lazy-loader
conventions, the availability manifest and any scene modules), checks
`guide.html` (duplicate ids, broken anchors, missing local assets,
demo wiring), and scans the tree for secrets and machine paths.

## Status

| Area | State |
|---|---|
| Scenes | 13 of 13 built, listed in the `AVAILABLE_SCENES` manifest in `js/site.js` |
| Guide | `guide.html` preserved: 13 chapters + glossary + quiz + summary |
| Demos | 7 in the guide (`js/demos/`), vanilla JS, no dependencies |
| Tests | 29 unit tests; gate self-test covers 21 failure/passing cases |
| CI | GitHub Actions runs the gate and its self-test on pushes to `main` and on every PR (`.github/workflows/ci.yml`) |
| Deploy | Static - open `index.html` or host the folder anywhere; deploying is owner-run |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md). The short
version: one issue, one branch, one PR, a `Demo:` line with the evidence, and
a green gate before merge.

## License

[MIT](LICENSE) - code and prose.
