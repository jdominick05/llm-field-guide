(function () {
  "use strict";
  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.demos = window.LLMGuide.demos || {};

  var instanceCount = 0;

  /* Doubling steps from 1k to 1M tokens — log-ish spacing for the slider. */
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

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  window.LLMGuide.demos.context = function (root) {
    if (!root) return;
    var lib = window.LLMGuide.lib;
    if (!lib) {
      root.innerHTML =
        '<div class="demo-head"><span class="demo-title">Context window &amp; KV cache</span></div>' +
        '<div class="demo-body"><p class="demo-note">The shared helpers (js/lib.js) did not load, so this demo cannot run.</p></div>';
      return;
    }

    instanceCount += 1;
    var uid = instanceCount;
    var ids = {
      context: "context-length-" + uid,
      layers: "context-layers-" + uid,
      kvheads: "context-kvheads-" + uid,
      headdim: "context-headdim-" + uid,
      precisionLabel: "context-precision-label-" + uid,
      chartTitle: "context-chart-title-" + uid,
      chartDesc: "context-chart-desc-" + uid
    };

    var state = {
      contextIndex: 5, /* 32,000 */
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
      <div class="demo-head">
        <span class="demo-title">Context window &amp; KV cache — why long context is expensive</span>
        <span class="demo-tag">Interactive</span>
      </div>
      <div class="demo-body c-body">
        <p class="c-intro">
          To write the next token, a model looks back at every token so far. For each layer and
          each <strong>head</strong> (a small sub-network that matches tokens up), it stores two
          things per past token &mdash; a <strong>Key</strong> (“what I contain”) and a
          <strong>Value</strong> (“what to pass on”) &mdash; so it does not recompute them at every
          step. That stored copy is the <strong>KV cache</strong>. It grows with every token,
          and the looking-back itself grows even faster. Try the sliders:
        </p>

        <div class="c-presets" role="group" aria-label="Illustrative model-size presets">
          <span class="c-control-label">Illustrative presets</span>
          <button type="button" class="btn btn--ghost c-preset-btn" data-preset="small" aria-pressed="true">Small open model</button>
          <button type="button" class="btn btn--ghost c-preset-btn" data-preset="large" aria-pressed="false">Large open model</button>
          <button type="button" class="btn btn--ghost c-preset-btn" data-preset="frontier" aria-pressed="false">Frontier-style</button>
          <span class="c-preset-note">Presets set layers, KV heads and head width only &mdash; illustrative sizes, not any real model&rsquo;s actual specs.</span>
        </div>

        <section class="c-panel" aria-label="Context and model-size controls">
          <div class="range-row">
            <label for="${ids.context}">Context length
              <span class="c-hint">Tokens in the window; doubles each step</span>
            </label>
            <input id="${ids.context}" type="range" min="0" max="10" step="1" value="5" />
            <output data-out="context" for="${ids.context}">32.0k</output>
          </div>
          <div class="c-ticks" aria-hidden="true"><span style="left:0%">1k</span><span style="left:30%">8k</span><span style="left:50%">32k</span><span style="left:70%">128k</span><span style="left:90%">512k</span><span style="left:100%">1M tokens</span></div>

          <div class="range-row">
            <label for="${ids.layers}">Layers
              <span class="c-hint">Transformer blocks stacked on top of each other</span>
            </label>
            <input id="${ids.layers}" type="range" min="8" max="120" step="1" value="32" />
            <output data-out="layers" for="${ids.layers}">32</output>
          </div>

          <div class="range-row">
            <label for="${ids.kvheads}">KV heads
              <span class="c-hint">Key/Value heads actually stored (GQA)</span>
            </label>
            <input id="${ids.kvheads}" type="range" min="4" max="64" step="1" value="8" />
            <output data-out="kvHeads" for="${ids.kvheads}">8</output>
          </div>
          <p class="c-gqa-note">
            Many models use <strong>grouped-query attention (GQA)</strong>: several query heads share
            one stored KV head. That is why the KV-head count can be far smaller than the number of
            query heads &mdash; and why the cache shrinks.
          </p>

          <div class="range-row">
            <label for="${ids.headdim}">Head width
              <span class="c-hint">Numbers stored per Key/Value head</span>
            </label>
            <input id="${ids.headdim}" type="range" min="64" max="256" step="1" value="128" />
            <output data-out="headDim" for="${ids.headdim}">128</output>
          </div>

          <div class="c-precision-row">
            <span class="c-control-label" id="${ids.precisionLabel}">Precision for cached numbers</span>
            <div class="seg" role="group" aria-labelledby="${ids.precisionLabel}">
              <button type="button" data-precision="fp16" data-bytes="2" aria-pressed="true">FP16 · 2 bytes</button>
              <button type="button" data-precision="fp8" data-bytes="1" aria-pressed="false">FP8 · 1 byte</button>
              <button type="button" data-precision="int4" data-bytes="0.5" aria-pressed="false">INT4 · ½ byte</button>
            </div>
            <span class="c-precision-note">Fewer bytes per number = smaller cache, slightly rougher arithmetic.</span>
          </div>
        </section>

        <div class="grid-3 c-stats">
          <div class="stat">
            <div class="stat-value" data-stat="kvBytes">&mdash;</div>
            <div class="stat-label">KV cache size</div>
            <div class="c-stat-detail" data-stat-detail="kvBytes"></div>
          </div>
          <div class="stat">
            <div class="stat-value" data-stat="pairs">&mdash;</div>
            <div class="stat-label">Attention pairs (approx.)</div>
            <div class="c-stat-detail" data-stat-detail="pairs"></div>
          </div>
          <div class="stat">
            <div class="stat-value" data-stat="perToken">&mdash;</div>
            <div class="stat-label">Cache cost per token</div>
            <div class="c-stat-detail" data-stat-detail="perToken"></div>
          </div>
        </div>

        <p class="c-formula" data-formula aria-label="KV cache arithmetic"></p>

        <div class="c-panel c-meter-panel">
          <div class="c-meter-head">
            <span class="c-control-label">Share of one 80 GB GPU&rsquo;s memory</span>
            <strong class="c-meter-value" data-meter-value></strong>
          </div>
          <div class="meter" data-meter role="progressbar" aria-label="KV cache size as a share of 80 GB" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <span data-meter-fill></span>
          </div>
          <p class="c-meter-note" data-meter-note></p>
        </div>

        <section class="c-panel c-chart-panel" aria-label="Growth chart">
          <h3 class="c-chart-title">Straight line vs. curve</h3>
          <div class="c-legend">
            <span class="c-legend-item"><span class="c-swatch c-swatch--kv" aria-hidden="true"></span>KV cache size &mdash; grows linearly</span>
            <span class="c-legend-item"><span class="c-swatch c-swatch--pairs" aria-hidden="true"></span>Attention pairs &mdash; grows quadratically</span>
          </div>
          <div class="c-chart-scroll" tabindex="0" aria-label="Chart of KV cache size and attention pairs versus context length. A text summary follows the chart.">
            <div data-chart></div>
          </div>
          <p class="c-chart-summary" data-chart-summary></p>
          <p class="c-chart-note">
            Both curves are scaled to their own value at 1M tokens so their <em>shapes</em> can be compared.
            The dashed vertical line is your current context length.
          </p>
        </section>

        <p class="c-summary" data-summary aria-live="polite"></p>

        <ul class="c-notes">
          <li>The <strong>KV cache</strong> stores the Keys and Values of past tokens so the model does not recompute them at every step &mdash; a big speed win while generating.</li>
          <li>Cache size grows <strong>linearly</strong> with context: every token costs the same extra slice (see &ldquo;cache cost per token&rdquo;), so doubling the context doubles the cache.</li>
          <li><strong>Attention itself grows quadratically</strong>: each new token is compared with all previous ones, giving roughly context&sup2; &divide; 2 pairs. Doubling the context roughly quadruples the pairs &mdash; that is the straight line vs. the curve above.</li>
          <li>That pair of costs is why long context is expensive, and why techniques exist: <strong>GQA</strong> shares KV heads, <strong>quantization</strong> (FP8, INT4) stores each number in fewer bytes, and <strong>sparse attention</strong> lets tokens skip most comparisons.</li>
          <li>All numbers here are <strong>illustrative arithmetic</strong> with invented settings &mdash; useful for seeing the growth shapes, not a spec sheet for any real model or GPU.</li>
        </ul>
      </div>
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
      presetBtns: root.querySelectorAll("[data-preset]"),
      precisionBtns: root.querySelectorAll("[data-precision]")
    };

    var precisionLabel = function (id) {
      for (var i = 0; i < PRECISIONS.length; i++) {
        if (PRECISIONS[i].id === id) return PRECISIONS[i].label;
      }
      return "FP16 · 2 bytes";
    };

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
      if (share >= 10) return share.toFixed(1) + "%";
      if (share >= 1) return share.toFixed(1) + "%";
      return share.toFixed(2) + "%";
    }

    function renderControls() {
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
      el.meter.setAttribute("aria-valuetext", fmtShare(m.share) + " of 80 GB");
      el.meterValue.textContent = fmtShare(m.share);
      if (m.share > 100) {
        el.meterNote.textContent =
          "Over 100% means this cache alone would not fit in 80 GB — before model weights or anything else. That is the long-context wall.";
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
          '<line class="c-grid-line" x1="' + plotL + '" x2="' + plotR + '" y1="' + y + '" y2="' + y + '" />' +
          '<text class="c-axis-label" x="' + (plotL - 10) + '" y="' + (parseFloat(y) + 4) + '" text-anchor="end">' + label + "</text>"
        );
      }).join("");

      var xTicks = [1000, 250000, 500000, 750000, 1000000].map(function (t) {
        var x = xFor(t);
        var label = t === 1000 ? "1k" : lib.formatCount(t);
        return (
          '<line class="c-grid-line" x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + plotT + '" y2="' + plotB + '" />' +
          '<text class="c-axis-label" x="' + x.toFixed(1) + '" y="' + (plotB + 20) + '" text-anchor="middle">' + label + "</text>"
        );
      }).join("");

      var svg =
        '<svg class="c-chart-svg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-labelledby="' +
          ids.chartTitle + " " + ids.chartDesc + '">' +
          '<title id="' + ids.chartTitle + '">KV cache size and attention pairs versus context length</title>' +
          '<desc id="' + ids.chartDesc + '">With the current settings, at ' + group(ctxNow) +
            " tokens the KV cache is " + lib.formatBytes(m.kvBytes) +
            " and there are about " + lib.formatCount(Math.round(m.pairs)) +
            " attention pairs. The KV cache curve is a straight line; the attention pairs curve bends upward." +
          "</desc>" +
          grid + xTicks +
          '<line class="c-axis-line" x1="' + plotL + '" x2="' + plotR + '" y1="' + plotB + '" y2="' + plotB + '" />' +
          '<polyline class="c-line c-line--kv" points="' + kvPts.join(" ") + '" />' +
          '<polyline class="c-line c-line--pairs" points="' + attnPts.join(" ") + '" />' +
          '<line class="c-you-line" x1="' + curX.toFixed(1) + '" x2="' + curX.toFixed(1) + '" y1="' + plotT + '" y2="' + plotB + '" />' +
          '<circle class="c-dot c-dot--kv" cx="' + curX.toFixed(1) + '" cy="' + curKvY.toFixed(1) + '" r="5" />' +
          '<circle class="c-dot c-dot--pairs" cx="' + curX.toFixed(1) + '" cy="' + curAttnY.toFixed(1) + '" r="5" />' +
          '<text class="c-here-label" x="' + hereX.toFixed(1) + '" y="' + (plotT - 12) + '" text-anchor="middle">you are here</text>' +
          '<text class="c-axis-title" x="' + (plotL + plotW / 2) + '" y="' + (H - 8) + '" text-anchor="middle">Context length (tokens)</text>' +
          '<text class="c-axis-title c-axis-title--y" x="16" y="' + (plotT + plotH / 2) + '" text-anchor="middle" transform="rotate(-90 16 ' +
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

    function renderAll() {
      var m = compute();
      renderControls();
      renderStats(m);
      renderMeter(m);
      renderChart(m);
      renderSummary(m);
      return m;
    }

    function clearPreset() {
      state.preset = null;
    }

    el.ctx.addEventListener("input", function () {
      state.contextIndex = clamp(parseInt(el.ctx.value, 10) || 0, 0, CONTEXT_STEPS.length - 1);
      el.ctx.value = String(state.contextIndex);
      renderAll();
    });

    [el.layers, el.kvHeads, el.headDim].forEach(function (input) {
      input.addEventListener("input", function () {
        state.layers = clamp(parseInt(el.layers.value, 10) || 8, 8, 120);
        state.kvHeads = clamp(parseInt(el.kvHeads.value, 10) || 4, 4, 64);
        state.headDim = clamp(parseInt(el.headDim.value, 10) || 64, 64, 256);
        clearPreset();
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
        el.layers.value = String(state.layers);
        el.kvHeads.value = String(state.kvHeads);
        el.headDim.value = String(state.headDim);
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

    renderAll();
  };
})();
