/*
 * Scene 09 - Context and memory: the cost of looking back.
 *
 * A visual-first rebuild of the KV-cache calculator from js/demos/context.js.
 * All arithmetic is computed live from LLMGuide.lib.kvCacheBytes /
 * formatBytes / formatCount; the settings (presets, the 80 GiB GPU, the
 * precision byte counts) are illustrative, exactly as the old demo stated.
 * The full prose lives in the fine-print dialog at the bottom of this file.
 */
(function () {
  "use strict";
  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  var instanceCount = 0;

  /* Doubling steps from 1k to 1M tokens - log-ish spacing for the slider. */
  var CONTEXT_STEPS = [1000, 2000, 4000, 8000, 16000, 32000, 64000, 128000, 256000, 512000, 1000000];
  var CONTEXT_MAX = 1000000;
  var GPU_GB = 80;

  var PRESETS = {
    small: { layers: 32, kvHeads: 8, headDim: 128 },
    large: { layers: 80, kvHeads: 8, headDim: 128 },
    frontier: { layers: 120, kvHeads: 8, headDim: 128 }
  };

  var PRECISIONS = [
    { id: "fp16", label: "FP16 · 2 bytes", bytes: 2 },
    { id: "fp8", label: "FP8 · 1 byte", bytes: 1 },
    { id: "int4", label: "INT4 · ½ byte", bytes: 0.5 }
  ];

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function group(n) {
    return n.toLocaleString("en-US");
  }

  window.LLMGuide.scenes.context = function (root) {
    if (!root || root.dataset.sceneMounted === "context") return;
    root.dataset.sceneMounted = "context";

    var lib = window.LLMGuide.lib;
    if (!lib) {
      root.innerHTML =
        '<div class="ctx-fallback"><h1>The cost of looking back</h1>' +
        "<p>The shared helpers (js/lib.js) did not load, so this calculator cannot run. " +
        'Read the <a href="guide.html#context">Context and memory chapter</a> instead.</p></div>';
      return;
    }

    instanceCount += 1;
    var uid = instanceCount;
    var ids = {
      labTitle: "ctx-lab-title-" + uid,
      context: "ctx-length-" + uid,
      layers: "ctx-layers-" + uid,
      kvheads: "ctx-kvheads-" + uid,
      headdim: "ctx-headdim-" + uid,
      precisionLabel: "ctx-precision-label-" + uid,
      chartSummary: "ctx-chart-summary-" + uid,
      chartTitle: "ctx-chart-title-" + uid,
      chartDesc: "ctx-chart-desc-" + uid,
      dialogTitle: "ctx-dialog-title-" + uid
    };

    var state = {
      contextIndex: 5, /* 32,000 tokens */
      layers: 32,
      kvHeads: 8,
      headDim: 128,
      bytes: 2,
      precision: "fp16",
      preset: "small"
    };

    function contextLen() {
      return CONTEXT_STEPS[state.contextIndex];
    }

    root.innerHTML = `
      <div class="ctx-hero">
        <p class="ctx-eyebrow">[09] Context and memory</p>
        <h1 class="ctx-title">Everything it knows has to fit in the window.</h1>
        <p class="ctx-lede">
          A model has no memory of yesterday&rsquo;s conversation. Stretch the context and
          watch what looking back costs &mdash; in cached memory first, then in comparisons.
        </p>
      </div>

      <section class="ctx-lab" aria-labelledby="${ids.labTitle}">
        <div class="ctx-lab-bar">
          <span id="${ids.labTitle}">The cost of looking back</span>
          <span class="ctx-lab-tag"><span class="ctx-live-dot" aria-hidden="true"></span> Live KV arithmetic</span>
        </div>

        <div class="ctx-presets" role="group" aria-label="Illustrative model-size presets">
          <span class="ctx-control-label">Illustrative model</span>
          <button type="button" class="ctx-chip" data-preset="small" aria-pressed="true">Small open model</button>
          <button type="button" class="ctx-chip" data-preset="large" aria-pressed="false">Large open model</button>
          <button type="button" class="ctx-chip" data-preset="frontier" aria-pressed="false">Frontier-style</button>
          <span class="ctx-preset-note">Presets set layers, KV heads and head width only &mdash; illustrative sizes, not any real model&rsquo;s actual specs.</span>
        </div>

        <div class="ctx-controls">
          <div class="ctx-control ctx-control--wide">
            <div class="ctx-control-row">
              <label for="${ids.context}">Context length</label>
              <output data-out="context" for="${ids.context}">32.0k</output>
            </div>
            <input id="${ids.context}" class="ctx-range" type="range" min="0" max="10" step="1" value="5" aria-valuetext="32,000 tokens"
              aria-describedby="ctx-context-hint-${uid}" />
            <p class="ctx-hint" id="ctx-context-hint-${uid}">Tokens in the window; doubles each step, from 1k to 1M.</p>
            <div class="ctx-ticks" aria-hidden="true"><span style="left:0%">1k</span><span style="left:30%">8k</span><span style="left:50%">32k</span><span style="left:70%">128k</span><span style="left:90%">512k</span><span style="left:100%">1M</span></div>
          </div>

          <div class="ctx-control">
            <div class="ctx-control-row">
              <label for="${ids.layers}">Layers</label>
              <output data-out="layers" for="${ids.layers}">32</output>
            </div>
            <input id="${ids.layers}" class="ctx-range" type="range" min="8" max="120" step="1" value="32" aria-describedby="ctx-layers-hint-${uid}" />
            <p class="ctx-hint" id="ctx-layers-hint-${uid}">Transformer blocks stacked on top of each other.</p>
          </div>

          <div class="ctx-control">
            <div class="ctx-control-row">
              <label for="${ids.kvheads}">KV heads <span class="ctx-control-sub">(GQA)</span></label>
              <output data-out="kvHeads" for="${ids.kvheads}">8</output>
            </div>
            <input id="${ids.kvheads}" class="ctx-range" type="range" min="4" max="64" step="1" value="8" aria-describedby="ctx-kvheads-hint-${uid}" />
            <p class="ctx-hint" id="ctx-kvheads-hint-${uid}">Key/Value heads actually stored. Grouped-query attention lets several query heads share one.</p>
          </div>

          <div class="ctx-control">
            <div class="ctx-control-row">
              <label for="${ids.headdim}">Head width</label>
              <output data-out="headDim" for="${ids.headdim}">128</output>
            </div>
            <input id="${ids.headdim}" class="ctx-range" type="range" min="64" max="256" step="1" value="128" aria-describedby="ctx-headdim-hint-${uid}" />
            <p class="ctx-hint" id="ctx-headdim-hint-${uid}">Numbers stored per Key/Value head.</p>
          </div>

          <div class="ctx-control">
            <span class="ctx-control-label" id="${ids.precisionLabel}">Precision for cached numbers</span>
            <div class="ctx-seg" role="group" aria-labelledby="${ids.precisionLabel}">
              <button type="button" class="ctx-seg-btn" data-precision="fp16" data-bytes="2" aria-pressed="true">FP16</button>
              <button type="button" class="ctx-seg-btn" data-precision="fp8" data-bytes="1" aria-pressed="false">FP8</button>
              <button type="button" class="ctx-seg-btn" data-precision="int4" data-bytes="0.5" aria-pressed="false">INT4</button>
            </div>
            <p class="ctx-hint">2, 1 or &frac12; byte per number. Fewer bytes, smaller cache, slightly rougher arithmetic.</p>
          </div>
        </div>

        <dl class="ctx-stats">
          <div class="ctx-stat ctx-stat--signal">
            <dt class="ctx-stat-label">KV cache size</dt>
            <dd class="ctx-stat-value ctx-stat-value--hero" data-stat="kvBytes">&mdash;</dd>
            <dd class="ctx-stat-detail" data-stat-detail="kvBytes"></dd>
          </div>
          <div class="ctx-stat">
            <dt class="ctx-stat-label">Attention pairs (approx.)</dt>
            <dd class="ctx-stat-value" data-stat="pairs">&mdash;</dd>
            <dd class="ctx-stat-detail" data-stat-detail="pairs"></dd>
          </div>
          <div class="ctx-stat">
            <dt class="ctx-stat-label">Cache cost per token</dt>
            <dd class="ctx-stat-value" data-stat="perToken">&mdash;</dd>
            <dd class="ctx-stat-detail" data-stat-detail="perToken"></dd>
          </div>
        </dl>

        <p class="ctx-formula" data-formula></p>
        <p class="ctx-units-note">Storage sizes use binary units: 1 GB = 1024&sup3; bytes here, and the meter&rsquo;s 80 GiB is 80 &times; 1024&sup3; bytes.</p>

        <div class="ctx-meter-block">
          <div class="ctx-meter-head">
            <span class="ctx-control-label">Share of one 80 GiB GPU&rsquo;s memory</span>
            <strong class="ctx-meter-value" data-meter-value></strong>
          </div>
          <div class="ctx-meter" data-meter role="progressbar" aria-label="KV cache size as a share of 80 GiB" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <span class="ctx-meter-fill" data-meter-fill></span>
          </div>
          <div class="ctx-meter-scale" aria-hidden="true"><span>0</span><span>80 GiB</span></div>
          <p class="ctx-meter-note" data-meter-note></p>
        </div>

        <div class="ctx-chart-block">
          <h2 class="ctx-chart-title">Straight line vs. curve</h2>
          <div class="ctx-legend">
            <span class="ctx-legend-item"><span class="ctx-swatch ctx-swatch--kv" aria-hidden="true"></span>KV cache size &mdash; grows linearly</span>
            <span class="ctx-legend-item"><span class="ctx-swatch ctx-swatch--pairs" aria-hidden="true"></span>Attention pairs &mdash; grows quadratically</span>
          </div>
          <div class="ctx-chart-scroll" tabindex="0" role="group" aria-label="Chart of KV cache size and attention pairs versus context length" aria-describedby="${ids.chartSummary}">
            <div data-chart></div>
          </div>
          <p class="ctx-chart-summary" id="${ids.chartSummary}" data-chart-summary></p>
          <p class="ctx-chart-note">Both curves are scaled to their own value at 1M tokens so their <em>shapes</em> can be compared. The dashed vertical line is your current context length.</p>
        </div>

        <p class="ctx-summary" data-summary></p>
        <p class="ctx-sr-only" role="status" data-status></p>
        <p class="ctx-honest-note">Illustrative arithmetic with invented settings &mdash; useful for seeing the growth shapes, not a spec sheet for any real model or GPU.</p>
      </section>

      <div class="ctx-meta">
        <p class="ctx-caption">Every token you add stays resident in the cache until generation ends. Double the context and the cache doubles &mdash; the pairs roughly quadruple.</p>
        <button class="ctx-btn" type="button" data-open-deep aria-haspopup="dialog">
          The fine print
          <span class="ctx-btn-mark" aria-hidden="true">+</span>
        </button>
      </div>

      <dialog class="ctx-sheet" data-deep-dialog aria-labelledby="${ids.dialogTitle}">
        <div class="ctx-sheet-head">
          <p class="ctx-sheet-kicker">[09] Context and memory / The fine print</p>
          <button class="ctx-sheet-close" type="button" data-close-deep aria-label="Close the fine print">
            Close <span aria-hidden="true">&times;</span>
          </button>
        </div>

        <div class="ctx-sheet-scroll">
          <h2 class="ctx-deep-title" id="${ids.dialogTitle}">Why looking back costs memory.</h2>
          <p class="ctx-deep-lede">
            The calculator above is arithmetic, not a measurement. Here is the mechanism
            behind the numbers, and the places this page cuts corners.
          </p>

          <section class="ctx-deep-section">
            <h3><span>[01]</span> The context window</h3>
            <p>
              The <strong>context window</strong> is the maximum number of tokens the model
              can attend to in one forward pass: system prompt, chat history, retrieved
              documents, tool outputs and the question itself all share it. Nothing outside
              that window exists for the model. This is why assistants seem to
              &ldquo;forget&rdquo; &mdash; there is no hidden notebook; older turns are either
              kept in the prompt or they are gone.
            </p>
          </section>

          <section class="ctx-deep-section">
            <h3><span>[02]</span> The KV cache</h3>
            <p>
              Generating token by token would be absurdly wasteful if the model recomputed
              everything from scratch each step. Instead it caches, for every layer and
              every past token, the <strong>keys</strong> and <strong>values</strong> from
              attention &mdash; a Key says &ldquo;what I contain&rdquo;, a Value says
              &ldquo;what to pass on&rdquo;. On each new token it only computes that
              token&rsquo;s query, key and value, then attends over the cache. That cache
              grows <em>linearly</em> with context length &mdash; every token costs the same
              extra slice &mdash; and it is memory that must stay resident while you generate.
            </p>
          </section>

          <section class="ctx-deep-section">
            <h3><span>[03]</span> GQA: sharing KV heads</h3>
            <p>
              Many models use <strong>grouped-query attention (GQA)</strong>: several query
              heads share one stored KV head. That is why the KV-head count in the lab can be
              far smaller than the number of query heads &mdash; and why the cache shrinks by
              the same factor. Fewer stored heads, same number of questions asked.
            </p>
          </section>

          <section class="ctx-deep-section">
            <h3><span>[04]</span> Precision: fewer bytes per number</h3>
            <p>
              Quantization stores each cached number in fewer bytes. The lab offers
              <strong>FP16</strong> (2 bytes), <strong>FP8</strong> (1 byte) and
              <strong>INT4</strong> (&frac12; byte). Halving the bytes halves the cache; it
              also makes the arithmetic slightly rougher. Real quantized formats are more
              subtle than &ldquo;bytes per number&rdquo; &mdash; they typically group numbers
              and store shared scales alongside them &mdash; so treat the lab&rsquo;s precision
              control as the size arithmetic, not a full description of a format.
            </p>
          </section>

          <section class="ctx-deep-section">
            <h3><span>[05]</span> Attention pairs grow quadratically</h3>
            <p>
              Cache size is linear, but attention work is not. Each new token is compared
              with all previous ones, giving roughly <strong>context&sup2; &divide; 2</strong>
              pairs. Double the context and the cache doubles &mdash; but the pairs roughly
              quadruple. That straight line vs. curve is the second wall of long context,
              and it is why techniques exist that let a token skip most comparisons instead
              of looking at everything.
            </p>
          </section>

          <section class="ctx-deep-section">
            <h3><span>[06]</span> Stretching and using a long window</h3>
            <p>
              Models are trained with a certain window, then often stretched: RoPE scaling
              interpolates positional rotations so positions beyond the training range remain
              meaningful; sparse and sliding-window attention let each token look at a subset
              instead of everything; retrieval decides what deserves to be in the window at
              all. Even with a huge window, models tend to attend unevenly &mdash; the
              &ldquo;lost in the middle&rdquo; effect means material at the start and end of
              a long prompt is used better than material buried in the center. Practical
              ordering: instructions first, documents in the middle, the actual question last.
            </p>
            <p>
              Providers also offer <strong>prompt caching</strong>: if the beginning of your
              prompt is identical across calls, the prefill work (and the KV cache) can be
              reused, which cuts cost and latency. Keeping a stable prefix &mdash; system
              prompt, tool definitions, long documents &mdash; and putting the changing part
              at the end is a good habit.
            </p>
          </section>

          <section class="ctx-deep-section">
            <h3><span>[07]</span> What this scene simplifies</h3>
            <p>
              All numbers here are <strong>illustrative arithmetic</strong> with invented
              settings. The presets set layers, KV heads and head width only; they are not
              any real model&rsquo;s actual specs. The 80 GiB meter is for scale only: a real
              GPU must also hold the model weights and working activations, and the share is
              computed against 80 &times; 1024&sup3; bytes. Storage figures use binary units
              (1 GB = 1024&sup3; bytes), which is why the meter says GiB while the size
              readouts say GB. Attention pairs are approximated
              as context&sup2; &divide; 2, ignoring layers, heads and causal detail beyond
              that shape. The numbers are computed live &mdash; change a slider and they are
              real arithmetic on invented settings.
            </p>
          </section>

          <p class="ctx-deep-key">
            <span class="ctx-deep-key-label">Key idea</span>
            Context is working memory, not long-term memory. It is finite, billed per token,
            and the model only sees what is in it right now.
          </p>

          <p class="ctx-deep-more">
            <a href="guide.html#context">Read the full Context and memory chapter in the current guide <span aria-hidden="true">&rarr;</span></a>
            <span class="ctx-deep-footnote">Presets and the 80 GiB GPU are illustrative; the arithmetic is live.</span>
          </p>
        </div>
      </dialog>
    `;

    var el = {
      ctx: root.querySelector("#" + ids.context),
      layers: root.querySelector("#" + ids.layers),
      kvHeads: root.querySelector("#" + ids.kvheads),
      headDim: root.querySelector("#" + ids.headdim),
      outCtx: root.querySelector('[data-out="context"]'),
      outLayers: root.querySelector('[data-out="layers"]'),
      outKvHeads: root.querySelector('[data-out="kvHeads"]'),
      outHeadDim: root.querySelector('[data-out="headDim"]'),
      statKv: root.querySelector('[data-stat="kvBytes"]'),
      statKvDetail: root.querySelector('[data-stat-detail="kvBytes"]'),
      statPairs: root.querySelector('[data-stat="pairs"]'),
      statPairsDetail: root.querySelector('[data-stat-detail="pairs"]'),
      statPerToken: root.querySelector('[data-stat="perToken"]'),
      statPerTokenDetail: root.querySelector('[data-stat-detail="perToken"]'),
      formula: root.querySelector("[data-formula]"),
      meter: root.querySelector("[data-meter]"),
      meterFill: root.querySelector("[data-meter-fill]"),
      meterValue: root.querySelector("[data-meter-value]"),
      meterNote: root.querySelector("[data-meter-note]"),
      chart: root.querySelector("[data-chart]"),
      chartSummary: root.querySelector("[data-chart-summary]"),
      summary: root.querySelector("[data-summary]"),
      status: root.querySelector("[data-status]"),
      presetBtns: root.querySelectorAll("[data-preset]"),
      precisionBtns: root.querySelectorAll("[data-precision]"),
      dialog: root.querySelector("[data-deep-dialog]"),
      openDeep: root.querySelector("[data-open-deep]"),
      closeDeep: root.querySelector("[data-close-deep]")
    };

    function precisionLabel(id) {
      for (var i = 0; i < PRECISIONS.length; i++) {
        if (PRECISIONS[i].id === id) return PRECISIONS[i].label;
      }
      return "FP16 · 2 bytes";
    }

    function compute() {
      var ctx = contextLen();
      var kvBytes = lib.kvCacheBytes({
        layers: state.layers,
        kvHeads: state.kvHeads,
        headDim: state.headDim,
        seqLen: ctx,
        bytesPerParam: state.bytes
      });
      var perToken = lib.kvCacheBytes({
        layers: state.layers,
        kvHeads: state.kvHeads,
        headDim: state.headDim,
        seqLen: 1,
        bytesPerParam: state.bytes
      });
      var pairs = (ctx * ctx) / 2;
      var kvAt1M = lib.kvCacheBytes({
        layers: state.layers,
        kvHeads: state.kvHeads,
        headDim: state.headDim,
        seqLen: CONTEXT_MAX,
        bytesPerParam: state.bytes
      });
      var share = (kvBytes / (GPU_GB * Math.pow(1024, 3))) * 100;
      return {
        ctx: ctx,
        kvBytes: kvBytes,
        perToken: perToken,
        pairs: pairs,
        kvAt1M: kvAt1M,
        pairsAt1M: (CONTEXT_MAX * CONTEXT_MAX) / 2,
        share: share
      };
    }

    function fmtShare(share) {
      if (share >= 100) return share.toFixed(0) + "%";
      if (share >= 1) return share.toFixed(1) + "%";
      return share.toFixed(2) + "%";
    }

    function renderControls() {
      el.ctx.value = String(state.contextIndex);
      el.ctx.setAttribute("aria-valuetext", group(contextLen()) + " tokens");
      el.layers.value = String(state.layers);
      el.kvHeads.value = String(state.kvHeads);
      el.headDim.value = String(state.headDim);
      el.outCtx.textContent = lib.formatCount(contextLen());
      el.outLayers.textContent = String(state.layers);
      el.outKvHeads.textContent = String(state.kvHeads);
      el.outHeadDim.textContent = String(state.headDim);
      el.presetBtns.forEach(function (btn) {
        btn.setAttribute("aria-pressed", btn.getAttribute("data-preset") === state.preset ? "true" : "false");
      });
      el.precisionBtns.forEach(function (btn) {
        btn.setAttribute("aria-pressed", btn.getAttribute("data-precision") === state.precision ? "true" : "false");
      });
    }

    function renderStats(m) {
      el.statKv.textContent = lib.formatBytes(m.kvBytes);
      el.statKvDetail.textContent =
        "for " + group(m.ctx) + " tokens · " + precisionLabel(state.precision);
      el.statPairs.textContent = lib.formatCount(Math.round(m.pairs));
      el.statPairsDetail.textContent = "context² ÷ 2 — the quadratic cost";
      el.statPerToken.textContent = lib.formatBytes(m.perToken);
      el.statPerTokenDetail.textContent = "added by every single token";

      el.formula.textContent =
        "KV bytes = 2 (K and V) × " + state.layers + " layers × " + state.kvHeads +
        " KV heads × " + state.headDim + " × " + group(m.ctx) + " tokens × " +
        state.bytes + " bytes  =  " + lib.formatBytes(m.kvBytes);
    }

    function renderMeter(m) {
      var capped = clamp(m.share, 0, 100);
      el.meterFill.style.width = capped.toFixed(2) + "%";
      el.meter.setAttribute("aria-valuenow", String(Math.round(capped)));
      el.meter.setAttribute(
        "aria-valuetext",
        fmtShare(m.share) + " of 80 GiB (" + lib.formatBytes(m.kvBytes) + ")"
      );
      el.meterValue.textContent = fmtShare(m.share) + " · " + lib.formatBytes(m.kvBytes);
      if (m.share > 100) {
        el.meterNote.textContent =
          "Over 100% means this cache alone would not fit in 80 GiB — before model weights or anything else. That is the long-context wall.";
      } else {
        el.meterNote.textContent =
          "For scale only: a real GPU must also hold the model weights and working activations.";
      }
    }

    function renderChart(m) {
      var W = 640, H = 300;
      var plotL = 62, plotR = 566, plotT = 38, plotB = 232;
      var plotW = plotR - plotL, plotH = plotB - plotT;

      function xFor(ctx) {
        return plotL + ((ctx - 1000) / (CONTEXT_MAX - 1000)) * plotW;
      }
      function yForRel(rel) {
        return plotB - rel * plotH;
      }

      var kvPts = [], attnPts = [];
      var steps = 40;
      for (var i = 0; i <= steps; i++) {
        var ctx = 1000 + ((CONTEXT_MAX - 1000) * i) / steps;
        var frac = (ctx - 1000) / (CONTEXT_MAX - 1000);
        kvPts.push(xFor(ctx).toFixed(1) + "," + yForRel(frac).toFixed(1));
        attnPts.push(xFor(ctx).toFixed(1) + "," + yForRel(frac * frac).toFixed(1));
      }

      var ctxNow = m.ctx;
      var fracNow = (ctxNow - 1000) / (CONTEXT_MAX - 1000);
      var curX = xFor(ctxNow);
      var curKvY = yForRel(fracNow);
      var curAttnY = yForRel(fracNow * fracNow);
      var hereX = clamp(curX, plotL + 58, plotR - 58);

      var grid = [0, 0.5, 1].map(function (rel) {
        var y = yForRel(rel).toFixed(1);
        var label = rel === 0 ? "0" : Math.round(rel * 100) + "%";
        return (
          '<line class="ctx-grid-line" x1="' + plotL + '" x2="' + plotR + '" y1="' + y + '" y2="' + y + '" />' +
          '<text class="ctx-axis-label" x="' + (plotL - 10) + '" y="' + (parseFloat(y) + 4) + '" text-anchor="end">' + label + "</text>"
        );
      }).join("");

      var xTicks = [1000, 250000, 500000, 750000, 1000000].map(function (t) {
        var x = xFor(t);
        var label = t === 1000 ? "1k" : lib.formatCount(t);
        return (
          '<line class="ctx-grid-line" x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + plotT + '" y2="' + plotB + '" />' +
          '<text class="ctx-axis-label" x="' + x.toFixed(1) + '" y="' + (plotB + 20) + '" text-anchor="middle">' + label + "</text>"
        );
      }).join("");

      var svg =
        '<svg class="ctx-chart-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-labelledby="' +
          ids.chartTitle + " " + ids.chartDesc + '">' +
          '<title id="' + ids.chartTitle + '">KV cache size and attention pairs versus context length</title>' +
          '<desc id="' + ids.chartDesc + '">With the current settings, at ' + group(ctxNow) +
            " tokens the KV cache is " + lib.formatBytes(m.kvBytes) +
            " and there are about " + lib.formatCount(Math.round(m.pairs)) +
            " attention pairs. The KV cache curve is a straight line; the attention pairs curve bends upward." +
          "</desc>" +
          grid + xTicks +
          '<line class="ctx-axis-line" x1="' + plotL + '" x2="' + plotR + '" y1="' + plotB + '" y2="' + plotB + '" />' +
          '<polyline class="ctx-line ctx-line--kv" points="' + kvPts.join(" ") + '" />' +
          '<polyline class="ctx-line ctx-line--pairs" points="' + attnPts.join(" ") + '" />' +
          '<line class="ctx-you-line" x1="' + curX.toFixed(1) + '" x2="' + curX.toFixed(1) + '" y1="' + plotT + '" y2="' + plotB + '" />' +
          '<circle class="ctx-dot ctx-dot--kv" cx="' + curX.toFixed(1) + '" cy="' + curKvY.toFixed(1) + '" r="5" />' +
          '<circle class="ctx-dot ctx-dot--pairs" cx="' + curX.toFixed(1) + '" cy="' + curAttnY.toFixed(1) + '" r="5" />' +
          '<text class="ctx-here-label" x="' + hereX.toFixed(1) + '" y="' + (plotT - 12) + '" text-anchor="middle">you are here</text>' +
          '<text class="ctx-axis-title" x="' + (plotL + plotW / 2) + '" y="' + (H - 8) + '" text-anchor="middle">Context length (tokens)</text>' +
          '<text class="ctx-axis-title ctx-axis-title--y" x="16" y="' + (plotT + plotH / 2) + '" text-anchor="middle" transform="rotate(-90 16 ' +
            (plotT + plotH / 2) + ')">Relative size (each curve = 100% at 1M)</text>' +
        "</svg>";

      el.chart.innerHTML = svg;

      el.chartSummary.textContent =
        "At 1,000,000 tokens with these settings: KV cache = " + lib.formatBytes(m.kvAt1M) +
        ", attention pairs ≈ " + lib.formatCount(Math.round(m.pairsAt1M)) +
        ". At your current " + group(ctxNow) + " tokens: " + lib.formatBytes(m.kvBytes) +
        " and ≈ " + lib.formatCount(Math.round(m.pairs)) + " pairs.";
    }

    function renderSummary(m) {
      el.summary.textContent =
        "With " + group(m.ctx) + " tokens this setup needs " + lib.formatBytes(m.kvBytes) +
        " of KV cache and roughly " + lib.formatCount(Math.round(m.pairs)) +
        " attention pairs. Double the context and the cache doubles — but the pairs roughly quadruple.";
    }

    /* Short, debounced status for screen readers. The long visible summary
       is deliberately not a live region: rewriting it on every slider
       "input" would queue a long announcement per step while dragging.
       This status only speaks once updates settle. */
    var statusTimer = null;

    function renderAll(opts) {
      var m = compute();
      renderControls();
      renderStats(m);
      renderMeter(m);
      renderChart(m);
      renderSummary(m);
      if (statusTimer) clearTimeout(statusTimer);
      /* The boot render passes silent (like Tokens): announcing the
         initial figures 700ms after load talks over the page for no
         user action. Control changes still announce once settled. */
      if (opts && opts.silent) return m;
      statusTimer = setTimeout(function () {
        if (!el.status) return;
        el.status.textContent =
          group(m.ctx) + " tokens: KV cache " + lib.formatBytes(m.kvBytes) +
          ", about " + lib.formatCount(Math.round(m.pairs)) + " attention pairs.";
      }, 700);
      return m;
    }

    el.ctx.addEventListener("input", function () {
      state.contextIndex = clamp(parseInt(el.ctx.value, 10) || 0, 0, CONTEXT_STEPS.length - 1);
      renderAll();
    });

    [
      { input: el.layers, key: "layers", min: 8, max: 120, fallback: 8 },
      { input: el.kvHeads, key: "kvHeads", min: 4, max: 64, fallback: 4 },
      { input: el.headDim, key: "headDim", min: 64, max: 256, fallback: 64 }
    ].forEach(function (binding) {
      binding.input.addEventListener("input", function () {
        state[binding.key] = clamp(
          parseInt(binding.input.value, 10) || binding.fallback,
          binding.min,
          binding.max
        );
        state.preset = null;
        renderAll();
      });
    });

    el.presetBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var name = btn.getAttribute("data-preset");
        var p = PRESETS[name];
        if (!p) return;
        state.layers = p.layers;
        state.kvHeads = p.kvHeads;
        state.headDim = p.headDim;
        state.preset = name;
        renderAll();
      });
    });

    el.precisionBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var bytes = parseFloat(btn.getAttribute("data-bytes"));
        if (!(bytes > 0)) return;
        state.bytes = bytes;
        state.precision = btn.getAttribute("data-precision") || "fp16";
        renderAll();
      });
    });

    /* Fine-print dialog: open, close (button / backdrop / Escape), return focus. */
    function openDialog() {
      if (!el.dialog) return;
      if (typeof el.dialog.showModal === "function") {
        if (!el.dialog.open) el.dialog.showModal();
      } else {
        el.dialog.setAttribute("open", "");
      }
      if (el.closeDeep) el.closeDeep.focus();
    }

    function closeDialog() {
      if (!el.dialog) return;
      if (typeof el.dialog.close === "function" && el.dialog.open) {
        el.dialog.close();
      } else {
        el.dialog.removeAttribute("open");
        if (el.openDeep) el.openDeep.focus();
      }
    }

    if (el.openDeep) el.openDeep.addEventListener("click", openDialog);
    if (el.closeDeep) el.closeDeep.addEventListener("click", closeDialog);
    if (el.dialog) {
      el.dialog.addEventListener("click", function (event) {
        if (event.target === el.dialog) closeDialog();
      });
      el.dialog.addEventListener("close", function () {
        if (el.openDeep) el.openDeep.focus();
      });
      /* Without showModal there is no native Escape handling; add it.
         The native modal path already closes on Escape (cancel event). */
      if (typeof el.dialog.showModal !== "function") {
        el.dialog.addEventListener("keydown", function (event) {
          if (event.key === "Escape") closeDialog();
        });
      }
    }

    renderAll({ silent: true });
  };
})();
