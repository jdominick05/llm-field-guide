/*
 * Scene 04 - attention heatmap.
 *
 * Classic script (file:// compatible), no dependencies, no network.
 * Registers window.LLMGuide.scenes.attention and builds all DOM inside
 * the given root ([data-scene="attention"]).
 *
 * The sentence, the three hand-authored matrices and the effective-row
 * logic are reused from js/demos/attention.js. The full Q/K/V,
 * multi-head and cost explanation lives in the fine-print dialog,
 * sourced from chapter 04 of the old guide.
 */
(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  /* Per-mount counter so every mount's ids are unique (a second mount
     or test harness mounting the scene twice cannot collide). */
  var instanceCount = 0;

  var TOKENS = [
    "The", "animal", "didn't", "cross", "the", "street",
    "because", "it", "was", "too", "tired"
  ];

  /* Hand-authored attention matrices: rows = query token, columns = key
   * token, each row sums to 1. Small leftovers are normalised at runtime,
   * so rounding never breaks the "adds up to 100%" promise. */
  var HEADS = {
    prev: {
      label: "Previous token",
      desc: "Each word mostly checks the word just before it — handy for picking up short patterns like word endings and little function words."
    },
    subject: {
      label: "Subject tracking",
      desc: "Pronouns and verbs keep track of who the sentence is about: “it” points back to “animal”, “was” points to “it”, and “tired” still looks back to the animal."
    },
    content: {
      label: "Content words",
      desc: "Nouns and verbs attend to related content words wherever they are: “cross” looks at “street”, and “too” looks at “tired”, even though they are not neighbours."
    }
  };
  var MATRICES = {
    prev: [
      [1.00, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0.85, 0.15, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0.10, 0.85, 0.05, 0, 0, 0, 0, 0, 0, 0, 0],
      [0.03, 0.10, 0.82, 0.05, 0, 0, 0, 0, 0, 0, 0],
      [0.03, 0, 0.10, 0.82, 0.05, 0, 0, 0, 0, 0, 0],
      [0.03, 0, 0, 0.10, 0.82, 0.05, 0, 0, 0, 0, 0],
      [0.03, 0, 0, 0, 0.10, 0.82, 0.05, 0, 0, 0, 0],
      [0.03, 0, 0, 0, 0, 0.10, 0.82, 0.05, 0, 0, 0],
      [0.03, 0, 0, 0, 0, 0, 0.10, 0.82, 0.05, 0, 0],
      [0.03, 0, 0, 0, 0, 0, 0, 0.10, 0.82, 0.05, 0],
      [0.03, 0, 0, 0, 0, 0, 0, 0, 0.10, 0.82, 0.05]
    ],
    subject: [
      [0.60, 0.30, 0.10, 0, 0, 0, 0, 0, 0, 0, 0],
      [0.20, 0.55, 0.15, 0.10, 0, 0, 0, 0, 0, 0, 0],
      [0.10, 0.70, 0.10, 0.10, 0, 0, 0, 0, 0, 0, 0],
      [0, 0.50, 0.25, 0.10, 0, 0.15, 0, 0, 0, 0, 0],
      [0, 0.10, 0, 0.25, 0.20, 0.45, 0, 0, 0, 0, 0],
      [0, 0.10, 0, 0.40, 0.20, 0.30, 0, 0, 0, 0, 0],
      [0, 0, 0.20, 0.35, 0, 0.20, 0.25, 0, 0, 0, 0],
      [0, 0.62, 0, 0.10, 0, 0, 0.13, 0.15, 0, 0, 0],
      [0, 0.25, 0, 0, 0, 0, 0.10, 0.55, 0.10, 0, 0],
      [0, 0.15, 0, 0, 0, 0, 0, 0.20, 0.30, 0.35, 0],
      [0, 0.40, 0, 0, 0, 0, 0, 0.25, 0.20, 0.10, 0.05]
    ],
    content: [
      [0.30, 0.50, 0, 0.20, 0, 0, 0, 0, 0, 0, 0],
      [0, 0.25, 0, 0.35, 0, 0.25, 0, 0, 0, 0, 0.15],
      [0, 0.15, 0.15, 0.60, 0, 0.10, 0, 0, 0, 0, 0],
      [0, 0.20, 0.25, 0.10, 0, 0.45, 0, 0, 0, 0, 0],
      [0, 0, 0, 0.25, 0.20, 0.55, 0, 0, 0, 0, 0],
      [0, 0.10, 0, 0.45, 0.20, 0.25, 0, 0, 0, 0, 0],
      [0, 0, 0, 0.25, 0, 0.15, 0.20, 0.20, 0, 0, 0.20],
      [0, 0.30, 0, 0, 0, 0, 0.20, 0.20, 0, 0, 0.30],
      [0, 0, 0, 0, 0, 0, 0, 0.25, 0.20, 0.20, 0.35],
      [0, 0, 0, 0, 0, 0, 0, 0, 0.15, 0.20, 0.65],
      [0, 0.25, 0, 0, 0, 0, 0, 0.15, 0.10, 0.40, 0.10]
    ]
  };
  var HEAD_ORDER = ["prev", "subject", "content"];

  var MASK_NOTE_OFF =
    "Causal mask off: every word can peek at words ahead of it. Real text generation forbids that, so models switch those cells off — try the toggle.";
  var MASK_NOTE_ON =
    "Causal mask on: each word can only look backwards. Future cells (the hatched triangle marked ×) are switched off and the rest of the row is rescaled to sum to 100%.";

  function effectiveRow(row, queryIndex, masked) {
    var values = row.map(function (w, k) {
      return masked && k > queryIndex ? 0 : w;
    });
    var sum = values.reduce(function (a, b) { return a + b; }, 0);
    if (!(sum > 0)) return values;
    return values.map(function (w) { return w / sum; });
  }

  function effectiveMatrix(headKey, masked) {
    return MATRICES[headKey].map(function (row, q) {
      return effectiveRow(row, q, masked);
    });
  }

  /* Largest-remainder rounding: turn a row of weights (summing to 1)
     into integer units (100 for whole percents, 1000 for tenths) that
     sum to exactly `units`, so the displayed percentages of every row
     — including masked rows — add up to exactly 100. Plain Math.round per
     cell can drift a row to 99% or 101%. Ties break toward the larger
     raw share, then the earlier column; zero-weight cells (including
     masked future cells) never receive a remainder unit, because the
     deficit is no larger than the number of non-zero fractional parts. */
  function percentUnits(row, units) {
    var total = row.reduce(function (a, b) { return a + b; }, 0);
    if (!(total > 0)) return row.map(function () { return 0; });
    var raw = row.map(function (w) { return (w / total) * units; });
    var out = raw.map(function (v) { return Math.floor(v); });
    var deficit = units - out.reduce(function (a, b) { return a + b; }, 0);
    var order = row.map(function (_w, k) { return k; }).sort(function (a, b) {
      var fa = raw[a] - Math.floor(raw[a]);
      var fb = raw[b] - Math.floor(raw[b]);
      return (fb - fa) || (raw[b] - raw[a]) || (a - b);
    });
    for (var i = 0; i < deficit; i++) {
      var k = order[i % order.length];
      out[k] += 1;
    }
    return out;
  }

  function argmaxOf(row) {
    var best = 0;
    for (var i = 1; i < row.length; i++) {
      if (row[i] > row[best]) best = i;
    }
    return best;
  }

  /* Blue fill on the dark panel: pale for a whisper, bright for a stare.
   * Ink flips at the fill luminance where pure black and pure white both
   * pass 4.5:1, so the percentage stays legible at every weight (value is
   * never carried by colour alone — the number is always in the cell or
   * the inspector). */
  function luminance(rgb) {
    var lin = rgb.map(function (v) {
      var c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }

  function cellStyle(weight) {
    var lo = [34, 38, 48];
    var hi = [107, 143, 255];
    var t = Math.pow(Math.min(1, Math.max(0, weight)), 0.6);
    var rgb = lo.map(function (v, i) {
      return Math.round(v + (hi[i] - v) * t);
    });
    var ink = luminance(rgb) >= 0.18 ? "#000000" : "#ffffff";
    return { background: "rgb(" + rgb.join(",") + ")", color: ink };
  }

  function pad2(v) { return v < 10 ? "0" + v : String(v); }

  window.LLMGuide.scenes.attention = function (root) {
    instanceCount += 1;
    var uid = "att" + instanceCount + "-";
    var sentenceLabelId = uid + "sentence-label";
    var deepTitleId = uid + "deep-title";

    var state = {
      head: "subject",
      masked: false,
      query: 7,
      cell: { q: 7, k: 1 }
    };

    root.innerHTML =
      '<header class="att-hero">' +
        '<h1 class="att-hero-title">Every word looks somewhere.</h1>' +
        '<p class="att-lede">Attention lets every token gather information from the tokens around it — pick a word and see where it looks.</p>' +
      "</header>" +
      '<div class="att-lab">' +
        '<div class="att-lab-bar">' +
          '<span>Where each word looks</span>' +
          '<span class="att-lab-tag"><span class="att-live-dot" aria-hidden="true"></span>11 tokens &middot; 3 heads</span>' +
        "</div>" +

        '<div class="att-controls">' +
          '<div class="att-seg" role="group" aria-label="Choose which attention head to view"></div>' +
          '<button type="button" class="att-mask-toggle" aria-pressed="false">' +
            'Causal mask <span class="att-mask-state">Off</span>' +
          "</button>" +
        "</div>" +

        '<p class="att-head-desc" aria-live="polite"></p>' +

        '<p class="att-sentence-label" id="' + sentenceLabelId + '">The animal didn&rsquo;t cross the street because it was too tired. Pick a word:</p>' +
        '<div class="att-sentence" role="group" aria-labelledby="' + sentenceLabelId + '"></div>' +

        '<div class="att-layout">' +
          '<div class="att-main">' +
            '<div class="att-heat-wrap">' +
              '<div class="att-heatmap" role="group" aria-label="Attention heatmap. Rows are query tokens, columns are key tokens. Use the arrow keys to move between cells."></div>' +
            "</div>" +
            '<p class="att-legend">' +
              '<span class="att-legend-item"><span class="att-legend-bar" aria-hidden="true"></span>Stronger fill = more attention</span>' +
              '<span class="att-legend-item"><span class="att-legend-hatch" aria-hidden="true">&times;</span>Future cell blocked by the causal mask</span>' +
              "<span>Rows are <strong>queries</strong> (doing the looking); columns are <strong>keys</strong> (being looked at).</span>" +
            "</p>" +
          "</div>" +

          '<aside class="att-inspect" aria-label="Cell and row inspector">' +
            '<p class="att-inspect-kicker">Cell inspector</p>' +
            '<p class="att-cell-pair" aria-live="polite" aria-atomic="true"></p>' +
            '<p class="att-cell-pct"><span class="att-cell-pct-num"></span><span class="att-cell-pct-note"></span></p>' +
            '<p class="att-cell-rowline"></p>' +
            '<div class="att-breakdown">' +
              '<h2 class="att-break-title"></h2>' +
              '<p class="att-break-sub"></p>' +
              '<div class="att-bars"></div>' +
            "</div>" +
          "</aside>" +
        "</div>" +

        '<p class="att-mask-note" aria-live="polite"></p>' +
      "</div>" +

      '<div class="att-meta">' +
        '<p class="att-caption">One sentence, read word by word. Numbers in the heatmap are percentages: each row adds up to 100%, with or without the causal mask.</p>' +
        '<div class="att-actions">' +
          '<p class="att-kbd-hint">Arrow keys move through tokens and cells &middot; Home / End jump to the ends</p>' +
          '<button type="button" class="att-fineprint-btn">The fine print <span aria-hidden="true">+</span></button>' +
        "</div>" +
      "</div>" +

      '<dialog class="att-dialog" aria-labelledby="' + deepTitleId + '">' +
        '<div class="att-dialog-head">' +
          '<p class="att-dialog-kicker">[04] Attention / The fine print</p>' +
          '<button type="button" class="att-dialog-close" aria-label="Close the fine print">Close <span aria-hidden="true">&times;</span></button>' +
        "</div>" +
        '<div class="att-dialog-scroll" tabindex="0">' +
          '<h2 id="' + deepTitleId + '">How attention really works.</h2>' +
          '<p class="att-deep-lede">Consider the word <em>bank</em>. In &ldquo;I sat by the river bank&rdquo; it means something different from &ldquo;I deposited money at the bank&rdquo;. A token&rsquo;s embedding is a fixed starting point; its meaning in context has to be assembled from its neighbours. Attention is how that assembly happens, and it is the heart of the transformer.</p>' +

          '<section class="att-deep-section">' +
            "<h3><span>[01]</span> Query, key, value — the library search</h3>" +
            "<p>Each token produces three vectors, using three learned projection matrices. The <strong>query (Q)</strong> is what this token is looking for — the search phrase. The <strong>key (K)</strong> is what this token offers — the label on the book&rsquo;s spine. The <strong>value (V)</strong> is the actual content this token will hand over if it is chosen — the book itself.</p>" +
            "<p>You compare your query with every key (a dot product — large when the two vectors point the same way), scale the results so they behave, and run them through a softmax so they become weights that sum to one. Then you take a weighted average of all the values. In one line: <code>softmax(QK<sup>T</sup>/&radic;d<sub>k</sub>)&middot;V</code>. That is the entire operation. Everything else is bookkeeping.</p>" +
            "<p>You walk into a library asking &ldquo;something about the Roman empire&rdquo; (your query). Every book has a title (key). You rank titles by how well they match your question, then read a blend of the books, weighted by how relevant each one seemed (values). You do not read one book; you read a mixture. Attention is that mixture, done for every token at once.</p>" +
            "<p>In this scene&rsquo;s terms: &ldquo;it&rdquo; is a query looking for something it can refer to, &ldquo;animal&rdquo;&rsquo;s key advertises a living subject, and the value is the information &ldquo;animal&rdquo; actually hands over once the match is made.</p>" +
          "</section>" +

          '<section class="att-deep-section">' +
            "<h3><span>[02]</span> Causal masking</h3>" +
            "<p><strong>Causal masking.</strong> A model trained to predict the next token must not peek at tokens that come later. Before the softmax, scores for future positions are set to minus infinity, so their weight becomes zero. The result is the triangular attention pattern you can see in this scene: each token attends only to itself and its past. Generation still forbids looking ahead, even when the toggle above is off for teaching.</p>" +
          "</section>" +

          '<section class="att-deep-section">' +
            "<h3><span>[03]</span> Multiple heads</h3>" +
            "<p><strong>Multiple heads.</strong> One attention pattern is not enough. Transformers run many <em>heads</em> in parallel, each with its own Q/K/V projections and its own small dimension. One head might track the previous token, another might link pronouns to nouns, another might group words by topic. Their outputs are concatenated and mixed by a final projection. The three heads above — previous token, subject tracking and content words — are a teaching miniature of that idea.</p>" +
          "</section>" +

          '<section class="att-deep-section">' +
            "<h3><span>[04]</span> Quadratic cost</h3>" +
            "<p><strong>Quadratic cost.</strong> Every token compares itself with every other token, so doubling the context roughly quadruples the attention work. This is why long context is expensive, and why researchers are so fond of sparse and sliding-window attention variants.</p>" +
          "</section>" +

          '<section class="att-deep-section">' +
            "<h3><span>[05]</span> What this page simplifies</h3>" +
            "<p>These three matrices are <strong>hand-authored for teaching</strong>, then normalised at runtime so small leftovers never break the promise that each row adds up to 100%. A real model has many heads per layer and learns its own scores from training — its percentages come from a softmax over query&ndash;key scores, not from a table written by a person. But the shape of the idea is the same: every row still sums to 100%, and generation still forbids looking ahead.</p>" +
          "</section>" +

          '<p class="att-deep-key"><span class="att-deep-key-label">Key idea</span>Attention is a learned, content-based weighted average: each token asks a question, matches it against every past token&rsquo;s label, and pulls in a mix of their contents. It is the only place in a transformer where information moves <em>between</em> tokens.</p>' +
        "</div>" +
      "</dialog>";

    var segEl = root.querySelector(".att-seg");
    var sentenceEl = root.querySelector(".att-sentence");
    var heatmapEl = root.querySelector(".att-heatmap");
    var headDescEl = root.querySelector(".att-head-desc");
    var maskNoteEl = root.querySelector(".att-mask-note");
    var maskToggleEl = root.querySelector(".att-mask-toggle");
    var maskStateEl = root.querySelector(".att-mask-state");
    var cellPairEl = root.querySelector(".att-cell-pair");
    var cellPctNumEl = root.querySelector(".att-cell-pct-num");
    var cellPctNoteEl = root.querySelector(".att-cell-pct-note");
    var cellRowlineEl = root.querySelector(".att-cell-rowline");
    var breakTitleEl = root.querySelector(".att-break-title");
    var breakSubEl = root.querySelector(".att-break-sub");
    var barsEl = root.querySelector(".att-bars");
    var dialogEl = root.querySelector(".att-dialog");
    var openFineEl = root.querySelector(".att-fineprint-btn");
    var closeFineEl = root.querySelector(".att-dialog-close");

    /* ---- Build controls ---- */
    var headButtons = HEAD_ORDER.map(function (key) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "att-head-btn";
      btn.setAttribute("data-head", key);
      btn.setAttribute("aria-pressed", String(key === state.head));
      btn.textContent = HEADS[key].label;
      segEl.appendChild(btn);
      btn.addEventListener("click", function () {
        state.head = key;
        headButtons.forEach(function (b) {
          b.setAttribute("aria-pressed", String(b === btn));
        });
        refreshAll();
      });
      return btn;
    });

    var chips = TOKENS.map(function (token, q) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "att-chip";
      btn.setAttribute("data-q", String(q));
      btn.setAttribute("aria-pressed", String(q === state.query));
      btn.tabIndex = q === state.query ? 0 : -1;
      var word = document.createElement("span");
      word.className = "att-chip-word";
      word.textContent = token;
      /* Position number is a visual cross-reference to the heatmap row;
       * the token word itself is the accessible name. */
      var no = document.createElement("span");
      no.className = "att-chip-no";
      no.setAttribute("aria-hidden", "true");
      no.textContent = pad2(q + 1);
      btn.appendChild(word);
      btn.appendChild(no);
      sentenceEl.appendChild(btn);
      btn.addEventListener("click", function () { selectRow(q); });
      btn.addEventListener("focus", function () { selectRow(q); });
      btn.addEventListener("keydown", function (event) {
        var next = null;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = q + 1;
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = q - 1;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = TOKENS.length - 1;
        if (next === null) return;
        event.preventDefault();
        next = Math.max(0, Math.min(TOKENS.length - 1, next));
        chips[next].focus();
      });
      return btn;
    });

    /* ---- Build heatmap once; refresh mutates styles/text/classes ---- */
    var corner = document.createElement("div");
    corner.className = "att-corner";
    corner.setAttribute("aria-hidden", "true");
    corner.innerHTML = "query &darr;<br>key &rarr;";
    heatmapEl.appendChild(corner);

    var colLabels = TOKENS.map(function (token) {
      var el = document.createElement("div");
      el.className = "att-col-label";
      el.setAttribute("aria-hidden", "true");
      el.textContent = token;
      heatmapEl.appendChild(el);
      return el;
    });

    var rowLabels = [];
    var cells = [];
    TOKENS.forEach(function (token, q) {
      var rowLabel = document.createElement("button");
      rowLabel.type = "button";
      rowLabel.className = "att-row-label";
      rowLabel.setAttribute("data-q", String(q));
      rowLabel.setAttribute("aria-pressed", String(q === state.query));
      rowLabel.setAttribute("tabindex", "-1");
      rowLabel.setAttribute("aria-label", "Show where " + token + " looks");
      rowLabel.textContent = token;
      heatmapEl.appendChild(rowLabel);
      rowLabels.push(rowLabel);

      var rowCells = [];
      TOKENS.forEach(function (keyToken, k) {
        var cell = document.createElement("button");
        cell.type = "button";
        cell.className = "att-cell";
        cell.setAttribute("data-q", String(q));
        cell.setAttribute("data-k", String(k));
        cell.setAttribute("aria-label", token + " attending to " + keyToken);
        cell.tabIndex = q === state.cell.q && k === state.cell.k ? 0 : -1;
        heatmapEl.appendChild(cell);
        rowCells.push(cell);
      });
      cells.push(rowCells);
    });

    function currentMatrix() {
      return effectiveMatrix(state.head, state.masked);
    }

    function updateHeatmap() {
      var matrix = currentMatrix();
      var pctRows = matrix.map(function (row) { return percentUnits(row, 100); });
      for (var q = 0; q < TOKENS.length; q++) {
        var row = matrix[q] || [];
        for (var k = 0; k < TOKENS.length; k++) {
          var w = row[k] || 0;
          var cell = cells[q][k];
          var blocked = state.masked && k > q;
          var pct = pctRows[q][k];
          cell.classList.toggle("is-masked", blocked);
          cell.classList.toggle("is-selected", q === state.cell.q && k === state.cell.k);
          cell.classList.toggle("is-in-row", q === state.query);
          cell.classList.toggle("is-in-col", k === state.cell.k);
          cell.tabIndex = q === state.cell.q && k === state.cell.k ? 0 : -1;
          if (blocked) {
            cell.removeAttribute("style");
            cell.textContent = "×";
          } else {
            var style = cellStyle(w);
            cell.style.background = style.background;
            cell.style.color = style.color;
            cell.textContent = pct >= 1 ? pct + "%" : w > 0 ? "·" : "";
          }
          cell.setAttribute(
            "aria-label",
            TOKENS[q] + " attending to " + TOKENS[k] + ": " + pct + " percent" +
              (blocked ? " (blocked by the causal mask)" : "")
          );
        }
      }
      colLabels.forEach(function (el, k) {
        el.classList.toggle("is-col-selected", k === state.cell.k);
      });
      rowLabels.forEach(function (el, q) {
        var selected = q === state.query;
        el.classList.toggle("is-selected", selected);
        el.setAttribute("aria-pressed", String(selected));
      });
      chips.forEach(function (chip, q) {
        var selected = q === state.query;
        chip.classList.toggle("is-selected", selected);
        chip.setAttribute("aria-pressed", String(selected));
        chip.tabIndex = selected ? 0 : -1;
      });
    }

    function renderInspector(q, k) {
      var matrix = currentMatrix();
      var row = matrix[q] || [];
      var w = row[k] || 0;
      var blocked = state.masked && k > q;
      var top = argmaxOf(matrix[state.query]);
      var note;
      if (blocked) note = "blocked by the causal mask — it comes later";
      else if (k === argmaxOf(row)) note = "this row’s strongest look";
      else if (w === 0) note = "no attention here in this head";
      else note = "of this row’s attention";

      cellPairEl.textContent = "";
      var qWord = document.createElement("span");
      qWord.className = "att-pair-q";
      qWord.textContent = "“" + TOKENS[q] + "”";
      var arrow = document.createElement("span");
      arrow.className = "att-pair-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = " → ";
      var kWord = document.createElement("span");
      kWord.className = "att-pair-k";
      kWord.textContent = "“" + TOKENS[k] + "”";
      cellPairEl.appendChild(qWord);
      cellPairEl.appendChild(arrow);
      cellPairEl.appendChild(kWord);

      cellPctNumEl.textContent = percentUnits(row, 100)[k] + "%";
      cellPctNoteEl.textContent = blocked
        ? "0.00 of the row · " + note
        : w.toFixed(2) + " of the row · " + note;

      var selectedRow = matrix[state.query];
      var selectedPct = percentUnits(selectedRow, 100);
      cellRowlineEl.textContent =
        "Query row “" + TOKENS[state.query] + "” adds up to " +
        selectedPct.reduce(function (a, b) { return a + b; }, 0) + "% · strongest look: “" +
        TOKENS[top] + "” at " + selectedPct[top] + "%";
    }

    function renderBreakdown() {
      var row = currentMatrix()[state.query];
      var top = argmaxOf(row);
      breakTitleEl.textContent =
        "“" + TOKENS[state.query] + "” gathers mostly from “" + TOKENS[top] + "”";
      var tenthUnits = percentUnits(row, 1000);
      breakSubEl.textContent =
        "Row " + (state.query + 1) + " of " + TOKENS.length +
        (state.masked ? ", future words blocked by the causal mask" : "") +
        ". Percentages add up to " +
        (tenthUnits.reduce(function (a, b) { return a + b; }, 0) / 10).toFixed(1) + "%.";

      var order = TOKENS.map(function (_token, k) { return k; }).sort(function (a, b) {
        return ((row[b] || 0) - (row[a] || 0)) || (a - b);
      });

      barsEl.replaceChildren();
      order.forEach(function (k) {
        var w = row[k] || 0;
        var blocked = state.masked && k > state.query;
        var rowEl = document.createElement("div");
        rowEl.className = "att-bar-row" +
          (k === top && !blocked ? " is-top" : "") +
          (blocked ? " is-masked" : "");
        var tokenEl = document.createElement("span");
        tokenEl.className = "att-bar-token";
        tokenEl.textContent = TOKENS[k];
        var track = document.createElement("span");
        track.className = "att-bar-track";
        track.setAttribute("aria-hidden", "true");
        var fill = document.createElement("span");
        fill.className = "att-bar-fill";
        fill.style.width = (w * 100).toFixed(1) + "%";
        track.appendChild(fill);
        var pctEl = document.createElement("span");
        pctEl.className = "att-bar-pct";
        pctEl.textContent = blocked ? "blocked" : (tenthUnits[k] / 10).toFixed(1) + "%";
        rowEl.appendChild(tokenEl);
        rowEl.appendChild(track);
        rowEl.appendChild(pctEl);
        barsEl.appendChild(rowEl);
      });
    }

    function selectCell(q, k) {
      state.query = q;
      state.cell = { q: q, k: k };
      updateHeatmap();
      renderInspector(q, k);
      renderBreakdown();
    }

    function selectRow(q) {
      var top = argmaxOf(currentMatrix()[q]);
      selectCell(q, top);
    }

    function refreshAll() {
      headDescEl.textContent = HEADS[state.head].desc;
      maskNoteEl.textContent = state.masked ? MASK_NOTE_ON : MASK_NOTE_OFF;
      maskStateEl.textContent = state.masked ? "On" : "Off";
      updateHeatmap();
      renderInspector(state.cell.q, state.cell.k);
      renderBreakdown();
    }

    /* Causal mask toggle */
    maskToggleEl.addEventListener("click", function () {
      state.masked = !state.masked;
      maskToggleEl.setAttribute("aria-pressed", String(state.masked));
      refreshAll();
    });

    function cellFromEvent(event) {
      var target = event.target;
      if (!target || !target.closest) return null;
      return target.closest(".att-cell");
    }

    heatmapEl.addEventListener("click", function (event) {
      var rowLabel = event.target.closest ? event.target.closest(".att-row-label") : null;
      if (rowLabel) {
        selectRow(Number(rowLabel.getAttribute("data-q")));
        return;
      }
      var cell = cellFromEvent(event);
      if (cell) {
        selectCell(
          Number(cell.getAttribute("data-q")),
          Number(cell.getAttribute("data-k"))
        );
      }
    });

    heatmapEl.addEventListener("focusin", function (event) {
      var rowLabel = event.target.closest ? event.target.closest(".att-row-label") : null;
      if (rowLabel) {
        selectRow(Number(rowLabel.getAttribute("data-q")));
        return;
      }
      var cell = cellFromEvent(event);
      if (cell) {
        selectCell(
          Number(cell.getAttribute("data-q")),
          Number(cell.getAttribute("data-k"))
        );
      }
    });

    /* Hover previews the cell readout without moving the selection. */
    heatmapEl.addEventListener("pointerover", function (event) {
      var cell = cellFromEvent(event);
      if (cell) {
        renderInspector(
          Number(cell.getAttribute("data-q")),
          Number(cell.getAttribute("data-k"))
        );
      }
    });
    heatmapEl.addEventListener("pointerleave", function () {
      renderInspector(state.cell.q, state.cell.k);
    });

    heatmapEl.addEventListener("keydown", function (event) {
      var cell = cellFromEvent(event);
      if (!cell) return;
      var q = Number(cell.getAttribute("data-q"));
      var k = Number(cell.getAttribute("data-k"));
      var n = TOKENS.length;
      var handled = true;
      if (event.key === "ArrowRight") k = Math.min(n - 1, k + 1);
      else if (event.key === "ArrowLeft") k = Math.max(0, k - 1);
      else if (event.key === "ArrowDown") q = Math.min(n - 1, q + 1);
      else if (event.key === "ArrowUp") q = Math.max(0, q - 1);
      else if (event.key === "Home") k = 0;
      else if (event.key === "End") k = n - 1;
      else handled = false;
      if (!handled) return;
      event.preventDefault();
      selectCell(q, k);
      cells[q][k].focus();
    });

    /* Fine-print dialog: backdrop click and Escape close natively /
     * via the dialog click, and focus returns to the opener. */
    function openDialog() {
      if (typeof dialogEl.showModal === "function") {
        if (!dialogEl.open) dialogEl.showModal();
      } else {
        dialogEl.setAttribute("open", "");
      }
      closeFineEl.focus();
    }
    function closeDialog() {
      if (typeof dialogEl.close === "function" && dialogEl.open) {
        dialogEl.close();
      } else {
        dialogEl.removeAttribute("open");
      }
    }
    openFineEl.addEventListener("click", openDialog);
    closeFineEl.addEventListener("click", closeDialog);
    dialogEl.addEventListener("click", function (event) {
      if (event.target === dialogEl) closeDialog();
    });
    dialogEl.addEventListener("close", function () {
      openFineEl.focus();
    });

    refreshAll();
  };
})();
