/*
 * Scene 12 - Speed and efficiency: the serving budget.
 *
 * An illustrative calculator over the levers named in guide.html#efficiency:
 * parameter count, precision (FP16/FP8/INT4), batch size, MoE active
 * fraction, and speculative decoding. Every number is arithmetic from the
 * stated assumptions below - no model was measured, and the scene says so
 * wherever a number appears. The full explanation lives in the fine-print
 * dialog at the bottom.
 *
 * Model (all illustrative, chosen to teach the shapes, not to predict):
 *   weightsGB      = totalParamsB x bytesPerParam (2 / 1 / 0.5)
 *   kvGB           = batch x totalParamsB x 0.012  (fixed 4,096-token
 *                    context per request, FP16-ish KV stored regardless
 *                    of weight precision)
 *   activeBytesGB  = activeParamsB x bytesPerParam (bytes read per token
 *                    step from the active weights)
 *   stepFactor     = (activeBytesGB / 14) x (0.55 + 0.45 x sqrt(batch))
 *                    where 14 GB is the baseline's per-step read
 *                    (7B FP16, batch x1). Batching amortises the weight
 *                    read, so the step slows less than linearly with
 *                    batch - that is the throughput/latency trade-off.
 *   specGain       = 1.9 / 1.5 / 1.25 for batch <= 4 / <= 16 / larger
 *                    (a draft model helps most when a single request is
 *                    waiting on memory bandwidth; at large batch the
 *                    big model is busier and the gain shrinks)
 *   latencyIndex   = stepFactor / specGain   (per-request token time,
 *                    baseline = 1.0x)
 *   throughputIdx  = batch x specGain / stepFactor (aggregate tokens,
 *                    baseline = 1.0x)
 * MoE changes activeParamsB only: every expert is still stored, so the
 * memory bar does not shrink when the active fraction does.
 */
