/*
 * Scene 08 - Inference and sampling.
 *
 * Visual-first rebuild of the sampling playground: one fixed prompt, eight
 * candidate tokens, and bars for the final (filtered, renormalised)
 * probability of each. The candidate logits, presets and sampling maths
 * are the ones from js/demos/sampling.js, computed through the shared
 * helpers in js/lib.js (softmax, topK, topP, sampleIndex, mulberry32).
 * The full explanation lives in the fine-print dialog at the bottom.
 */
(function () {
  "use strict";
  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  var instanceCount = 0;

  /* Same invented candidates and presets as the old sampling demo. */
  var CANDIDATES = [
    { token: "mat", logit: 6.0 },
    { token: "floor", logit: 4.6 },
    { token: "sofa", logit: 4.2 },
    { token: "rug", logit: 3.8 },
    { token: "windowsill", logit: 2.9 },
    { token: "roof", logit: 2.2 },
    { token: "keyboard", logit: 1.4 },
    { token: "moon", logit: 0.2 }
  ];

  var PRESETS = {
    greedy: { temperature: 0.1, topK: 1, topP: 1.0 },
    balanced: { temperature: 1.0, topK: 8, topP: 1.0 },
    creative: { temperature: 1.4, topK: 5, topP: 0.9 }
  };

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pct(p) {
    var v = p * 100;
    if (p > 0 && v < 0.1) return "<0.1%";
    return v.toFixed(1) + "%";
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  window.LLMGuide.scenes.inference = function (root) {
    if (!root) return;
    var lib = window.LLMGuide.lib;
    if (!lib) {
      root.innerHTML =
        '<div class="inf-fallback"><h1>Inference and sampling</h1>' +
        "<p>The shared library (js/lib.js) did not load, so this scene cannot run.</p></div>";
      return;
    }

    instanceCount += 1;
    var uid = instanceCount;
    var ids = {
      temp: "inference-temp-" + uid,
      topk: "inference-topk-" + uid,
      topp: "inference-topp-" + uid,
      tempHint: "inference-temp-hint-" + uid,
      topkHint: "inference-topk-hint-" + uid,
      toppHint: "inference-topp-hint-" + uid,
      dialogTitle: "inference-dialog-title-" + uid
    };

    var state = {
      temperature: 1.0,
      topK: 8,
      topP: 1.0,
      seed: 20261209,
      rng: lib.mulberry32(20261209),
      generated: [],
      chosenIndex: -1,
      counts: null,
      countsStale: false,
      countsStaleReason: null
    };

    root.innerHTML = `
      <div class="inf-scene">
        <header class="inf-hero">
          <h1>One distribution, one draw.</h1>
          <p class="inf-lede">A model scores every token, then sampling turns those scores into a single choice &mdash; steer the scores and watch the odds change.</p>
        </header>
        <div class="inf-panel">
          <div class="inf-panel-bar">
            <p class="inf-prompt">
              <span class="inf-prompt-label">Prompt</span>
              <span class="inf-prompt-text">The cat sat on the <span class="inf-blank">?</span></span>
            </p>
            <span class="inf-panel-tag">8 candidate next tokens</span>
          </div>

          <div class="inf-main">
            <div class="inf-bars-wrap">
              <p class="inf-legend">
                <span class="inf-legend-item"><span class="inf-legend-swatch inf-legend-swatch--final" aria-hidden="true"></span>Final chance</span>
                <span class="inf-legend-item"><span class="inf-legend-swatch inf-legend-swatch--ghost" aria-hidden="true"></span>Chance before top-k / top-p cut it</span>
              </p>
              <p class="inf-summary" data-summary></p>
              <div class="inf-bars" data-bars></div>
            </div>

            <div class="inf-controls">
              <div class="inf-presets" role="group" aria-label="Sampling presets">
                <span class="inf-controls-label">Preset</span>
                <div class="inf-preset-row">
                  <button type="button" class="inf-preset" data-preset="greedy" aria-pressed="false">Greedy</button>
                  <button type="button" class="inf-preset" data-preset="balanced" aria-pressed="true">Balanced</button>
                  <button type="button" class="inf-preset" data-preset="creative" aria-pressed="false">Creative</button>
                </div>
              </div>

              <div class="inf-range">
                <div class="inf-range-head">
                  <label for="${ids.temp}">Temperature</label>
                  <output data-out="temperature" for="${ids.temp}">1.0&times;</output>
                </div>
                <p class="inf-range-hint" id="${ids.tempHint}">Below 1 sharpens &middot; above 1 flattens</p>
                <input id="${ids.temp}" type="range" min="0.1" max="2" step="0.1" value="1.0" aria-describedby="${ids.tempHint}">
              </div>

              <div class="inf-range">
                <div class="inf-range-head">
                  <label for="${ids.topk}">Top-k</label>
                  <output data-out="topK" for="${ids.topk}">8 (off)</output>
                </div>
                <p class="inf-range-hint" id="${ids.topkHint}">Keep only the k best tokens</p>
                <input id="${ids.topk}" type="range" min="1" max="8" step="1" value="8" aria-describedby="${ids.topkHint}">
              </div>

              <div class="inf-range">
                <div class="inf-range-head">
                  <label for="${ids.topp}">Top-p</label>
                  <output data-out="topP" for="${ids.topp}">1.00 (off)</output>
                </div>
                <p class="inf-range-hint" id="${ids.toppHint}">Keep the smallest set adding up to p</p>
                <input id="${ids.topp}" type="range" min="0.05" max="1" step="0.05" value="1.0" aria-describedby="${ids.toppHint}">
              </div>

              <div class="inf-seed-row">
                <span class="inf-seed-chip" data-seed-chip>Seed 20261209</span>
                <button type="button" class="inf-btn inf-btn--small" data-action="reseed">Reseed &#8635;</button>
                <span class="inf-seed-note" data-reseed-note>Repeatable for a given seed.</span>
              </div>
            </div>
          </div>

          <div class="inf-actions">
            <div class="inf-actions-left">
              <div class="inf-btn-row">
                <button type="button" class="inf-btn inf-btn--primary" data-action="sample">Sample token</button>
                <button type="button" class="inf-btn" data-action="draw100">Draw 100</button>
                <button type="button" class="inf-btn inf-btn--small" data-action="clear">Clear</button>
              </div>
              <p class="inf-chosen">
                <span class="inf-chosen-label">Last draw</span>
                <strong class="inf-chosen-token" data-chosen-token>&mdash;</strong>
                <span class="inf-chosen-detail" data-chosen-detail>Press &ldquo;Sample token&rdquo; to make one weighted draw.</span>
              </p>
              <p class="inf-sr-only" data-sample-status role="status" aria-live="polite"></p>
            </div>
            <div class="inf-log-wrap">
              <span class="inf-controls-label" id="inference-log-label-${uid}">Draw log</span>
              <p class="inf-log" data-log aria-labelledby="inference-log-label-${uid}"></p>
              <p class="inf-log-note">Each press is an independent draw from the same prompt. A real model would append the token and rescore the longer prompt for the next one.</p>
            </div>
          </div>

          <div class="inf-compare">
            <div class="inf-compare-head">
              <h2 class="inf-compare-title">Theory vs. 100 draws</h2>
              <p class="inf-draw-status" data-draw-status>No 100-draw experiment yet. Press &ldquo;Draw 100&rdquo;.</p>
              <p class="inf-sr-only" data-draw100-status role="status" aria-live="polite"></p>
            </div>
            <div class="inf-compare-grid">
              <div class="inf-compare-panel">
                <h3 class="inf-compare-panel-title">Theoretical &mdash; final probabilities</h3>
                <div data-theoretical></div>
              </div>
              <div class="inf-compare-panel">
                <h3 class="inf-compare-panel-title">Observed &mdash; counts in 100 draws</h3>
                <div data-observed></div>
              </div>
            </div>
          </div>
        </div>

        <div class="inf-meta">
          <p class="inf-caption">
            Candidates and logits are invented for teaching &mdash; the arithmetic is the real thing.
            A real model scores every token in its vocabulary (often ~100k), not just these eight.
          </p>
          <button type="button" class="inf-fineprint-btn" data-open-fineprint aria-haspopup="dialog">
            The fine print <span class="inf-fineprint-mark" aria-hidden="true">+</span>
          </button>
        </div>

        <dialog class="inf-dialog" data-fineprint aria-labelledby="${ids.dialogTitle}">
          <div class="inf-sheet-head">
            <p class="inf-sheet-kicker">[08] Inference and sampling / The fine print</p>
            <button type="button" class="inf-sheet-close" data-close-fineprint aria-label="Close the fine print">
              Close <span aria-hidden="true">&times;</span>
            </button>
          </div>
          <div class="inf-sheet-scroll" tabindex="0" aria-label="Fine print text">
            <h2 id="${ids.dialogTitle}">From scores to one token.</h2>
            <p class="inf-sheet-lede">
              The scene steers one distribution. Here is the full mechanism &mdash; and what the toy leaves out.
            </p>

            <section class="inf-deep-section">
              <h3><span>[01]</span> Logits and softmax</h3>
              <p>
                The final layer projects the last token&rsquo;s vector onto the whole vocabulary,
                producing <strong>logits</strong> &mdash; one raw score per token, maybe 100,000 numbers.
                A logit is not a probability: it can be negative and the values do not sum to anything in particular.
                <strong>Softmax</strong> turns them into a probability distribution that sums to 100%.
                Dividing each logit by <strong>temperature</strong> before softmax reshapes that distribution:
                below 1 sharpens it toward the favourite, above 1 flattens it and gives long shots a real chance.
                Real systems treat temperature 0 as a standard greedy setting &mdash; always take the most
                likely token &mdash; not as an invalid value. This scene clamps its temperature slider at 0.1
                so the softmax arithmetic stays defined; that clamp is a toy/UI constraint, not a law of sampling.
              </p>
              <p>
                The probability of a token is the model&rsquo;s estimate of what comes next in text like this &mdash;
                <em>not</em> its confidence that the sentence is true. A fluent falsehood can be sampled with the same ease as a fact.
              </p>
            </section>

            <section class="inf-deep-section">
              <h3><span>[02]</span> Greedy, top-k and top-p</h3>
              <p>
                <strong>Greedy decoding</strong> always takes the highest-probability token. It is deterministic and
                often repetitive, and the default for extraction tasks. <strong>Top-k</strong> keeps only the k best
                tokens and cuts the rest. <strong>Top-p</strong> (nucleus sampling) keeps the smallest set of best tokens
                whose probabilities add up to at least p, then cuts the rest &mdash; so the cutoff adapts to how confident the model is.
                Top-k&nbsp;=&nbsp;1 with any temperature ends up greedy. After filtering, the survivors are
                <strong>renormalised</strong>: rescaled so their shares add back up to 100%, and the draw is made in proportion to those final shares.
                That rescaling is why a survivor&rsquo;s bar grows when its neighbours are cut &mdash; watch the outlined &ldquo;before&rdquo; bar in the scene.
                Providers also offer repetition penalties, seeds and stop sequences &mdash; the rest of the dials that make generation controllable.
              </p>
            </section>

            <section class="inf-deep-section">
              <h3><span>[03]</span> One draw, then the next</h3>
              <p>
                Sampling is a weighted random draw: a token with 62% gets picked about 62 times in 100 identical draws.
                One draw is noisy; the Draw 100 experiment shows the expected small gap between theory and practice &mdash;
                that gap is normal randomness, not a bug. In this scene the draws are <strong>repeatable for a given seed</strong>,
                so you can compare settings fairly, and Reseed moves to a fresh sequence. In a real model the prompt would
                grow by the chosen token and be rescored for the next position; here the same prompt is replayed so the sampling step stays isolated.
              </p>
            </section>

            <section class="inf-deep-section">
              <h3><span>[04]</span> Prefill, decode and cost</h3>
              <p>
                Serving a model has two phases. <strong>Prefill</strong> processes the whole prompt in parallel &mdash; fast,
                compute-heavy, and dominated by attention over the input. <strong>Decode</strong> generates one token at a time,
                autoregressively &mdash; memory-heavy and much slower per token, because each step needs the keys and values of
                everything before it. That is what the <strong>KV cache</strong> stores, and why output tokens are usually
                priced higher than input tokens. If the beginning of a prompt is identical across calls, providers can also
                cache the prefill work and reuse it, which cuts cost and latency. Many products additionally constrain the
                output format &mdash; JSON schemas, grammars, tool-call syntax &mdash; by masking out tokens that would violate
                the structure. That is <strong>constrained decoding</strong>, and it is why &ldquo;output valid JSON&rdquo; works
                far more reliably than asking politely.
              </p>
            </section>

            <section class="inf-deep-section">
              <h3><span>[05]</span> What this scene simplifies</h3>
              <p>
                Only 8 of roughly 100,000 vocabulary tokens are shown, with invented logits for a fixed prompt.
                The filtering order here &mdash; temperature through softmax, then top-k, then top-p &mdash; is a common one,
                but providers vary in order and defaults. Bars are drawn from the softmax probabilities at the current
                temperature, so the outlined &ldquo;before&rdquo; length already includes temperature. Percentages are rounded
                to one decimal for display; the underlying probabilities always renormalise to exactly 100%.
              </p>
            </section>

            <p class="inf-deep-key">
              <span class="inf-deep-key-label">Key idea</span>
              A model never picks a word directly. It scores every token, turns scores into chances,
              optionally cuts the long shots, rescales the survivors to 100%, and then rolls weighted dice.
              Temperature, top-k and top-p are just different ways of loading those dice.
            </p>
          </div>
        </dialog>
      </div>
    `;

    var el = {
      outTemp: root.querySelector('[data-out="temperature"]'),
      outTopK: root.querySelector('[data-out="topK"]'),
      outTopP: root.querySelector('[data-out="topP"]'),
      temp: root.querySelector("#" + ids.temp),
      topK: root.querySelector("#" + ids.topk),
      topP: root.querySelector("#" + ids.topp),
      bars: root.querySelector("[data-bars]"),
      summary: root.querySelector("[data-summary]"),
      chosenToken: root.querySelector("[data-chosen-token]"),
      chosenDetail: root.querySelector("[data-chosen-detail]"),
      log: root.querySelector("[data-log]"),
      theoretical: root.querySelector("[data-theoretical]"),
      observed: root.querySelector("[data-observed]"),
      drawStatus: root.querySelector("[data-draw-status]"),
      sampleStatus: root.querySelector("[data-sample-status]"),
      draw100Status: root.querySelector("[data-draw100-status]"),
      seedChip: root.querySelector("[data-seed-chip]"),
      reseedNote: root.querySelector("[data-reseed-note]"),
      presetBtns: root.querySelectorAll("[data-preset]"),
      dialog: root.querySelector("[data-fineprint]"),
      openBtn: root.querySelector("[data-open-fineprint]"),
      closeBtn: root.querySelector("[data-close-fineprint]")
    };

    function computePipeline() {
      var temperature = clamp(state.temperature, 0.1, 2.0);
      var logits = CANDIDATES.map(function (c) { return c.logit; });
      var probsTemp = lib.softmax(logits, temperature);
      var afterK = lib.topK(probsTemp, state.topK);
      var finalProbs = lib.topP(afterK, state.topP);

      var keptMass = 0;
      var survivors = 0;
      for (var i = 0; i < finalProbs.length; i++) {
        if (finalProbs[i] > 0) {
          keptMass += probsTemp[i];
          survivors += 1;
        }
      }
      return {
        temperature: temperature,
        probsTemp: probsTemp,
        afterK: afterK,
        finalProbs: finalProbs,
        keptMass: keptMass,
        survivors: survivors
      };
    }

    function barRow(candidate, i, c, opts) {
      var finalP = c.finalProbs[i];
      var beforeP = c.probsTemp[i];
      var isCut = finalP === 0;
      var isChosen = opts.chosenIndex === i;
      var classes = "inf-row" + (opts.large ? " inf-row--large" : "");
      if (isCut) classes += " is-cut";
      if (isChosen) classes += " is-chosen";

      var tag = "";
      if (isChosen) tag = '<span class="inf-row-tag inf-row-tag--chosen">chosen</span>';
      else if (isCut) {
        var by = c.afterK[i] > 0 ? "cut by top-p" : "cut by top-k";
        tag = '<span class="inf-row-tag">' + by + "</span>";
      }

      var beforeText =
        Math.abs(beforeP - finalP) > 0.0005
          ? '<span class="inf-row-before">before ' + pct(beforeP) + "</span>"
          : "";

      return (
        '<div class="' + classes + '">' +
          '<span class="inf-row-token">' + escapeHtml(candidate.token) + tag + "</span>" +
          '<span class="inf-track" aria-hidden="true">' +
            '<span class="inf-bar-ghost" style="width:' + clamp(beforeP * 100, 0, 100).toFixed(1) + '%"></span>' +
            '<span class="inf-bar" style="width:' + clamp(finalP * 100, 0, 100).toFixed(1) + '%"></span>' +
          "</span>" +
          '<span class="inf-row-value"><span class="inf-row-pct">' + pct(finalP) + "</span>" + beforeText + "</span>" +
        "</div>"
      );
    }

    function renderBars(c) {
      el.bars.innerHTML = CANDIDATES.map(function (cand, i) {
        return barRow(cand, i, c, { chosenIndex: state.chosenIndex, large: false });
      }).join("");
    }

    function renderSummary(c) {
      var bestIdx = lib.argmax(c.finalProbs);
      var best = CANDIDATES[bestIdx].token;
      var text;
      if (c.survivors === 1) {
        /* A single survivor is only greedy decoding when top-k itself keeps
           one token; top-p can also cut the field down to a single token. */
        text =
          "Only \u201c" + best + "\u201d survives, rescaled to 100% \u2014 every draw picks it. " +
          (state.topK === 1
            ? "That is greedy decoding."
            : "The filters left a single survivor.");
      } else if (c.survivors === CANDIDATES.length) {
        text =
          "All 8 survive \u2014 nothing is cut, so no rescaling: the final bars are the softmax bars. Most likely: \u201c" +
          best + "\u201d at " + pct(c.finalProbs[bestIdx]) + ".";
      } else {
        text =
          c.survivors + " of 8 survive. The cut tokens held " + pct(1 - c.keptMass) +
          " before filtering; the survivors are rescaled from " + pct(c.keptMass) +
          " to share 100%. Most likely: \u201c" + best + "\u201d at " + pct(c.finalProbs[bestIdx]) + ".";
      }
      if (c.temperature < 1 && c.survivors > 1) text += " Temperature " + c.temperature.toFixed(1) + " sharpens the bars.";
      else if (c.temperature > 1 && c.survivors > 1) text += " Temperature " + c.temperature.toFixed(1) + " flattens the bars.";
      el.summary.textContent = text;
    }

    function renderChosen(c) {
      if (state.chosenIndex >= 0) {
        el.chosenToken.textContent = CANDIDATES[state.chosenIndex].token;
        el.chosenDetail.textContent =
          pct(c.finalProbs[state.chosenIndex]) + " chance on each draw with the current settings.";
      } else {
        el.chosenToken.textContent = "\u2014";
        el.chosenDetail.textContent = "Press \u201cSample token\u201d to make one weighted draw.";
      }
    }

    function renderLog() {
      var html = '<span class="inf-log-prompt">The cat sat on the</span>';
      if (state.generated.length === 0) {
        html += ' <span class="inf-log-empty">\u2026nothing sampled yet</span>';
      } else {
        html += state.generated.map(function (t) {
          return ' <span class="inf-chip">' + escapeHtml(t) + "</span>";
        }).join("");
      }
      el.log.innerHTML = html;
    }

    function renderTheoretical(c) {
      el.theoretical.innerHTML = CANDIDATES.map(function (cand, i) {
        return barRow(cand, i, c, { chosenIndex: -1, large: true });
      }).join("");
    }

    function renderObserved(c) {
      if (!state.counts) {
        el.observed.innerHTML =
          '<p class="inf-compare-empty">No counts yet &mdash; the bars on the left are the theory. Draw 100 to get the practice.</p>';
        return;
      }
      var staleNote = "";
      if (state.countsStale) {
        staleNote =
          state.countsStaleReason === "seed"
            ? '<p class="inf-stale">These draws are from the previous seed &mdash; draw 100 again with the current seed for a fair comparison.</p>'
            : '<p class="inf-stale">Settings changed since these draws &mdash; draw 100 again for a fair comparison.</p>';
      }
      var rows = CANDIDATES.map(function (cand, i) {
        var count = state.counts[i];
        var theory = c.finalProbs[i];
        return (
          '<div class="inf-row inf-row--large' + (count === 0 ? " is-cut" : "") + '">' +
            '<span class="inf-row-token">' + escapeHtml(cand.token) + "</span>" +
            '<span class="inf-track inf-track--observed" aria-hidden="true">' +
              '<span class="inf-bar inf-bar--observed" style="width:' + clamp(count, 0, 100) + '%"></span>' +
            "</span>" +
            '<span class="inf-row-value"><span class="inf-row-pct">' + count + "</span>" +
              '<span class="inf-row-before">theory ' + pct(theory) + "</span></span>" +
          "</div>"
        );
      }).join("");
      el.observed.innerHTML = staleNote + rows;
    }

    function renderDrawStatus(c) {
      if (!state.counts) {
        el.drawStatus.textContent = "No 100-draw experiment yet. Press \u201cDraw 100\u201d.";
        return;
      }
      var bestIdx = lib.argmax(state.counts);
      var text =
        "Drew 100: \u201c" + CANDIDATES[bestIdx].token + "\u201d came up " + state.counts[bestIdx] +
        " times (theory: " + pct(c.finalProbs[bestIdx]) + "). Counts near the percentages are expected; exact matches are luck.";
      if (state.countsStale) {
        text +=
          state.countsStaleReason === "seed"
            ? " These draws used the previous seed \u2014 draw 100 again to compare with the current seed."
            : " Settings have changed since \u2014 draw 100 again to compare fairly.";
      }
      el.drawStatus.textContent = text;
    }

    function activePreset() {
      var names = ["greedy", "balanced", "creative"];
      for (var i = 0; i < names.length; i++) {
        var p = PRESETS[names[i]];
        if (state.temperature === p.temperature && state.topK === p.topK && state.topP === p.topP) {
          return names[i];
        }
      }
      return null;
    }

    function renderControls() {
      el.outTemp.textContent = state.temperature.toFixed(1) + "\u00d7";
      el.outTopK.textContent = state.topK >= CANDIDATES.length ? state.topK + " (off)" : String(state.topK);
      el.outTopP.textContent = state.topP >= 1 ? "1.00 (off)" : state.topP.toFixed(2);
      el.seedChip.textContent = "Seed " + state.seed;
      var active = activePreset();
      Array.prototype.forEach.call(el.presetBtns, function (btn) {
        btn.setAttribute("aria-pressed", btn.getAttribute("data-preset") === active ? "true" : "false");
      });
    }

    function renderAll() {
      var c = computePipeline();
      renderControls();
      renderBars(c);
      renderSummary(c);
      renderChosen(c);
      renderLog();
      renderTheoretical(c);
      renderObserved(c);
      renderDrawStatus(c);
      return c;
    }

    function onSettingsChanged() {
      var wasStale = state.countsStale;
      state.chosenIndex = -1;
      if (state.counts) {
        state.countsStale = true;
        state.countsStaleReason = "settings";
      }
      renderAll();
      /* Announce the moment Draw-100 counts go stale (once per stale
         episode, not on every slider tick): the visible draw status
         and stale note are not live regions. */
      if (state.counts && state.countsStale && !wasStale && el.draw100Status) {
        el.draw100Status.textContent = el.drawStatus.textContent;
      }
    }

    [el.temp, el.topK, el.topP].forEach(function (input) {
      input.addEventListener("input", function () {
        state.temperature = clamp(parseFloat(el.temp.value), 0.1, 2.0);
        state.topK = clamp(parseInt(el.topK.value, 10) || 1, 1, CANDIDATES.length);
        state.topP = clamp(parseFloat(el.topP.value), 0.05, 1.0);
        el.temp.value = String(state.temperature);
        el.topK.value = String(state.topK);
        el.topP.value = String(state.topP);
        onSettingsChanged();
      });
    });

    Array.prototype.forEach.call(el.presetBtns, function (btn) {
      btn.addEventListener("click", function () {
        var p = PRESETS[btn.getAttribute("data-preset")];
        if (!p) return;
        state.temperature = clamp(p.temperature, 0.1, 2.0);
        state.topK = clamp(p.topK, 1, CANDIDATES.length);
        state.topP = clamp(p.topP, 0.05, 1.0);
        el.temp.value = String(state.temperature);
        el.topK.value = String(state.topK);
        el.topP.value = String(state.topP);
        onSettingsChanged();
      });
    });

    var sampleBtn = root.querySelector('[data-action="sample"]');
    var draw100Btn = root.querySelector('[data-action="draw100"]');
    var clearBtn = root.querySelector('[data-action="clear"]');
    var reseedBtn = root.querySelector('[data-action="reseed"]');

    sampleBtn.addEventListener("click", function () {
      var c = computePipeline();
      var idx = lib.sampleIndex(c.finalProbs, state.rng);
      state.chosenIndex = idx;
      state.generated.push(CANDIDATES[idx].token);
      if (state.generated.length > 12) state.generated.shift();
      renderAll();
      /* Announce only here, on the draw itself — renderAll also rewrites the
         visible Last draw text on every settings change, which must stay
         silent. The draw number keeps repeated identical draws announceable. */
      if (el.sampleStatus) {
        el.sampleStatus.textContent =
          "Draw " + state.generated.length + ": sampled \u201c" + CANDIDATES[idx].token + "\u201d, " +
          pct(c.finalProbs[idx]) + " chance per draw.";
      }
    });

    draw100Btn.addEventListener("click", function () {
      var c = computePipeline();
      var counts = CANDIDATES.map(function () { return 0; });
      for (var n = 0; n < 100; n++) {
        counts[lib.sampleIndex(c.finalProbs, state.rng)] += 1;
      }
      state.counts = counts;
      state.countsStale = false;
      state.countsStaleReason = null;
      renderAll();
      if (el.draw100Status) el.draw100Status.textContent = el.drawStatus.textContent;
    });

    clearBtn.addEventListener("click", function () {
      state.generated = [];
      state.chosenIndex = -1;
      state.counts = null;
      state.countsStale = false;
      state.countsStaleReason = null;
      renderAll();
      if (el.sampleStatus) el.sampleStatus.textContent = "";
      if (el.draw100Status) el.draw100Status.textContent = "";
    });

    reseedBtn.addEventListener("click", function () {
      var wasStale = state.countsStale;
      state.seed = (state.seed + 7919) >>> 0;
      state.rng = lib.mulberry32(state.seed);
      el.reseedNote.textContent = "Reseeded to " + state.seed + " \u2014 log and last draw cleared.";
      /* Draws shown so far belong to the previous seed, so clear the log and
         last choice rather than let them pass for current-seed draws.
         Existing Draw-100 counts are kept but marked stale (previous seed). */
      state.generated = [];
      state.chosenIndex = -1;
      if (state.counts) {
        state.countsStale = true;
        state.countsStaleReason = "seed";
      }
      renderAll();
      if (state.counts && state.countsStale && !wasStale && el.draw100Status) {
        el.draw100Status.textContent = el.drawStatus.textContent;
      }
      if (el.sampleStatus) el.sampleStatus.textContent = "";
    });

    /* Fine-print dialog: Escape and backdrop close natively with showModal;
       focus returns to the opener either way. */
    var lastFocus = null;

    function returnFocus() {
      if (lastFocus && root.contains(lastFocus) && typeof lastFocus.focus === "function") {
        lastFocus.focus();
      }
      lastFocus = null;
    }

    function closeDialog() {
      if (!el.dialog) return;
      if (el.dialog.open) {
        if (typeof el.dialog.close === "function") el.dialog.close();
        else {
          el.dialog.removeAttribute("open");
          returnFocus();
        }
      }
    }

    if (el.openBtn && el.dialog) {
      el.openBtn.addEventListener("click", function () {
        /* Pass the trigger explicitly: some browsers do not focus a clicked
           button, so document.activeElement can be <body> here. */
        lastFocus = el.openBtn;
        if (typeof el.dialog.showModal === "function") {
          if (!el.dialog.open) el.dialog.showModal();
        } else {
          el.dialog.setAttribute("open", "");
          if (el.closeBtn) el.closeBtn.focus();
        }
      });

      el.dialog.addEventListener("close", returnFocus);
      el.dialog.addEventListener("click", function (event) {
        if (event.target === el.dialog) closeDialog();
      });
      if (typeof el.dialog.showModal !== "function") {
        el.dialog.addEventListener("keydown", function (event) {
          if (event.key === "Escape") {
            event.preventDefault();
            closeDialog();
          }
        });
      }
    }

    if (el.closeBtn && el.dialog) {
      el.closeBtn.addEventListener("click", closeDialog);
    }

    renderAll();
  };
})();
