/*
 * Scene 05 - the transformer block.
 *
 * Classic script (file:// compatible), no dependencies, no network.
 * Registers window.LLMGuide.scenes.transformer and builds all DOM inside
 * the given root ([data-scene="transformer"]).
 *
 * One token ("it") is followed through one pre-norm transformer block:
 * residual stream in, LayerNorm, attention, residual add, LayerNorm,
 * MLP, residual add. The vector arithmetic is a teaching toy: an
 * 8-cell stream, a real mean/std normalisation, and hand-authored
 * sublayer updates. What is simplified is spelled out in the scene
 * caption, the comparison note and the fine-print dialog, which is
 * sourced from chapter 05 of guide.html.
 */
(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  /* Toy stream for the token "it" entering this block. Eight cells
   * stand in for the thousands of dimensions of a real residual
   * stream; the cells are invented, the flow between stages is not. */
  var STREAM_IN = [1.2, -0.6, 0.4, 0.9, -1.1, 0.3, 0.7, -0.2];

  /* Hand-authored sublayer updates (the delta each sublayer writes
   * back to the stream), in the same 8-cell toy space. The attention
   * update mainly strengthens the "subject" cells, because "it"
   * gathers mostly from "animal"; the MLP update is a per-token
   * rewrite that never looks at any other token. */
  var ATTENTION_DELTA = [0.5, 0.8, -0.3, 0.6, 0.4, -0.2, 0.9, 0.1];
  var MLP_DELTA = [-0.4, 0.3, 0.7, -0.5, 0.6, 0.8, -0.3, 0.4];

  /* Where "it" looks in the attention stage. Percentages match the
   * "subject tracking" head for the row "it" in scene 04. */
  var ATTENTION_LOOKS = [
    { token: "animal", pct: 62 },
    { token: "it", pct: 15 },
    { token: "because", pct: 13 },
    { token: "cross", pct: 10 }
  ];

  var STAGES = [
    {
      id: "stream-in",
      name: "Residual stream in",
      role: "The shared scratchpad arrives carrying this token's vector.",
      badge: "x"
    },
    {
      id: "norm-1",
      name: "LayerNorm",
      role: "A normalised copy is made for attention to read.",
      badge: "copy only"
    },
    {
      id: "attention",
      name: "Attention",
      role: "Gathers context from other tokens into an update.",
      badge: "writes \u0394"
    },
    {
      id: "add-1",
      name: "Residual add",
      role: "The update is added to the stream. Nothing is overwritten.",
      badge: "+ x"
    },
    {
      id: "norm-2",
      name: "LayerNorm",
      role: "A normalised copy is made for the MLP to read.",
      badge: "copy only"
    },
    {
      id: "mlp",
      name: "MLP",
      role: "Rewrites this token alone \u2014 no other token is consulted.",
      badge: "writes \u0394"
    },
    {
      id: "add-2",
      name: "Residual add",
      role: "The MLP's update joins the stream, ready for the next block.",
      badge: "+ x"
    }
  ];

  var LOSS_NOTES = {
    full:
      "Full block: both sublayers read a normalised copy and write updates back " +
      "by addition (x = x + \u0192(x)). The stream keeps everything earlier blocks " +
      "wrote, and each sublayer only has to add the new part.",
    "no-residual":
      "Teaching simplification \u2014 no residuals: the stream is replaced by each " +
      "sublayer's update instead of being edited. Whatever earlier blocks wrote " +
      "is mostly gone, and in training the gradient's direct path back to " +
      "earlier layers is gone too. A real no-residual variant would still carry " +
      "some input signal through the sublayer itself; the loss here is exaggerated.",
    "no-mlp":
      "Teaching simplification \u2014 no MLP: attention still gathers context and " +
      "writes it back, but this token is never transformed on its own. In the " +
      "common picture, the MLP step that processes knowledge stored per token " +
      "never happens, so the block mixes context without thinking about it."
  };

  function add(a, b) {
    return a.map(function (v, i) { return v + b[i]; });
  }

  function zeros(n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(0);
    return out;
  }

  /* Simplified LayerNorm: re-centre to mean 0 and scale to unit spread,
   * per token. A real LayerNorm also applies learned per-cell gains
   * and shifts; RMSNorm (used by many modern models) skips even the
   * re-centring. The dialog says so. */
  function normalise(vec) {
    var mean = vec.reduce(function (s, v) { return s + v; }, 0) / vec.length;
    var variance = vec.reduce(function (s, v) { return s + (v - mean) * (v - mean); }, 0) / vec.length;
    var spread = Math.sqrt(variance);
    if (!(spread > 0)) return zeros(vec.length);
    return vec.map(function (v) { return (v - mean) / spread; });
  }

  function pad2(v) { return v < 10 ? "0" + v : String(v); }

  function fmt(v) {
    return (v < 0 ? "-" : "+") + Math.abs(v).toFixed(2);
  }

  window.LLMGuide.scenes.transformer = function (root) {
    if (!root) return;

    var state = { step: 0, mode: "full", playing: false, timer: null };

    root.innerHTML =
      '<header class="trf-hero">' +
        '<h1 class="trf-hero-title">One token, one block, seven stops.</h1>' +
        '<p class="trf-lede">Follow the token \u201Cit\u201D along the residual stream as attention gathers context and the MLP rewrites it in place \u2014 step through, play it, or open any stage.</p>' +
      "</header>" +

      '<div class="trf-lab">' +
        '<div class="trf-lab-bar">' +
          "<span>One token through one transformer block</span>" +
          '<span class="trf-lab-tag"><span class="trf-live-dot" aria-hidden="true"></span>7 stages &middot; token &ldquo;it&rdquo;</span>' +
        "</div>" +

        '<p class="trf-context">The animal didn&rsquo;t cross the street because <strong class="trf-context-token">it</strong> was too tired. <span class="trf-context-note">We follow the highlighted token. Its stream is drawn as 8 invented cells; a real one has thousands.</span></p>' +

        '<div class="trf-transport">' +
          '<div class="trf-transport-btns">' +
            '<button type="button" class="trf-btn" data-step-back aria-label="Back: previous stage">&larr; Back</button>' +
            '<button type="button" class="trf-btn trf-btn--play" data-play aria-pressed="false">Play</button>' +
            '<button type="button" class="trf-btn" data-step-next aria-label="Next stage">Next &rarr;</button>' +
            '<button type="button" class="trf-btn" data-reset>Reset</button>' +
          "</div>" +
          '<p class="trf-progress" data-progress aria-live="polite"></p>' +
        "</div>" +

        '<div class="trf-layout">' +
          '<div class="trf-diagram">' +
            '<div class="trf-terminus"><span aria-hidden="true">&uarr;</span> Previous block writes the stream here</div>' +
            '<ol class="trf-stages" data-stages aria-label="Stages of one transformer block, top to bottom. Use the arrow keys to move between stages."></ol>' +
            '<div class="trf-terminus"><span aria-hidden="true">&darr;</span> Next block does the same again to the updated stream</div>' +
            '<p class="trf-legend">' +
              '<span class="trf-legend-item"><span class="trf-legend-line" aria-hidden="true"></span>Residual stream \u2014 one continuous line, top to bottom</span>' +
              '<span class="trf-legend-item"><span class="trf-legend-merge" aria-hidden="true">+</span>Residual add: stream + sublayer update</span>' +
            "</p>" +
          "</div>" +

          '<aside class="trf-inspect" aria-label="Stage inspector">' +
            '<p class="trf-inspect-kicker" data-insp-kicker></p>' +
            '<h2 class="trf-inspect-title" data-insp-title></h2>' +
            '<div class="trf-field"><h3>Reads</h3><p data-insp-reads></p></div>' +
            '<div class="trf-field"><h3>Does</h3><p data-insp-does></p></div>' +
            '<div class="trf-field"><h3>Writes back / leaves</h3><p data-insp-writes></p></div>' +
            '<div class="trf-extra" data-extra hidden></div>' +
            '<div class="trf-vectors" data-vectors></div>' +
          "</aside>" +
        "</div>" +

        '<section class="trf-compare" aria-labelledby="trf05-compare-title">' +
          '<h2 class="trf-compare-title" id="trf05-compare-title">Try removing a piece</h2>' +
          '<fieldset class="trf-compare-field">' +
            "<legend>Compare the full block against two removals (teaching simplifications)</legend>" +
            '<div class="trf-compare-opts">' +
              '<label class="trf-compare-opt"><input type="radio" name="trf-compare" value="full" checked> Full block</label>' +
              '<label class="trf-compare-opt"><input type="radio" name="trf-compare" value="no-residual"> No residual connections</label>' +
              '<label class="trf-compare-opt"><input type="radio" name="trf-compare" value="no-mlp"> No MLP</label>' +
            "</div>" +
          "</fieldset>" +
          '<p class="trf-loss-note" data-loss-note aria-live="polite"></p>' +
        "</section>" +
      "</div>" +

      '<div class="trf-meta">' +
        '<p class="trf-caption">Invented 8-cell vectors, one token, one block. The order \u2014 norm, sublayer, add, norm, sublayer, add \u2014 and the stream that only ever gains edits, are the real architecture. What is simplified is listed in the fine print.</p>' +
        '<div class="trf-actions">' +
          '<p class="trf-kbd-hint">Tab to a stage, then &uarr; / &darr; through the block</p>' +
          '<button type="button" class="trf-fineprint-btn" data-open-fineprint aria-haspopup="dialog">The fine print <span aria-hidden="true">+</span></button>' +
        "</div>" +
      "</div>" +

      '<dialog class="trf-dialog" data-fineprint aria-labelledby="trf05-deep-title">' +
        '<div class="trf-dialog-head">' +
          '<p class="trf-dialog-kicker">[05] The transformer block / The fine print</p>' +
          '<button type="button" class="trf-dialog-close" data-close-fineprint aria-label="Close the fine print">Close <span aria-hidden="true">&times;</span></button>' +
        "</div>" +
        '<div class="trf-dialog-scroll" tabindex="0">' +
          '<h2 id="trf05-deep-title">The block, in full.</h2>' +
          '<p class="trf-deep-lede">Stack attention, a small neural network, and a few stabilizing tricks \u2014 repeat dozens of times \u2014 and you have the architecture behind essentially every modern LLM. Each block has two sublayers: multi-head attention, which mixes information between tokens, and a feed-forward network (the MLP), which processes each token independently. Both are wrapped in residual connections and normalization, in the pre-normalization order this scene draws: <code>x &rarr; norm &rarr; attention &rarr; + x &rarr; norm &rarr; MLP &rarr; + x</code>.</p>' +

          '<section class="trf-deep-section">' +
            "<h3><span>[01]</span> The residual stream: the shared scratchpad</h3>" +
            "<p>The single most useful mental model of a transformer is the <strong>residual stream</strong>. Picture one vector per token flowing through the whole network. Every sublayer <em>reads</em> from the stream, computes something, and <em>writes</em> its result back by addition (<code>x = x + f(x)</code>). Nothing is ever overwritten; information accumulates. Attention writes in information gathered from other tokens; the MLP writes in per-token transformations.</p>" +
            "<p>This is why interpretability researchers can talk about \u201Creading\u201D a concept from the stream at layer 20: the model&rsquo;s computation is a series of incremental edits to a shared workspace. In this scene the stream is the continuous vertical line every stage hangs off \u2014 follow it from the top terminus to the bottom one.</p>" +
          "</section>" +

          '<section class="trf-deep-section">' +
            "<h3><span>[02]</span> The attention sublayer</h3>" +
            "<p>Attention is the only place in a block where information moves <em>between</em> tokens. Each token&rsquo;s normalised copy produces a query; every token&rsquo;s key is matched against it, and the token pulls in a weighted mix of values (scene 04). For \u201Cit\u201D, most of that mix comes from \u201Canimal\u201D \u2014 which is exactly the strengthening of the subject cells you see in the invented update above.</p>" +
            "<p>Real blocks run many heads in parallel, each with its own projections, and the sublayer holds roughly four <code>d&times;d</code> matrices (Q, K, V and an output projection) per block. This scene shows a single effective gather.</p>" +
          "</section>" +

          '<section class="trf-deep-section">' +
            "<h3><span>[03]</span> The MLP: where the model thinks alone</h3>" +
            "<p>The feed-forward network is typically two linear layers with a nonlinearity between them, expanding the dimension by a factor of about 4 and then projecting back. Unlike attention, it never looks across tokens \u2014 it transforms each position separately. A common (still debated) picture is that MLP layers act like key-value memories storing facts and features, while attention moves those features between positions. Both are needed: attention routes, the MLP transforms.</p>" +
            "<p>In the scene the widening is drawn at twice the stream width so it stays readable; in real blocks it is closer to four times, and the MLP carries about two-thirds of a block&rsquo;s parameters (roughly <code>d&times;4d</code> and <code>4d&times;d</code> matrices).</p>" +
          "</section>" +

          '<section class="trf-deep-section">' +
            "<h3><span>[04]</span> Normalisation and residuals: why deep stacks train at all</h3>" +
            "<p>Deep networks are hard to train: signals can explode or vanish as they pass through many layers. Normalisation (LayerNorm or RMSNorm) keeps the scale of each token&rsquo;s vector stable, and residual connections give gradients a direct path back to earlier layers. Together they are the difference between a model that trains and one that does not. Modern architectures pre-normalize (norm before each sublayer), which is simpler and more stable \u2014 the order drawn here.</p>" +
            "<p>Two details this scene simplifies: LayerNorm in a real block applies learned per-cell gains and shifts after re-centring and scaling, and RMSNorm \u2014 used by many modern models \u2014 skips the re-centring altogether. The normalisation here is the plain textbook version, applied to a copy, so the stream itself is never rescaled.</p>" +
          "</section>" +

          '<section class="trf-deep-section">' +
            "<h3><span>[05]</span> Depth: why blocks stack</h3>" +
            "<p>The same block is stacked 30, 60, 120 or more times, and the depth is where hierarchical abstraction comes from. Early blocks tend to fix up local patterns \u2014 word pieces, simple syntax; later ones work on longer-range structure and meaning. Because each block only <em>adds</em> an edit to the stream, later blocks can build on everything earlier ones wrote.</p>" +
            "<p>A parameter, by the way, is a single number the model learns. Attention, the MLP, the normalisation gains and the embedding and output tables together sum to billions of them \u2014 all adjusted by training, none written by hand. The scene&rsquo;s terminus at the bottom is the loop continuing: the updated stream enters the next block, unchanged in shape.</p>" +
          "</section>" +

          '<section class="trf-deep-section">' +
            "<h3><span>[06]</span> What this scene simplifies</h3>" +
            "<p>The stream has <strong>8 invented cells</strong> instead of the thousands of dimensions in a real model, and the attention and MLP updates are <strong>hand-authored deltas</strong>, not the output of trained weights. The attention percentages for \u201Cit\u201D are the teaching matrix from scene 04, collapsed to one effective head. The MLP&rsquo;s widening is drawn at 2&times; rather than about 4&times;, and only the start and end of it are shown as vectors.</p>" +
            "<p>The \u201Cno residuals\u201D comparison <strong>exaggerates the loss on purpose</strong>: it replaces the stream with the sublayer update alone, whereas a real variant without the shortcut would still pass input information through the sublayer&rsquo;s own computation. What is not exaggerated is the direction of the effect: without the addition, earlier information is no longer carried forward untouched, and gradients lose their direct route back.</p>" +
          "</section>" +

          '<p class="trf-deep-key"><span class="trf-deep-key-label">Key idea</span>Attention mixes <em>across</em> tokens; the MLP transforms <em>within</em> each token; the residual stream carries everything between them. Depth builds abstraction on top of that loop.</p>' +
        "</div>" +
      "</dialog>";

    var el = {
      stages: root.querySelector("[data-stages]"),
      progress: root.querySelector("[data-progress]"),
      back: root.querySelector("[data-step-back]"),
      play: root.querySelector("[data-play]"),
      next: root.querySelector("[data-step-next]"),
      reset: root.querySelector("[data-reset]"),
      kicker: root.querySelector("[data-insp-kicker]"),
      title: root.querySelector("[data-insp-title]"),
      reads: root.querySelector("[data-insp-reads]"),
      does: root.querySelector("[data-insp-does]"),
      writes: root.querySelector("[data-insp-writes]"),
      extra: root.querySelector("[data-extra]"),
      vectors: root.querySelector("[data-vectors]"),
      lossNote: root.querySelector("[data-loss-note]"),
      compareInputs: root.querySelectorAll('[name="trf-compare"]'),
      dialog: root.querySelector("[data-fineprint]"),
      openBtn: root.querySelector("[data-open-fineprint]"),
      closeBtn: root.querySelector("[data-close-fineprint]")
    };

    /* ---- Stage buttons on the continuous stream spine ---- */

    var stageButtons = STAGES.map(function (stage, i) {
      var li = document.createElement("li");
      li.className = "trf-stage-item";

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "trf-stage";
      btn.setAttribute("data-stage", stage.id);
      btn.setAttribute("data-index", String(i));

      var node = document.createElement("span");
      node.className = "trf-stage-node";
      node.setAttribute("aria-hidden", "true");
      node.textContent = pad2(i + 1);

      var main = document.createElement("span");
      main.className = "trf-stage-main";

      var head = document.createElement("span");
      head.className = "trf-stage-head";
      var name = document.createElement("span");
      name.className = "trf-stage-name";
      name.textContent = stage.name;
      var badge = document.createElement("span");
      badge.className = "trf-stage-badge";
      badge.setAttribute("data-badge", stage.id);
      badge.textContent = stage.badge;
      head.appendChild(name);
      head.appendChild(badge);

      var role = document.createElement("span");
      role.className = "trf-stage-role";
      role.textContent = stage.role;

      var done = document.createElement("span");
      done.className = "sr-only trf-stage-done";
      done.textContent = "done";

      main.appendChild(head);
      main.appendChild(role);
      btn.appendChild(node);
      btn.appendChild(main);
      btn.appendChild(done);
      li.appendChild(btn);
      el.stages.appendChild(li);

      btn.addEventListener("click", function () {
        stopPlay();
        selectStep(i);
      });
      btn.addEventListener("focus", function () {
        /* Arrow-key travel lands here; mouse users focusing by Tab get
           the same preview instead of a stale inspector. */
        if (state.step !== i) selectStep(i);
      });
      return btn;
    });

    el.stages.addEventListener("keydown", function (event) {
      var btn = event.target.closest ? event.target.closest("[data-stage]") : null;
      if (!btn) return;
      var i = Number(btn.getAttribute("data-index"));
      var next = null;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") next = i + 1;
      else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = i - 1;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = STAGES.length - 1;
      if (next === null) return;
      event.preventDefault();
      next = Math.max(0, Math.min(STAGES.length - 1, next));
      stopPlay();
      selectStep(next);
      stageButtons[next].focus();
    });

    /* ---- Vector strips ---- */

    function vectorRow(label, values, emphasised) {
      var row = document.createElement("div");
      row.className = "trf-vec-row" + (emphasised ? " is-after" : "");

      var cap = document.createElement("span");
      cap.className = "trf-vec-label";
      cap.textContent = label;
      row.appendChild(cap);

      var strip = document.createElement("span");
      strip.className = "trf-vec-strip";
      strip.setAttribute("role", "img");
      strip.setAttribute(
        "aria-label",
        label + ": " + values.map(fmt).join(", ")
      );
      values.forEach(function (v) {
        var cell = document.createElement("span");
        cell.className = "trf-vcell" + (v < 0 ? " is-neg" : "");
        cell.setAttribute("aria-hidden", "true");
        var val = document.createElement("span");
        val.className = "trf-vval";
        val.textContent = fmt(v);
        var track = document.createElement("span");
        track.className = "trf-vtrack";
        var fill = document.createElement("span");
        fill.className = "trf-vfill";
        var pct = Math.min(100, Math.abs(v) / 2 * 100);
        fill.style.width = pct / 2 + "%";
        fill.style.left = v < 0 ? 50 - pct / 2 + "%" : "50%";
        track.appendChild(fill);
        cell.appendChild(val);
        cell.appendChild(track);
        strip.appendChild(cell);
      });
      row.appendChild(strip);
      return row;
    }

    /* ---- The arithmetic for the current mode ---- */

    function computeFlow(mode) {
      var noResidual = mode === "no-residual";
      var noMlp = mode === "no-mlp";
      var norm1 = normalise(STREAM_IN);
      var afterAttnAdd = noResidual ? ATTENTION_DELTA.slice() : add(STREAM_IN, ATTENTION_DELTA);
      var norm2 = normalise(afterAttnAdd);
      var mlpDelta = noMlp ? zeros(STREAM_IN.length) : MLP_DELTA.slice();
      var afterMlpAdd = noResidual ? mlpDelta.slice() : add(afterAttnAdd, mlpDelta);
      return {
        norm1: norm1,
        afterAttnAdd: afterAttnAdd,
        norm2: norm2,
        mlpDelta: mlpDelta,
        afterMlpAdd: afterMlpAdd
      };
    }

    function renderExtra(step, flow) {
      el.extra.replaceChildren();
      el.extra.hidden = true;
      if (STAGES[step].id === "attention") {
        el.extra.hidden = false;
        var head = document.createElement("p");
        head.className = "trf-extra-title";
        head.textContent = "\u201Cit\u201D gathers mostly from:";
        el.extra.appendChild(head);
        var list = document.createElement("ul");
        list.className = "trf-looks";
        ATTENTION_LOOKS.forEach(function (look) {
          var li = document.createElement("li");
          var tok = document.createElement("span");
          tok.className = "trf-look-token";
          tok.textContent = "\u201C" + look.token + "\u201D";
          var track = document.createElement("span");
          track.className = "trf-look-track";
          track.setAttribute("aria-hidden", "true");
          var fill = document.createElement("span");
          fill.className = "trf-look-fill";
          fill.style.width = look.pct + "%";
          track.appendChild(fill);
          var pct = document.createElement("span");
          pct.className = "trf-look-pct";
          pct.textContent = look.pct + "%";
          li.appendChild(tok);
          li.appendChild(track);
          li.appendChild(pct);
          list.appendChild(li);
        });
        el.extra.appendChild(list);
        var src = document.createElement("p");
        src.className = "trf-extra-note";
        src.textContent = "Teaching percentages for one effective head (scene 04). A real block runs many heads at once.";
        el.extra.appendChild(src);
      } else if (STAGES[step].id === "mlp") {
        el.extra.hidden = false;
        var mHead = document.createElement("p");
        mHead.className = "trf-extra-title";
        mHead.textContent = "Inside the MLP: widen, transform, narrow back";
        el.extra.appendChild(mHead);
        /* Toy widening derived from the normalised copy: 16 invented
         * middle cells between the 8-cell input and the 8-cell update.
         * Bars only \u2014 the numbers that matter are in the update row. */
        var hiddenStrip = document.createElement("div");
        hiddenStrip.className = "trf-hidden-strip";
        hiddenStrip.setAttribute("aria-hidden", "true");
        for (var j = 0; j < 16; j++) {
          var hv = flow.norm2[j % 8] * 0.7 + flow.norm2[(j + 3) % 8] * 0.3;
          if (j % 2 === 1) hv = -hv * 0.6;
          var hCell = document.createElement("span");
          hCell.className = "trf-hcell" + (hv < 0 ? " is-neg" : "");
          var hFill = document.createElement("span");
          hFill.className = "trf-hfill";
          hFill.style.height = Math.min(100, Math.abs(hv) / 1.6 * 100) + "%";
          hCell.appendChild(hFill);
          hiddenStrip.appendChild(hCell);
        }
        el.extra.appendChild(hiddenStrip);
        var mNote = document.createElement("p");
        mNote.className = "trf-extra-note";
        mNote.textContent = "8 cells in, 16 invented middle cells here (about 4\u00D7 in a real block), 8-cell update out. No other token is looked at.";
        el.extra.appendChild(mNote);
      }
    }

    function stageInfo(step, mode, flow) {
      var noResidual = mode === "no-residual";
      var noMlp = mode === "no-mlp";
      switch (STAGES[step].id) {
        case "stream-in":
          return {
            reads: "\u201CIt\u201D\u2019s vector as the previous block left it (for the first block, its embedding).",
            does: "Nothing yet \u2014 this is the workspace every sublayer will read from and write back to.",
            writes: "The untouched stream passes straight down the spine to the first LayerNorm.",
            rows: [["Stream x entering the block", STREAM_IN, true]]
          };
        case "norm-1":
          return {
            reads: "A copy of the stream vector for \u201Cit\u201D.",
            does: "Re-centres the copy to mean 0 and unit spread, so attention sees a stable scale at every depth.",
            writes: "Only the normalised copy leaves, into attention. The stream itself is unchanged.",
            rows: [
              ["Stream x (unchanged)", STREAM_IN, false],
              ["Normalised copy \u2192 attention", flow.norm1, true]
            ]
          };
        case "attention":
          return {
            reads: "The normalised copy of \u201Cit\u201D, matched against every token\u2019s key.",
            does: "Gathers a weighted mix of the other tokens\u2019 values \u2014 mostly \u201Canimal\u201D \u2014 into one update vector.",
            writes: "The update (\u0394) is handed to the residual add. The stream still holds x until then.",
            rows: [
              ["Stream x (still waiting)", STREAM_IN, false],
              ["Attention update \u0394 to add", ATTENTION_DELTA, true]
            ]
          };
        case "add-1":
          return noResidual ? {
            reads: "The attention update \u2014 and, in a full block, the stream x carried by the shortcut.",
            does: "Teaching simplification: with no shortcut, the update alone <strong>replaces</strong> the stream instead of being added to it.",
            writes: "The replacement stream. What earlier blocks wrote into x is mostly gone (step to LayerNorm to see it).",
            rows: [
              ["Stream x (dropped)", STREAM_IN, false],
              ["New stream = update alone", flow.afterAttnAdd, true]
            ]
          } : {
            reads: "The stream x, carried untouched down the shortcut, plus the attention update \u0394.",
            does: "Adds them: x = x + \u0394. The shortcut is why the stream stays continuous through the block.",
            writes: "The enriched stream \u2014 still \u201Cit\u201D, now carrying what \u201Canimal\u201D and friends contributed.",
            rows: [
              ["Stream x (shortcut)", STREAM_IN, false],
              ["Attention update \u0394", ATTENTION_DELTA, false],
              ["Stream after the add", flow.afterAttnAdd, true]
            ]
          };
        case "norm-2":
          return {
            reads: "A copy of the updated stream vector for \u201Cit\u201D.",
            does: "Re-centres and rescales the copy again, so the MLP always reads a stable scale.",
            writes: "Only the normalised copy leaves, into the MLP. The stream itself is unchanged.",
            rows: [
              ["Stream after attention", flow.afterAttnAdd, false],
              ["Normalised copy \u2192 MLP", flow.norm2, true]
            ]
          };
        case "mlp":
          return noMlp ? {
            reads: "Nothing \u2014 in this comparison the whole sublayer is removed.",
            does: "Teaching simplification: \u201Cit\u201D is never transformed on its own, so no per-token processing happens in this block.",
            writes: "A zero update. The residual add below adds nothing, and the stream leaves as it entered.",
            rows: [
              ["Normalised copy (unused)", flow.norm2, false],
              ["MLP update \u0394 = 0 (removed)", flow.mlpDelta, true]
            ]
          } : {
            reads: "The normalised copy of \u201Cit\u201D \u2014 and no other token. Ever.",
            does: "Widens the copy, applies a nonlinearity, and narrows it back to an update written for this token alone.",
            writes: "The MLP update (\u0394), handed to the final residual add. The stream still holds its pre-MLP value until then.",
            rows: [
              ["Stream (still waiting)", flow.afterAttnAdd, false],
              ["MLP update \u0394 to add", flow.mlpDelta, true]
            ]
          };
        default: /* add-2 */
          if (noResidual) {
            return {
              reads: "The MLP update \u2014 the shortcut carrying the stream is removed in this comparison.",
              does: "Teaching simplification: the update alone <strong>replaces</strong> the stream again, so the block\u2019s output is just the last sublayer\u2019s delta.",
              writes: "This replacement stream leaves the block \u2014 mostly the MLP\u2019s edit, with the original \u201Cit\u201D washed out.",
              rows: [
                ["Stream before the add (dropped)", flow.afterAttnAdd, false],
                ["Stream leaving the block", flow.afterMlpAdd, true]
              ]
            };
          }
          return {
            reads: "The stream carrying attention\u2019s edit, plus the MLP update \u0394 from the shortcut.",
            does: "Adds them: x = x + \u0394. Both sublayers\u2019 edits now live in one vector; nothing was overwritten on the way.",
            writes: "The finished stream. It enters the next block, which repeats these same seven stops.",
            rows: [
              ["Stream (shortcut)", flow.afterAttnAdd, false],
              ["MLP update \u0394", flow.mlpDelta, false],
              ["Stream leaving the block", flow.afterMlpAdd, true]
            ]
          };
      }
    }

    function renderInspector() {
      var flow = computeFlow(state.mode);
      var info = stageInfo(state.step, state.mode, flow);
      var stage = STAGES[state.step];

      el.kicker.textContent =
        "Stage " + pad2(state.step + 1) + " of " + pad2(STAGES.length) +
        (state.mode === "full" ? "" : " \u00B7 comparison: " + (state.mode === "no-residual" ? "no residuals" : "no MLP"));
      el.title.textContent = stage.name;

      function setHtml(target, text) {
        /* Stage copy is ours, but the two <strong> highlights in the
           no-residual texts are intentional markup. */
        target.innerHTML = text;
      }
      setHtml(el.reads, info.reads);
      setHtml(el.does, info.does);
      setHtml(el.writes, info.writes);

      renderExtra(state.step, flow);

      el.vectors.replaceChildren();
      info.rows.forEach(function (row) {
        el.vectors.appendChild(vectorRow(row[0], row[1], row[2]));
      });
    }

    function renderDiagramState() {
      stageButtons.forEach(function (btn, i) {
        var isCurrent = i === state.step;
        var isDone = i < state.step;
        btn.classList.toggle("is-selected", isCurrent);
        btn.classList.toggle("is-done", isDone);
        if (isCurrent) btn.setAttribute("aria-current", "step");
        else btn.removeAttribute("aria-current");
        var node = btn.querySelector(".trf-stage-node");
        if (node) node.textContent = isDone ? "\u2713" : pad2(i + 1);
        var doneEl = btn.querySelector(".trf-stage-done");
        if (doneEl) doneEl.textContent = isDone ? "done" : "";
      });

      root.classList.toggle("is-no-residual", state.mode === "no-residual");
      root.classList.toggle("is-no-mlp", state.mode === "no-mlp");

      var addBadge1 = root.querySelector('[data-badge="add-1"]');
      var addBadge2 = root.querySelector('[data-badge="add-2"]');
      var mlpBadge = root.querySelector('[data-badge="mlp"]');
      var attnBadge = root.querySelector('[data-badge="attention"]');
      if (state.mode === "no-residual") {
        if (addBadge1) addBadge1.textContent = "replaces x";
        if (addBadge2) addBadge2.textContent = "replaces x";
      } else {
        if (addBadge1) addBadge1.textContent = "+ x";
        if (addBadge2) addBadge2.textContent = "+ x";
      }
      if (mlpBadge) mlpBadge.textContent = state.mode === "no-mlp" ? "removed" : "writes \u0394";
      if (attnBadge) attnBadge.textContent = state.mode === "no-mlp" ? "writes \u0394 (mixes only)" : "writes \u0394";

      el.back.disabled = state.step === 0;
      el.next.disabled = state.step === STAGES.length - 1 && !state.playing;
      el.progress.textContent =
        "Stage " + (state.step + 1) + " of " + STAGES.length + ": " + STAGES[state.step].name;
    }

    function selectStep(i) {
      state.step = Math.max(0, Math.min(STAGES.length - 1, i));
      renderDiagramState();
      renderInspector();
    }

    function renderComparison() {
      el.lossNote.textContent = LOSS_NOTES[state.mode];
      Array.prototype.forEach.call(el.compareInputs, function (input) {
        input.checked = input.value === state.mode;
      });
    }

    function refreshAll() {
      renderDiagramState();
      renderInspector();
      renderComparison();
    }

    /* ---- Transport: back / play / next / reset ---- */

    function stopPlay() {
      if (state.timer !== null) {
        window.clearInterval(state.timer);
        state.timer = null;
      }
      if (state.playing) {
        state.playing = false;
        el.play.textContent = "Play";
        el.play.setAttribute("aria-pressed", "false");
        el.play.setAttribute("aria-label", "Play through the block");
      }
      renderDiagramState();
    }

    function startPlay() {
      if (state.step >= STAGES.length - 1) selectStep(0);
      state.playing = true;
      el.play.textContent = "Pause";
      el.play.setAttribute("aria-pressed", "true");
      el.play.setAttribute("aria-label", "Pause the walkthrough");
      renderDiagramState();
      state.timer = window.setInterval(function () {
        if (!root.isConnected) { stopPlay(); return; }
        if (state.step >= STAGES.length - 1) {
          stopPlay();
          return;
        }
        selectStep(state.step + 1);
        if (state.step >= STAGES.length - 1) stopPlay();
      }, 1600);
    }

    el.play.addEventListener("click", function () {
      if (state.playing) stopPlay();
      else startPlay();
    });
    el.back.addEventListener("click", function () {
      stopPlay();
      selectStep(state.step - 1);
    });
    el.next.addEventListener("click", function () {
      stopPlay();
      selectStep(state.step + 1);
    });
    el.reset.addEventListener("click", function () {
      stopPlay();
      selectStep(0);
    });

    /* ---- Comparison radios ---- */

    Array.prototype.forEach.call(el.compareInputs, function (input) {
      input.addEventListener("change", function () {
        if (!input.checked) return;
        state.mode = input.value;
        stopPlay();
        refreshAll();
      });
    });

    /* ---- Fine-print dialog: Escape and backdrop close natively with
       showModal; focus returns to the opener either way. ---- */

    var finePrintOpener = null;
    var fallbackOpen = false;

    function returnFocus() {
      if (finePrintOpener && root.contains(finePrintOpener) && typeof finePrintOpener.focus === "function") {
        finePrintOpener.focus();
      }
      finePrintOpener = null;
    }

    function closeFinePrint() {
      if (!el.dialog) return;
      fallbackOpen = false;
      if (typeof el.dialog.close === "function" && el.dialog.open) {
        el.dialog.close();
      } else if (el.dialog.open || el.dialog.hasAttribute("open")) {
        el.dialog.removeAttribute("open");
        returnFocus();
      }
    }

    if (el.dialog && el.openBtn) {
      el.openBtn.addEventListener("click", function () {
        if (el.dialog.open) return;
        finePrintOpener = el.openBtn;
        if (typeof el.dialog.showModal === "function") {
          fallbackOpen = false;
          el.dialog.showModal();
        } else {
          fallbackOpen = true;
          el.dialog.setAttribute("open", "");
        }
        if (el.closeBtn) el.closeBtn.focus();
        if (window.LLMGuide.ui && typeof window.LLMGuide.ui.syncLock === "function") {
          window.LLMGuide.ui.syncLock();
        }
      });
      el.dialog.addEventListener("close", returnFocus);
      el.dialog.addEventListener("click", function (event) {
        if (event.target === el.dialog) closeFinePrint();
      });
      el.dialog.addEventListener("keydown", function (event) {
        if (!fallbackOpen) return;
        if (event.key === "Escape" || event.key === "Esc") {
          event.preventDefault();
          closeFinePrint();
        }
      });
      if (el.closeBtn) {
        el.closeBtn.addEventListener("click", closeFinePrint);
      }
    }

    refreshAll();
  };
})();
