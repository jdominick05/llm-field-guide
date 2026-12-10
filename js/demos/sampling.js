(function () {
  "use strict";
  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.demos = window.LLMGuide.demos || {};

  var instanceCount = 0;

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

  window.LLMGuide.demos.sampling = function (root) {
    if (!root) return;
    var lib = window.LLMGuide.lib;
    if (!lib) {
      root.innerHTML =
        '<div class="demo-head"><span class="demo-title">Sampling</span></div>' +
        '<div class="demo-body"><p class="demo-note">The shared helpers (js/lib.js) did not load, so this demo cannot run.</p></div>';
      return;
    }

    instanceCount += 1;
    var uid = instanceCount;
    var ids = {
      temp: "sampling-temp-" + uid,
      topk: "sampling-topk-" + uid,
      topp: "sampling-topp-" + uid,
      pipeline: "sampling-pipeline-" + uid,
      summary: "sampling-summary-" + uid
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
      preset: "balanced"
    };

    root.innerHTML = `
      <div class="demo-head">
        <span class="demo-title">Sampling — turning scores into one choice</span>
        <span class="demo-tag">Interactive</span>
      </div>
      <div class="demo-body s-body">
        <p class="s-intro">
          A model does not pick the next word directly. For the prompt below it gives every
          possible token a <strong>logit</strong> — a raw score, not yet a probability.
          Temperature, top-k and top-p reshape those scores, and then a weighted random draw
          picks one token. Move the sliders and watch each step.
        </p>

        <div class="s-prompt" aria-label="Fixed prompt">
          <span class="s-prompt-label">Prompt</span>
          <span class="s-prompt-text">&ldquo;The cat sat on the <span class="s-blank">?</span>&rdquo;</span>
          <span class="s-prompt-note">8 candidate next tokens, scored once. This demo replays the same prompt so you can isolate the sampling step.</span>
        </div>

        <section class="s-panel s-controls" aria-label="Sampling controls">
          <div class="s-presets" role="group" aria-label="Sampling presets">
            <span class="s-control-label" id="${ids.temp}-preset-label">Try a preset:</span>
            <button type="button" class="btn btn--ghost s-preset-btn" data-preset="greedy" aria-pressed="false">Greedy</button>
            <button type="button" class="btn btn--ghost s-preset-btn" data-preset="balanced" aria-pressed="true">Balanced</button>
            <button type="button" class="btn btn--ghost s-preset-btn" data-preset="creative" aria-pressed="false">Creative</button>
          </div>

          <div class="range-row">
            <label for="${ids.temp}">Temperature
              <span class="s-hint">Below 1 sharpens &middot; above 1 flattens</span>
            </label>
            <input id="${ids.temp}" type="range" min="0.1" max="2.0" step="0.1" value="1.0" />
            <output data-out="temperature" for="${ids.temp}">1.0&times;</output>
          </div>
          <div class="range-row">
            <label for="${ids.topk}">Top-k
              <span class="s-hint">Keep only the k best tokens</span>
            </label>
            <input id="${ids.topk}" type="range" min="1" max="8" step="1" value="8" />
            <output data-out="topK" for="${ids.topk}">8 (off)</output>
          </div>
          <div class="range-row">
            <label for="${ids.topp}">Top-p
              <span class="s-hint">Keep the smallest set adding up to p</span>
            </label>
            <input id="${ids.topp}" type="range" min="0.05" max="1.0" step="0.05" value="1.0" />
            <output data-out="topP" for="${ids.topp}">1.00 (off)</output>
          </div>

          <div class="s-seed-row">
            <span class="chip" data-seed-chip aria-label="Current random seed">Seed 20261209</span>
            <button type="button" class="btn btn--ghost" data-action="reseed">Reseed &#8635;</button>
            <span class="s-seed-note" data-reseed-note>Draws are repeatable for a given seed.</span>
          </div>
        </section>

        <h3 class="s-section-title">Follow the tokens through the pipeline</h3>
        <div class="s-pipeline-scroll" tabindex="0" aria-label="Sampling pipeline. Scroll horizontally to see every stage.">
          <div class="s-pipeline" id="${ids.pipeline}" data-pipeline></div>
        </div>
        <p class="s-summary" id="${ids.summary}" data-summary></p>

        <section class="s-panel s-actions" aria-label="Sampling actions">
          <div class="s-actions-left">
            <div class="btn-row">
              <button type="button" class="btn btn--primary s-sample-btn" data-action="sample">Sample token</button>
              <button type="button" class="btn" data-action="draw100">Draw 100 samples</button>
              <button type="button" class="btn btn--ghost" data-action="clear">Clear</button>
            </div>
            <div class="s-chosen" aria-live="polite">
              <span class="s-chosen-label">Chosen token</span>
              <strong class="s-chosen-token" data-chosen-token>&mdash;</strong>
              <span class="s-chosen-detail" data-chosen-detail>Press &ldquo;Sample token&rdquo; to make one weighted draw from the final distribution.</span>
            </div>
          </div>
          <div class="s-generated-wrap">
            <span class="s-control-label">Your draws, lined up</span>
            <p class="s-generated-line" data-generated aria-label="Generated tokens so far"></p>
            <p class="s-generated-note">Each Sample press is an independent draw from the same prompt, kept here as a log (last 12). In a real model the prompt would grow by that token and be rescored.</p>
          </div>
        </section>

        <h3 class="s-section-title">Probability vs. what actually happens</h3>
        <p class="s-compare-intro">
          One draw is noisy. Draw 100 and compare the counts with the theoretical percentages:
          they should be close, but rarely exact &mdash; that gap is normal randomness, not a bug.
        </p>
        <div class="grid-2 s-compare">
          <div class="s-panel">
            <h4 class="s-panel-title">Theoretical &mdash; final probabilities</h4>
            <div data-theoretical></div>
          </div>
          <div class="s-panel">
            <h4 class="s-panel-title">Observed &mdash; counts in 100 draws</h4>
            <div data-histogram></div>
            <p class="s-draw-status" data-draw-status aria-live="polite">No 100-draw experiment yet. Press &ldquo;Draw 100 samples&rdquo;.</p>
          </div>
        </div>

        <ul class="s-notes">
          <li><strong>Temperature</strong> divides the logits before softmax turns them into probabilities. Below 1 (e.g. 0.3) the best token hogs almost all the probability &mdash; more predictable. Above 1 (e.g. 1.5) the bars flatten &mdash; long shots get a real chance, so text is more surprising. Real systems allow temperature&nbsp;0 as greedy decoding &mdash; always take the top token. This demo clamps temperature at 0.1 so the softmax arithmetic stays defined; that clamp is a toy/UI constraint, not a law of sampling.</li>
          <li><strong>Top-k</strong> simply keeps the k highest tokens and cuts the rest. Top-k&nbsp;=&nbsp;1 leaves a single survivor.</li>
          <li><strong>Top-p</strong> (also called nucleus sampling) keeps the smallest set of best tokens whose probabilities add up to at least p, then cuts the rest. A small p can leave just one token.</li>
          <li><strong>Greedy decoding</strong> means always taking the single best token &mdash; top-k&nbsp;=&nbsp;1 with any temperature ends up there. It is deterministic, but can fall into dull repetition.</li>
          <li>After filtering, the surviving bars are <strong>renormalised</strong> &mdash; rescaled so they share 100% &mdash; and the sample is drawn in proportion to those final bars.</li>
        </ul>
        <p class="demo-note">Candidates and logits are invented for teaching. The arithmetic (softmax, top-k, top-p, weighted draw) is the real thing.</p>
      </div>
    `;

    var el = {
      temp: root.querySelector("#" + ids.temp),
      topK: root.querySelector("#" + ids.topk),
      topP: root.querySelector("#" + ids.topp),
      outTemp: root.querySelector('[data-out="temperature"]'),
      outTopK: root.querySelector('[data-out="topK"]'),
      outTopP: root.querySelector('[data-out="topP"]'),
      pipeline: root.querySelector("[data-pipeline]"),
      summary: root.querySelector("[data-summary]"),
      chosenToken: root.querySelector("[data-chosen-token]"),
      chosenDetail: root.querySelector("[data-chosen-detail]"),
      generated: root.querySelector("[data-generated]"),
      theoretical: root.querySelector("[data-theoretical]"),
      histogram: root.querySelector("[data-histogram]"),
      drawStatus: root.querySelector("[data-draw-status]"),
      seedChip: root.querySelector("[data-seed-chip]"),
      reseedNote: root.querySelector("[data-reseed-note]"),
      presetBtns: root.querySelectorAll("[data-preset]")
    };

    function computePipeline() {
      var temperature = clamp(state.temperature, 0.1, 2.0);
      var logits = CANDIDATES.map(function (c) { return c.logit; });
      var probsTemp = lib.softmax(logits, temperature);

      /* Use the library's renormalising filters to decide which tokens survive,
         then show the pre-rescale mass for the two filter stages so learners can
         see how much probability was cut before the final renormalisation. */
      var afterK = lib.topK(probsTemp, state.topK);
      var afterP = lib.topP(afterK, state.topP);

      var rawK = probsTemp.map(function (p, i) { return afterK[i] > 0 ? p : 0; });
      var renormK = afterK; // survivors rescaled to 100%
      var rawP = probsTemp.map(function (p, i) { return afterP[i] > 0 ? p : 0; });
      var finalProbs = afterP; // already renormalised by topP; rescales again identically

      var massK = rawK.reduce(function (a, b) { return a + b; }, 0);
      var massPofK = renormK.reduce(function (acc, p, i) {
        return afterP[i] > 0 ? acc + p : acc;
      }, 0);

      return {
        temperature: temperature,
        logits: logits,
        probsTemp: probsTemp,
        rawK: rawK,
        rawP: rawP,
        finalProbs: finalProbs,
        massK: massK,
        massPofK: massPofK
      };
    }

    function barRow(row, large) {
      var classes = "s-row" + (large ? " s-row--large" : "");
      if (row.cut) classes += " is-cut";
      if (row.chosen) classes += " is-chosen";
      var chosenTag = row.chosen ? ' <span class="s-chosen-tag">chosen</span>' : "";
      return (
        '<div class="' + classes + '">' +
          '<span class="s-token">' + escapeHtml(row.token) + chosenTag + "</span>" +
          '<span class="s-track" aria-hidden="true"><span class="s-bar s-bar--' + row.tone + '" style="width:' +
            clamp(row.width, 0, 100).toFixed(1) + '%"></span></span>' +
          '<span class="s-value">' + escapeHtml(row.value) + "</span>" +
        "</div>"
      );
    }

    function rowsFor(values, formatValue, widthFor, tone, chosenIndex) {
      return CANDIDATES.map(function (c, i) {
        return {
          token: c.token,
          value: formatValue(values[i], i),
          width: widthFor(values[i], i),
          cut: values[i] === 0,
          chosen: chosenIndex === i,
          tone: tone
        };
      });
    }

    function stageHtml(title, desc, rows) {
      return (
        '<section class="s-stage" aria-label="' + escapeHtml(title) + '">' +
          '<h4 class="s-stage-title">' + escapeHtml(title) + "</h4>" +
          '<p class="s-stage-desc">' + escapeHtml(desc) + "</p>" +
          '<div class="s-rows">' + rows.map(function (r) { return barRow(r, false); }).join("") + "</div>" +
        "</section>"
      );
    }

    function renderPipeline(c) {
      var maxLogit = Math.max.apply(null, c.logits);
      var topkOff = state.topK >= CANDIDATES.length;
      var toppOff = state.topP >= 1;

      var stages = [
        stageHtml(
          "1 · Logits",
          "Raw scores — not probabilities yet",
          rowsFor(c.logits,
            function (v) { return v.toFixed(1); },
            function (v) { return (v / maxLogit) * 100; },
            "logit", -1)
        ),
        stageHtml(
          "2 · Softmax ÷ temperature",
          "Divide by " + c.temperature.toFixed(1) + ", then normalise to 100%",
          rowsFor(c.probsTemp,
            function (v) { return pct(v); },
            function (v) { return v * 100; },
            "softmax", -1)
        ),
        stageHtml(
          "3 · Top-k filter",
          (topkOff ? "Keeps all " + CANDIDATES.length + " (off)" : "Keeps best " + state.topK) +
            " · kept " + pct(c.massK) + " before rescaling",
          rowsFor(c.rawK,
            function (v) { return pct(v); },
            function (v) { return v * 100; },
            "topk", -1)
        ),
        stageHtml(
          "4 · Top-p filter",
          "Smallest set reaching " + Math.round(state.topP * 100) + "%" + (toppOff ? " (off)" : "") +
            " of the top-k distribution",
          rowsFor(c.rawP,
            function (v) { return pct(v); },
            function (v) { return v * 100; },
            "topp", -1)
        ),
        stageHtml(
          "5 · Renormalised",
          "Survivors rescaled to share 100% — ready to sample",
          rowsFor(c.finalProbs,
            function (v) { return pct(v); },
            function (v) { return v * 100; },
            "final", state.chosenIndex)
        )
      ];

      var arrow = '<div class="s-arrow" aria-hidden="true">&rarr;</div>';
      var sampleStage;
      if (state.chosenIndex >= 0) {
        var tok = CANDIDATES[state.chosenIndex].token;
        sampleStage =
          '<section class="s-stage s-stage--sample" aria-label="Sampled token">' +
            '<h4 class="s-stage-title">6 · Sample</h4>' +
            '<p class="s-stage-desc">One weighted draw from stage 5</p>' +
            '<p class="s-sampled-token">' + escapeHtml(tok) + "</p>" +
            '<p class="s-sampled-detail">' + pct(c.finalProbs[state.chosenIndex]) + " chance per draw</p>" +
          "</section>";
      } else {
        sampleStage =
          '<section class="s-stage s-stage--sample" aria-label="Sampled token">' +
            '<h4 class="s-stage-title">6 · Sample</h4>' +
            '<p class="s-stage-desc">One weighted draw from stage 5</p>' +
            '<p class="s-sampled-token s-sampled-token--empty">?</p>' +
            '<p class="s-sampled-detail">Press &ldquo;Sample token&rdquo; below</p>' +
          "</section>";
      }

      el.pipeline.innerHTML = stages.join(arrow) + arrow + sampleStage;
    }

    function renderSummary(c) {
      var survivors = CANDIDATES.filter(function (cand, i) { return c.finalProbs[i] > 0; });
      var bestIdx = lib.argmax(c.finalProbs);
      var tempNote;
      if (c.temperature < 1) tempNote = "Temperature " + c.temperature.toFixed(1) + " sharpens the bars toward the favourite.";
      else if (c.temperature > 1) tempNote = "Temperature " + c.temperature.toFixed(1) + " flattens the bars, giving long shots more chance.";
      else tempNote = "Temperature 1.0 leaves the softmax bars as they come.";

      var text;
      if (survivors.length === 1) {
        text = "Only “" + survivors[0].token + "” survives the filters, so every draw picks it — that is greedy decoding. " + tempNote;
      } else {
        var lastIdx = c.finalProbs.length - 1;
        while (lastIdx > 0 && c.finalProbs[lastIdx] === 0) lastIdx -= 1;
        text =
          survivors.length + " tokens can still be drawn. Most likely: “" + CANDIDATES[bestIdx].token + "” at " +
          pct(c.finalProbs[bestIdx]) + "; least likely survivor: “" + CANDIDATES[lastIdx].token + "” at " +
          pct(c.finalProbs[lastIdx]) + ". " + tempNote;
      }
      el.summary.textContent = text;
    }

    function renderChosen(c) {
      if (state.chosenIndex >= 0) {
        var tok = CANDIDATES[state.chosenIndex];
        el.chosenToken.textContent = tok.token;
        el.chosenDetail.textContent =
          pct(c.finalProbs[state.chosenIndex]) + " chance on each draw with the current settings. Draw again to see if it repeats.";
      } else {
        el.chosenToken.textContent = "—";
        el.chosenDetail.textContent = "Press “Sample token” to make one weighted draw from the final distribution.";
      }
    }

    function renderGenerated() {
      var html = '<span class="s-gen-prompt">The cat sat on the</span>';
      if (state.generated.length === 0) {
        html += ' <span class="s-gen-empty">…nothing sampled yet</span>';
      } else {
        html += state.generated.map(function (t) {
          return ' <span class="chip">' + escapeHtml(t) + "</span>";
        }).join("");
      }
      el.generated.innerHTML = html;
    }

    function renderTheoretical(c) {
      var rows = rowsFor(c.finalProbs,
        function (v) { return pct(v); },
        function (v) { return v * 100; },
        "final", state.chosenIndex);
      el.theoretical.innerHTML = rows.map(function (r) { return barRow(r, true); }).join("");
    }

    function renderHistogram() {
      if (!state.counts) {
        el.histogram.innerHTML =
          '<p class="s-hist-empty">No counts yet — the bars on the left are the theory. Draw 100 to get the practice.</p>';
        return;
      }
      var rows = CANDIDATES.map(function (cand, i) {
        var count = state.counts[i];
        return {
          token: cand.token,
          value: count + " · " + count + "%",
          width: count,
          cut: count === 0,
          chosen: false,
          tone: "hist"
        };
      });
      var staleNote = state.countsStale
        ? '<p class="s-stale">Settings changed since these draws — draw 100 again for a fair comparison.</p>'
        : "";
      el.histogram.innerHTML =
        staleNote + '<div class="s-rows">' + rows.map(function (r) { return barRow(r, true); }).join("") + "</div>";
    }

    function renderControls() {
      el.outTemp.textContent = state.temperature.toFixed(1) + "×";
      el.outTopK.textContent = state.topK >= CANDIDATES.length ? state.topK + " (off)" : String(state.topK);
      el.outTopP.textContent = state.topP >= 1 ? "1.00 (off)" : state.topP.toFixed(2);
      el.seedChip.textContent = "Seed " + state.seed;
      el.presetBtns.forEach(function (btn) {
        btn.setAttribute("aria-pressed", btn.getAttribute("data-preset") === state.preset ? "true" : "false");
      });
    }

    function renderAll() {
      var c = computePipeline();
      renderControls();
      renderPipeline(c);
      renderSummary(c);
      renderChosen(c);
      renderGenerated();
      renderTheoretical(c);
      renderHistogram();
      return c;
    }

    function onSettingsChanged() {
      state.preset = null;
      state.chosenIndex = -1;
      if (state.counts) state.countsStale = true;
      renderAll();
    }

    [el.temp, el.topK, el.topP].forEach(function (input) {
      input.addEventListener("input", function () {
        state.temperature = clamp(parseFloat(el.temp.value), 0.1, 2.0);
        state.topK = clamp(parseInt(el.topK.value, 10) || 1, 1, CANDIDATES.length);
        state.topP = clamp(parseFloat(el.topP.value), 0.05, 1.0);
        el.temp.value = String(state.temperature);
        onSettingsChanged();
      });
    });

    el.presetBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var name = btn.getAttribute("data-preset");
        var p = PRESETS[name];
        if (!p) return;
        state.temperature = clamp(p.temperature, 0.1, 2.0);
        state.topK = clamp(p.topK, 1, CANDIDATES.length);
        state.topP = clamp(p.topP, 0.05, 1.0);
        state.preset = name;
        el.temp.value = String(state.temperature);
        el.topK.value = String(state.topK);
        el.topP.value = String(state.topP);
        state.chosenIndex = -1;
        if (state.counts) state.countsStale = true;
        renderAll();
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
    });

    draw100Btn.addEventListener("click", function () {
      var c = computePipeline();
      var counts = CANDIDATES.map(function () { return 0; });
      for (var n = 0; n < 100; n++) {
        counts[lib.sampleIndex(c.finalProbs, state.rng)] += 1;
      }
      state.counts = counts;
      state.countsStale = false;
      var bestIdx = lib.argmax(counts);
      el.drawStatus.textContent =
        "Drew 100: “" + CANDIDATES[bestIdx].token + "” came up " + counts[bestIdx] +
        " times (theory: " + pct(c.finalProbs[bestIdx]) + "). Counts near the percentages are expected; exact matches are luck.";
      renderAll();
      /* renderAll re-renders the histogram but must not wipe the status line above it */
      el.drawStatus.textContent =
        "Drew 100: “" + CANDIDATES[bestIdx].token + "” came up " + counts[bestIdx] +
        " times (theory: " + pct(c.finalProbs[bestIdx]) + "). Counts near the percentages are expected; exact matches are luck.";
    });

    clearBtn.addEventListener("click", function () {
      state.generated = [];
      state.chosenIndex = -1;
      renderAll();
    });

    reseedBtn.addEventListener("click", function () {
      state.seed = (state.seed + 7919) >>> 0;
      state.rng = lib.mulberry32(state.seed);
      el.reseedNote.textContent = "Reseeded — next draws use seed " + state.seed + ".";
      renderControls();
    });

    renderAll();
  };
})();