(function () {
  "use strict";
  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  var instanceCount = 0;

  var SIZES = [7, 34, 70, 405]; /* preset total parameter counts, billions */
  var PRECISIONS = {
    FP16: { bytes: 2, riskLabel: "Baseline quality", riskLevel: 1 },
    FP8: { bytes: 1, riskLabel: "Some quality risk", riskLevel: 2 },
    INT4: { bytes: 0.5, riskLabel: "Higher quality risk", riskLevel: 3 }
  };
  var BATCHES = [1, 2, 4, 8, 16, 32, 64];
  var BASELINE = {
    sizeB: 7,
    precision: "FP16",
    batchIndex: 0,
    activePct: 100,
    speculative: false
  };
  var KV_GB_PER_B_PER_REQUEST = 0.012;
  var BASELINE_ACTIVE_BYTES = 14; /* 7B at FP16 */

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function fmtGB(v) {
    if (v >= 100) return String(Math.round(v));
    if (v >= 10) return v.toFixed(1).replace(/\.0$/, "");
    return v.toFixed(2).replace(/\.?0+$/, "");
  }

  function fmtFactor(v) {
    if (v >= 100) return String(Math.round(v));
    if (v >= 10) return v.toFixed(1).replace(/\.0$/, "");
    return v.toFixed(2).replace(/\.?0+$/, "");
  }

  function fmtParams(b) {
    return b >= 100 ? String(Math.round(b)) : String(Math.round(b * 10) / 10);
  }

  function specGainFor(batch, on) {
    if (!on) return 1;
    if (batch <= 4) return 1.9;
    if (batch <= 16) return 1.5;
    return 1.25;
  }

  function compute(s) {
    var precision = PRECISIONS[s.precision];
    var batch = BATCHES[s.batchIndex];
    var weightsGB = s.sizeB * precision.bytes;
    var kvGB = batch * s.sizeB * KV_GB_PER_B_PER_REQUEST;
    var activeB = (s.sizeB * s.activePct) / 100;
    var activeBytesGB = activeB * precision.bytes;
    var stepFactor =
      (activeBytesGB / BASELINE_ACTIVE_BYTES) * (0.55 + 0.45 * Math.sqrt(batch));
    var specGain = specGainFor(batch, s.speculative);
    return {
      sizeB: s.sizeB,
      precision: s.precision,
      bytes: precision.bytes,
      batch: batch,
      activePct: s.activePct,
      speculative: s.speculative,
      weightsGB: weightsGB,
      kvGB: kvGB,
      totalGB: weightsGB + kvGB,
      activeB: activeB,
      activeBytesGB: activeBytesGB,
      stepFactor: stepFactor,
      specGain: specGain,
      latencyIndex: stepFactor / specGain,
      throughputIndex: (batch * specGain) / stepFactor,
      riskLabel: precision.riskLabel,
      riskLevel: precision.riskLevel,
      accelerators: Math.max(1, Math.ceil((weightsGB + kvGB) / 80))
    };
  }

  /* Log-scale bar position, 0..100 percent. */
  function logPct(v, min, max) {
    var lo = Math.log10(min);
    var hi = Math.log10(max);
    var p = ((Math.log10(Math.max(v, min)) - lo) / (hi - lo)) * 100;
    return clamp(p, 0, 100).toFixed(1);
  }

  var CHANGE_REASONS = {
    size: "A bigger model stores more weights and reads more of them per token.",
    precision: "Fewer bits per weight means less memory to store and less to move per token.",
    batch: "Batching lets one weight read feed many requests: aggregate throughput rises, but each request\u2019s token step takes longer.",
    moe: "MoE lowers the active parameters read per token, but every expert is still stored, so memory barely moves.",
    speculative: "Speculative decoding drafts tokens cheaply and verifies them in one big-model pass, so fewer passes are needed per token.",
    reset: "Back to the baseline settings."
  };

  window.LLMGuide.scenes.efficiency = function (root) {
    if (!root) return;

    instanceCount += 1;
    var uid = instanceCount;
    var ids = {
      batch: "efficiency-batch-" + uid,
      batchHint: "efficiency-batch-hint-" + uid,
      moe: "efficiency-moe-" + uid,
      moeHint: "efficiency-moe-hint-" + uid,
      dialogTitle: "efficiency-dialog-title-" + uid
    };

    var state = {
      sizeB: 70,
      precision: "FP8",
      batchIndex: 3,
      activePct: 25,
      speculative: true
    };
    /* The last rendered result the summary compares against. Starts at
       the baseline so first load reads "versus the baseline". */
    var lastResult = compute(BASELINE);

    root.innerHTML = `
      <div class="eff-scene">
        <header class="eff-hero">
          <h1>The serving budget.</h1>
          <p class="eff-lede">Generating a token is mostly about moving weights out of memory &mdash; so speed is a budget you spend with size, precision, batching and drafting. Turn the levers and watch the budget move. Every number here is illustrative arithmetic, not a benchmark.</p>
        </header>

        <div class="eff-panel">
          <div class="eff-panel-bar">
            <p class="eff-panel-title"><span class="eff-panel-label">Serving budget</span> <span class="eff-panel-sub">baseline: 7B &middot; FP16 &middot; dense &middot; batch &times;1 &middot; no speculation = 1.0&times;</span></p>
            <span class="eff-panel-tag">Illustrative &mdash; not a benchmark</span>
          </div>

          <div class="eff-main">
            <div class="eff-meters">
              <div class="eff-change">
                <p class="eff-change-title" data-change-title>Versus the baseline</p>
                <p class="eff-change-text" data-change-text>&mdash;</p>
                <p class="eff-chips" data-chips></p>
                <p class="eff-sr-only" data-live role="status" aria-live="polite"></p>
              </div>

              <div class="eff-metric">
                <div class="eff-metric-head">
                  <span class="eff-metric-label" id="efficiency-memory-label-${uid}">Memory footprint</span>
                  <span class="eff-metric-value"><span data-out="memory">&mdash;</span> <span class="eff-metric-unit">GB</span></span>
                </div>
                <div class="eff-track" aria-hidden="true" data-meter="memory">
                  <span class="eff-bar" data-bar="memory" style="width:0%"></span>
                </div>
                <p class="eff-metric-note" data-note="memory">&mdash;</p>
                <div class="eff-split" aria-hidden="true">
                  <span class="eff-split-weights" data-split="weights" style="width:50%"></span><span class="eff-split-kv" data-split="kv" style="width:50%"></span>
                </div>
                <p class="eff-metric-note" data-note="split">&mdash;</p>
              </div>

              <div class="eff-metric">
                <div class="eff-metric-head">
                  <span class="eff-metric-label" id="efficiency-throughput-label-${uid}">Throughput (all requests)</span>
                  <span class="eff-metric-value"><span data-out="throughput">&mdash;</span><span class="eff-metric-unit">&times; baseline</span></span>
                </div>
                <div class="eff-track" aria-hidden="true" data-meter="throughput">
                  <span class="eff-bar" data-bar="throughput" style="width:0%"></span>
                </div>
                <p class="eff-metric-note">Aggregate tokens per second, relative to the baseline. Higher is better. Scale is logarithmic (0.01&times;&ndash;100&times;).</p>
              </div>

              <div class="eff-metric">
                <div class="eff-metric-head">
                  <span class="eff-metric-label" id="efficiency-latency-label-${uid}">Latency per token (one request)</span>
                  <span class="eff-metric-value"><span data-out="latency">&mdash;</span><span class="eff-metric-unit">&times; baseline</span></span>
                </div>
                <div class="eff-track" aria-hidden="true" data-meter="latency">
                  <span class="eff-bar" data-bar="latency" style="width:0%"></span>
                </div>
                <p class="eff-metric-note">Time for one request to get its next token, relative to the baseline. Lower is better. Scale is logarithmic.</p>
              </div>

              <div class="eff-metric">
                <div class="eff-metric-head">
                  <span class="eff-metric-label" id="efficiency-active-label-${uid}">Active per token</span>
                  <span class="eff-metric-value"><span data-out="active">&mdash;</span> <span class="eff-metric-unit">B params read</span></span>
                </div>
                <div class="eff-track" aria-hidden="true" data-meter="active">
                  <span class="eff-bar" data-bar="active" style="width:0%"></span>
                </div>
                <p class="eff-metric-note" data-note="active">&mdash;</p>
              </div>

              <div class="eff-quality">
                <div class="eff-metric-head">
                  <span class="eff-metric-label">Quality risk of the precision</span>
                  <span class="eff-quality-value" data-out="risk">&mdash;</span>
                </div>
                <div class="eff-quality-cells" aria-hidden="true">
                  <span class="eff-quality-cell" data-risk-cell="1">FP16<span>baseline</span></span><span class="eff-quality-cell" data-risk-cell="2">FP8<span>some risk</span></span><span class="eff-quality-cell" data-risk-cell="3">INT4<span>higher risk</span></span>
                </div>
                <p class="eff-metric-note">A qualitative direction, not a measured score: fewer bits usually cost some quality, and how much depends on the model and task.</p>
              </div>
            </div>

            <div class="eff-controls">
              <div class="eff-group">
                <span class="eff-controls-label" id="efficiency-size-label-${uid}">Model size (total parameters)</span>
                <div class="eff-btn-row" role="group" aria-labelledby="efficiency-size-label-${uid}">
                  ${SIZES.map(function (b) {
                    return '<button type="button" class="eff-preset" data-size="' + b + '" aria-pressed="' + (b === state.sizeB ? "true" : "false") + '">' + b + "B</button>";
                  }).join("")}
                </div>
                <p class="eff-group-hint">Preset sizes. A dense model reads all of them per token; MoE (below) changes that.</p>
              </div>

              <div class="eff-group">
                <span class="eff-controls-label" id="efficiency-precision-label-${uid}">Precision (bits per weight)</span>
                <div class="eff-btn-row" role="group" aria-labelledby="efficiency-precision-label-${uid}">
                  ${Object.keys(PRECISIONS).map(function (p) {
                    return '<button type="button" class="eff-preset" data-precision="' + p + '" aria-pressed="' + (p === state.precision ? "true" : "false") + '">' + p + "</button>";
                  }).join("")}
                </div>
                <p class="eff-group-hint">FP16 = 2 bytes, FP8 = 1, INT4 = &frac12; per weight. Halving the bytes halves the weight memory.</p>
              </div>

              <div class="eff-group eff-range">
                <div class="eff-range-head">
                  <label for="${ids.batch}">Batch size</label>
                  <output data-out="batch" for="${ids.batch}">&mdash;</output>
                </div>
                <p class="eff-range-hint" id="${ids.batchHint}">Requests served in the same step. More requests share each weight read &mdash; throughput up, per-request latency up too.</p>
                <input id="${ids.batch}" type="range" min="0" max="6" step="1" value="${state.batchIndex}" aria-describedby="${ids.batchHint}">
              </div>

              <div class="eff-group eff-range">
                <div class="eff-range-head">
                  <label for="${ids.moe}">MoE active fraction</label>
                  <output data-out="moe" for="${ids.moe}">&mdash;</output>
                </div>
                <p class="eff-range-hint" id="${ids.moeHint}">Share of parameters each token actually uses. 100% is a dense model; lower is a Mixture-of-Experts model. All parameters are still stored.</p>
                <input id="${ids.moe}" type="range" min="5" max="100" step="5" value="${state.activePct}" aria-describedby="${ids.moeHint}">
              </div>

              <div class="eff-group">
                <span class="eff-controls-label" id="efficiency-spec-label-${uid}">Speculative decoding</span>
                <button type="button" class="eff-toggle" data-action="speculative" aria-pressed="${state.speculative ? "true" : "false"}" aria-describedby="efficiency-spec-hint-${uid}">
                  <span>Speculative decoding</span>
                  <span class="eff-toggle-state" data-spec-state>${state.speculative ? "On" : "Off"}</span>
                </button>
                <p class="eff-group-hint" id="efficiency-spec-hint-${uid}">A small draft model proposes tokens; the big model verifies them in one pass instead of one pass per token.</p>
              </div>

              <div class="eff-group eff-reset-row">
                <button type="button" class="eff-btn eff-btn--small" data-action="reset">Reset to baseline</button>
                <p class="eff-footnote">Every number is illustrative arithmetic from the assumptions in the fine print &mdash; no model was measured.</p>
              </div>
            </div>
          </div>
        </div>

        <div class="eff-meta">
          <p class="eff-caption">
            Inference is usually memory-bandwidth bound: each token means reading billions of weights, and the maths is comparatively cheap. That one fact explains most of the optimisation landscape &mdash; quantization moves fewer bytes, MoE reads fewer of them per token, and batching shares the read.
          </p>
          <button type="button" class="eff-fineprint-btn" data-open-fineprint aria-haspopup="dialog">
            The fine print <span class="eff-fineprint-mark" aria-hidden="true">+</span>
          </button>
        </div>

        <dialog class="eff-dialog" data-fineprint aria-labelledby="${ids.dialogTitle}">
          <div class="eff-sheet-head">
            <p class="eff-sheet-kicker">[12] Speed and efficiency / The fine print</p>
            <button type="button" class="eff-sheet-close" data-close-fineprint aria-label="Close the fine print">
              Close <span aria-hidden="true">&times;</span>
            </button>
          </div>
          <div class="eff-sheet-scroll" tabindex="0" aria-label="Fine print text">
            <h2 id="${ids.dialogTitle}">Moving fewer numbers.</h2>
            <p class="eff-sheet-lede">
              The calculator above spends one budget several ways. Here is what each lever really does &mdash; and what the toy arithmetic leaves out.
            </p>

            <section class="eff-deep-section">
              <h3><span>[01]</span> Why serving is memory-bound</h3>
              <p>
                Generating one token means running the whole model once, and for a single
                request almost every parameter takes part. The arithmetic per weight is small,
                but every weight has to be <strong>read out of memory</strong> first &mdash; so the
                step takes about as long as the read takes. That is why <strong>inference is
                usually memory-bandwidth bound</strong>, and why almost every serving trick is
                a way to move fewer bytes, touch fewer of them per token, or share each read
                between more requests.
              </p>
            </section>

            <section class="eff-deep-section">
              <h3><span>[02]</span> Quantization: fewer bits per weight</h3>
              <p>
                Store the weights (and sometimes the activations or the KV cache) in fewer
                bits &mdash; <strong>FP16 or BF16 down to FP8, INT8 or INT4</strong>. At FP16 a
                70B model is about 140 GB of weights; at INT4 it is about 35 GB. Less memory
                to move means faster and cheaper serving &mdash; and a model that fits on
                fewer accelerators.
              </p>
              <p>
                The cost is <strong>quality</strong>. Rounding weights to fewer bits perturbs
                them, and some parts of a model tolerate that far better than others, so
                real quantization is selective: sensitive layers stay precise, robust ones
                go coarse. How much quality a given step loses depends on the model, the
                method and the task &mdash; the calculator&rsquo;s risk stripe is only the
                direction of that trade-off, never a measured score.
              </p>
            </section>

            <section class="eff-deep-section">
              <h3><span>[03]</span> Mixture of Experts: store lots, read little</h3>
              <p>
                A <strong>Mixture-of-Experts</strong> model replaces each MLP with many
                &ldquo;expert&rdquo; MLPs and a router that sends each token to a few of them.
                Total parameters can be enormous while the <em>active</em> parameters per
                token stay small &mdash; more knowledge stored, without proportionally more
                reading per token.
              </p>
              <p>
                The catch this calculator is built to show: <strong>every expert still has
                to be stored</strong>, so MoE barely changes the memory bar. What it changes
                is how much of that memory each token reads. Routing also costs something,
                and experts are loaded unevenly in practice &mdash; both simplified away here.
              </p>
            </section>

            <section class="eff-deep-section">
              <h3><span>[04]</span> Batching: share the read, trade the wait</h3>
              <p>
                Serve many requests in the same step and one weight read feeds all of them.
                The big model&rsquo;s arithmetic starts to parallelise instead of idling
                behind the memory read, so <strong>aggregate throughput rises sharply</strong>.
                But each step now does more work, so <strong>one request&rsquo;s next token
                takes longer</strong> &mdash; and requests queue behind each other. Batching
                turns latency into a scheduling trade-off: this scene&rsquo;s step factor,
                0.55&nbsp;+&nbsp;0.45&times;&radic;batch, is a made-up curve with exactly that
                shape (sub-linear slow-down per step, so throughput still wins).
              </p>
              <p>
                The same family of tricks manages the <strong>KV cache</strong> &mdash; the
                stored keys and values of everything generated so far. Systems such as
                paged attention allocate it in pages, like an operating system, so
                fragmentation does not waste memory. The calculator counts KV at a fixed
                4,096-token context; real KV grows with context length and batch together,
                and can become the memory that matters.
              </p>
            </section>

            <section class="eff-deep-section">
              <h3><span>[05]</span> Speculative decoding: draft, then verify</h3>
              <p>
                A small, fast <strong>draft model</strong> proposes several tokens; the big
                model then checks them all in <strong>one pass</strong> instead of one pass
                per token. When the draft is right, those tokens were nearly free; when it
                is wrong, the big model&rsquo;s pass still produced the correct next token.
                The output is designed to be unchanged &mdash; verification is exact, not a
                guess &mdash; so unlike quantization this lever trades engineering effort
                and extra draft compute, not quality.
              </p>
              <p>
                The gain depends on how often the draft is right, and it shrinks as batch
                grows: a busy batched model is no longer just waiting on memory reads, so
                saving passes helps less. The calculator uses illustrative gains of
                1.9&times; / 1.5&times; / 1.25&times; for small / medium / large batches.
              </p>
            </section>

            <section class="eff-deep-section">
              <h3><span>[06]</span> What this scene simplifies</h3>
              <p>
                Everything. Weights are params&nbsp;&times;&nbsp;bytes-per-param; KV is a
                fixed-context estimate; step time is proportional to the active bytes read
                times the batching curve above; throughput and latency are indexed to a
                7B FP16 dense model serving one request. Real serving also depends on the
                hardware&rsquo;s memory bandwidth and compute, kernel quality, sequence
                lengths, scheduling, networking and price &mdash; which is why no number on
                this page is a benchmark or a buying recommendation.
              </p>
              <p>
                Other levers from the chapter are left out entirely: <strong>distillation</strong>
                (training a smaller student from a larger teacher) and <strong>pruning</strong>
                (removing the weights that matter least) change the model itself rather than
                how it is served, and <strong>prefill caching</strong> reuses work when prompts
                share a beginning. The trade-off to carry away is the trio: <strong>quality,
                memory, latency</strong> &mdash; every lever spends one to save another, and
                capability per dollar, not capability alone, decides what ships.
              </p>
            </section>

            <p class="eff-deep-key">
              <span class="eff-deep-key-label">Key idea</span>
              Most of the engineering around language models is about moving fewer numbers
              through memory. Quantization moves fewer bytes per weight, MoE reads fewer
              weights per token, batching shares each read, and speculative decoding makes
              each read produce several tokens.
            </p>
          </div>
        </dialog>
      </div>
    `;

    var el = {
      outMemory: root.querySelector('[data-out="memory"]'),
      outThroughput: root.querySelector('[data-out="throughput"]'),
      outLatency: root.querySelector('[data-out="latency"]'),
      outActive: root.querySelector('[data-out="active"]'),
      outRisk: root.querySelector('[data-out="risk"]'),
      outBatch: root.querySelector('[data-out="batch"]'),
      outMoe: root.querySelector('[data-out="moe"]'),
      noteMemory: root.querySelector('[data-note="memory"]'),
      noteSplit: root.querySelector('[data-note="split"]'),
      noteActive: root.querySelector('[data-note="active"]'),
      barMemory: root.querySelector('[data-bar="memory"]'),
      barThroughput: root.querySelector('[data-bar="throughput"]'),
      barLatency: root.querySelector('[data-bar="latency"]'),
      barActive: root.querySelector('[data-bar="active"]'),
      splitWeights: root.querySelector('[data-split="weights"]'),
      splitKv: root.querySelector('[data-split="kv"]'),
      changeTitle: root.querySelector("[data-change-title]"),
      changeText: root.querySelector("[data-change-text]"),
      chips: root.querySelector("[data-chips]"),
      live: root.querySelector("[data-live]"),
      batch: root.querySelector("#" + ids.batch),
      moe: root.querySelector("#" + ids.moe),
      specBtn: root.querySelector('[data-action="speculative"]'),
      specState: root.querySelector("[data-spec-state]"),
      sizeBtns: root.querySelectorAll("[data-size]"),
      precisionBtns: root.querySelectorAll("[data-precision]"),
      riskCells: root.querySelectorAll("[data-risk-cell]"),
      dialog: root.querySelector("[data-fineprint]"),
      openBtn: root.querySelector("[data-open-fineprint]"),
      closeBtn: root.querySelector("[data-close-fineprint]")
    };

    function pctDelta(cur, prev) {
      if (!prev) return "";
      var d = ((cur - prev) / prev) * 100;
      var sign = d > 0 ? "+" : d < 0 ? "\u2212" : "";
      return sign + Math.abs(Math.round(d)) + "%";
    }

    function renderSummary(cur, changedKey, isBaselineStep) {
      var prev = lastResult;
      var memPct = pctDelta(cur.totalGB, prev.totalGB);
      var thrRatio = cur.throughputIndex / prev.throughputIndex;
      var latRatio = cur.latencyIndex / prev.latencyIndex;
      var thrText = "\u00d7" + fmtFactor(thrRatio) + (thrRatio > 1.005 ? " faster in aggregate" : thrRatio < 0.995 ? " slower in aggregate" : " about the same in aggregate");
      var latText = "\u00d7" + fmtFactor(latRatio) + (latRatio > 1.005 ? " slower per token" : latRatio < 0.995 ? " quicker per token" : " about the same per token");

      el.changeTitle.textContent = isBaselineStep ? "Versus the baseline" : "What just changed";
      var reason = changedKey && CHANGE_REASONS[changedKey] ? CHANGE_REASONS[changedKey] + " " : "";
      el.changeText.textContent =
        reason +
        "Memory " + fmtGB(prev.totalGB) + " GB \u2192 " + fmtGB(cur.totalGB) + " GB (" + memPct + "), throughput " + thrText + ", latency " + latText + ".";

      el.chips.innerHTML =
        '<span class="eff-chip">Memory ' + memPct + "</span>" +
        '<span class="eff-chip">Throughput \u00d7' + fmtFactor(thrRatio) + "</span>" +
        '<span class="eff-chip">Latency \u00d7' + fmtFactor(latRatio) + "</span>" +
        '<span class="eff-chip">Active ' + fmtParams(cur.activeB) + "B of " + fmtParams(cur.sizeB) + "B</span>";
    }

    function render(cur, changedKey, isBaselineStep) {
      renderSummary(cur, changedKey, isBaselineStep);

      el.outMemory.textContent = fmtGB(cur.totalGB);
      el.outThroughput.textContent = fmtFactor(cur.throughputIndex);
      el.outLatency.textContent = fmtFactor(cur.latencyIndex);
      el.outActive.textContent = fmtParams(cur.activeB);
      el.outRisk.textContent = cur.riskLabel;
      el.outBatch.textContent = "\u00d7" + cur.batch + " requests";
      el.outMoe.textContent =
        cur.activePct >= 100 ? "100% (dense)" : cur.activePct + "% active";

      el.noteMemory.textContent =
        "Weights + KV cache at a fixed 4,096-token context. Illustrative packing: about " +
        cur.accelerators + (cur.accelerators === 1 ? " \u00d7 80 GB accelerator" : " \u00d7 80 GB accelerators") +
        ". Scale is logarithmic (1\u20131,000 GB).";
      var kvShare = cur.totalGB > 0 ? (cur.kvGB / cur.totalGB) * 100 : 0;
      el.noteSplit.textContent =
        "Split: weights " + Math.round(100 - kvShare) + "% \u00b7 KV cache " + Math.round(kvShare) + "% (grows with batch and context).";
      el.noteActive.textContent =
        cur.activePct >= 100
          ? "Dense model: every one of the " + fmtParams(cur.sizeB) + "B parameters is read per token" +
            (cur.speculative ? ", but speculative decoding verifies several drafted tokens per pass (\u00d7" + fmtFactor(cur.specGain) + " illustrative)." : ".")
          : fmtParams(cur.activeB) + "B of " + fmtParams(cur.sizeB) + "B read per token \u2014 the rest are stored experts this token did not use" +
            (cur.speculative ? "; speculation adds \u00d7" + fmtFactor(cur.specGain) + " illustrative." : ".");

      el.barMemory.style.width = logPct(cur.totalGB, 1, 1000) + "%";
      el.barThroughput.style.width = logPct(cur.throughputIndex, 0.01, 100) + "%";
      el.barLatency.style.width = logPct(cur.latencyIndex, 0.1, 300) + "%";
      el.barActive.style.width = clamp(cur.activePct, 0, 100) + "%";

      var weightsShare = cur.totalGB > 0 ? (cur.weightsGB / cur.totalGB) * 100 : 100;
      el.splitWeights.style.width = weightsShare.toFixed(1) + "%";
      el.splitKv.style.width = (100 - weightsShare).toFixed(1) + "%";

      Array.prototype.forEach.call(el.riskCells, function (cell) {
        var level = parseInt(cell.getAttribute("data-risk-cell"), 10);
        cell.classList.toggle("is-on", level <= cur.riskLevel);
      });

      Array.prototype.forEach.call(el.sizeBtns, function (btn) {
        btn.setAttribute("aria-pressed", parseInt(btn.getAttribute("data-size"), 10) === state.sizeB ? "true" : "false");
      });
      Array.prototype.forEach.call(el.precisionBtns, function (btn) {
        btn.setAttribute("aria-pressed", btn.getAttribute("data-precision") === state.precision ? "true" : "false");
      });
      el.specBtn.setAttribute("aria-pressed", state.speculative ? "true" : "false");
      el.specState.textContent = state.speculative ? "On" : "Off";
    }

    function apply(changedKey) {
      var cur = compute(state);
      render(cur, changedKey, false);
      lastResult = cur;
      return cur;
    }

    function announce(cur) {
      /* Announced on `change` (control settled), not on every slider
         `input`, so keyboard arrowing does not spam the live region. */
      el.live.textContent =
        "Memory " + fmtGB(cur.totalGB) + " GB, throughput " + fmtFactor(cur.throughputIndex) +
        " times baseline, latency " + fmtFactor(cur.latencyIndex) + " times baseline, " +
        fmtParams(cur.activeB) + " of " + fmtParams(cur.sizeB) + " billion parameters active per token.";
    }

    Array.prototype.forEach.call(el.sizeBtns, function (btn) {
      btn.addEventListener("click", function () {
        state.sizeB = parseInt(btn.getAttribute("data-size"), 10);
        announce(apply("size"));
      });
    });

    Array.prototype.forEach.call(el.precisionBtns, function (btn) {
      btn.addEventListener("click", function () {
        state.precision = btn.getAttribute("data-precision");
        announce(apply("precision"));
      });
    });

    el.batch.addEventListener("input", function () {
      state.batchIndex = clamp(parseInt(el.batch.value, 10) || 0, 0, BATCHES.length - 1);
      apply("batch");
    });
    el.batch.addEventListener("change", function () {
      announce(compute(state));
    });

    el.moe.addEventListener("input", function () {
      state.activePct = clamp(parseInt(el.moe.value, 10) || 100, 5, 100);
      apply("moe");
    });
    el.moe.addEventListener("change", function () {
      announce(compute(state));
    });

    el.specBtn.addEventListener("click", function () {
      state.speculative = !state.speculative;
      announce(apply("speculative"));
    });

    var resetBtn = root.querySelector('[data-action="reset"]');
    resetBtn.addEventListener("click", function () {
      state.sizeB = BASELINE.sizeB;
      state.precision = BASELINE.precision;
      state.batchIndex = BASELINE.batchIndex;
      state.activePct = BASELINE.activePct;
      state.speculative = BASELINE.speculative;
      el.batch.value = String(state.batchIndex);
      el.moe.value = String(state.activePct);
      var cur = compute(state);
      render(cur, "reset", false);
      lastResult = cur;
      announce(cur);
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

    /* First render compares against the baseline result seeded above. */
    var first = compute(state);
    render(first, null, true);
    lastResult = first;
  };
})();
