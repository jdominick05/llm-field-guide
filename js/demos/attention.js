(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.demos = window.LLMGuide.demos || {};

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
      desc: "Each word mostly checks the word just before it — handy for picking up short patterns like word endings and little function words.",
      matrix: [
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
      ]
    },
    subject: {
      label: "Subject tracking",
      desc: "Pronouns and verbs keep track of who the sentence is about: “it” points back to “animal”, “was” points to “it”, and “tired” still looks back to the animal.",
      matrix: [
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
      ]
    },
    content: {
      label: "Content words",
      desc: "Nouns and verbs attend to related content words wherever they are: “cross” looks at “street”, and “too” looks at “tired”, even though they are not neighbours.",
      matrix: [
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
    }
  };
  var HEAD_ORDER = ["prev", "subject", "content"];

  var MASK_NOTE_OFF = "Causal mask off: every word can peek at words ahead of it. Real text generation forbids that, so models switch those cells off — try the toggle.";
  var MASK_NOTE_ON = "Causal mask on: each word can only look backwards. Future cells (the hatched triangle) are switched off and the rest of the row is rescaled to sum to 100%.";

  function effectiveRow(row, queryIndex, masked) {
    var values = row.map(function (w, k) {
      return masked && k > queryIndex ? 0 : w;
    });
    var sum = values.reduce(function (a, b) { return a + b; }, 0);
    if (!(sum > 0)) return values;
    return values.map(function (w) { return w / sum; });
  }

  function effectiveMatrix(headKey, masked) {
    return HEADS[headKey].matrix.map(function (row, q) {
      return effectiveRow(row, q, masked);
    });
  }

  function argmaxOf(row) {
    var best = 0;
    for (var i = 1; i < row.length; i++) {
      if (row[i] > row[best]) best = i;
    }
    return best;
  }

  function cellBackground(weight) {
    var lo = [28, 37, 33];    /* --panel-2 */
    var hi = [143, 214, 180]; /* --accent  */
    var t = Math.pow(Math.min(1, Math.max(0, weight)), 0.65);
    var rgb = lo.map(function (v, i) {
      return Math.round(v + (hi[i] - v) * t);
    });
    var ink = weight >= 0.38 ? "#0e1210" : "var(--ink)";
    return "background:rgb(" + rgb.join(",") + ");color:" + ink + ";";
  }

  function pctText(weight) {
    return Math.round(weight * 100) + "%";
  }

  window.LLMGuide.demos.attention = function (root) {
    var state = {
      head: "subject",
      masked: false,
      query: 7,
      cell: { q: 7, k: 1 }
    };

    var segButtons = HEAD_ORDER.map(function (key) {
      var pressed = key === state.head ? "true" : "false";
      return '<button type="button" data-head="' + key + '" aria-pressed="' + pressed + '">' +
        HEADS[key].label + "</button>";
    }).join("");

    var chips = TOKENS.map(function (token, q) {
      var selected = q === state.query;
      return '<button type="button" class="chip att-chip' + (selected ? " is-selected" : "") +
        '" data-q="' + q + '" aria-pressed="' + selected + '" aria-label="Show where ' +
        token + " looks\">" + token + "</button>";
    }).join("");

    root.innerHTML =
      '<div class="demo-head">' +
        '<span class="demo-title">Attention · where each word looks</span>' +
        '<span class="demo-tag">Interactive demo</span>' +
      "</div>" +
      '<div class="demo-body">' +
        '<p class="att-intro">One sentence, read word by word: <em>The animal didn’t cross the street because it was too tired.</em> ' +
          "Pick a word and see where it gathers information from. Darker green means stronger attention in that row.</p>" +

        '<div class="att-controls">' +
          '<div class="seg" role="group" aria-label="Choose which attention head to view">' + segButtons + "</div>" +
          '<button type="button" class="btn btn--ghost att-mask-toggle" aria-pressed="false">Causal mask</button>' +
        "</div>" +

        '<p class="att-head-desc" aria-live="polite"></p>' +

        '<div class="att-sentence" role="group" aria-label="Sentence words. Choose a word to see where it looks">' + chips + "</div>" +

        '<div class="att-layout">' +
          '<div class="att-main">' +
            '<p class="att-readout" aria-live="polite" aria-atomic="true"></p>' +
            '<div class="att-heat-scroll"><div class="att-heatmap"></div></div>' +
            '<p class="att-mask-note"></p>' +
            '<p class="att-legend"><span class="att-legend-bar" aria-hidden="true"></span>' +
              "<span>Rows are <strong>queries</strong> (the word doing the looking); columns are <strong>keys</strong> (words being looked at). Numbers in cells are percentages — each row adds up to 100%.</span></p>" +
          "</div>" +
          '<div class="att-breakdown">' +
            '<h4 class="att-break-title"></h4>' +
            '<p class="att-break-sub"></p>' +
            '<div class="att-bars"></div>' +
          "</div>" +
        "</div>" +

        '<div class="att-qkv" aria-label="Query, key and value explained">' +
          '<div class="att-qkv-card"><div class="att-qkv-head"><span class="att-qkv-letter">Q</span> Query</div>' +
            "<p>What this token is <em>looking for</em>. “it” is looking for something it can refer to.</p></div>" +
          '<div class="att-qkv-card"><div class="att-qkv-head"><span class="att-qkv-letter">K</span> Key</div>' +
            "<p>A label on each token, saying what it offers. “animal”’s key says, roughly: living thing, subject of the sentence.</p></div>" +
          '<div class="att-qkv-card"><div class="att-qkv-head"><span class="att-qkv-letter">V</span> Value</div>' +
            "<p>The book’s actual contents — the information that gets read once a match is made.</p></div>" +
        "</div>" +
        '<p class="att-softmax">Think of a library search: your <strong>query</strong> is what you are looking for, every <strong>key</strong> is a label on a book, and the <strong>value</strong> is the book’s contents. The model scores the query against every key, turns those scores into percentages with a function called <strong>softmax</strong>, and reads that percentage of each book.</p>' +

        '<p class="demo-note">These three heads are hand-authored and simplified so you can see the idea. A real model has many heads per layer and learns its own scores from training — but each row still sums to 100%, and generation still forbids looking ahead.</p>' +
      "</div>";

    var heatmapEl = root.querySelector(".att-heatmap");
    var readoutEl = root.querySelector(".att-readout");
    var headDescEl = root.querySelector(".att-head-desc");
    var maskNoteEl = root.querySelector(".att-mask-note");
    var maskToggleEl = root.querySelector(".att-mask-toggle");
    var breakTitleEl = root.querySelector(".att-break-title");
    var breakSubEl = root.querySelector(".att-break-sub");
    var barsEl = root.querySelector(".att-bars");

    function currentMatrix() {
      return effectiveMatrix(state.head, state.masked);
    }

    function renderReadout(q, k) {
      var row = currentMatrix()[q];
      var w = row[k];
      var blocked = state.masked && k > q;
      var suffix = "";
      if (blocked) {
        suffix = " · blocked by the causal mask (it comes later)";
      } else if (k === argmaxOf(row)) {
        suffix = " · this row’s strongest look";
      } else if (w === 0) {
        suffix = " · no attention here in this head";
      }
      readoutEl.innerHTML =
        "<strong>" + TOKENS[q] + " -&gt; " + TOKENS[k] + ": " + w.toFixed(2) + "</strong>" +
        " <span>(" + pctText(w) + ")" + suffix + "</span>";
    }

    function renderHeatmap() {
      var matrix = currentMatrix();
      var html = '<div class="att-corner" aria-hidden="true">query ↓<br>key →</div>';
      TOKENS.forEach(function (token, k) {
        var colSelected = k === state.cell.k ? " is-col-selected" : "";
        html += '<div class="att-col-label' + colSelected + '">' + token + "</div>";
      });

      matrix.forEach(function (row, q) {
        var rowSelected = q === state.query;
        html += '<button type="button" class="att-row-label' + (rowSelected ? " is-selected" : "") +
          '" data-q="' + q + '" aria-pressed="' + rowSelected + '" aria-label="Show where ' +
          TOKENS[q] + ' looks">' + TOKENS[q] + "</button>";

        row.forEach(function (w, k) {
          var blocked = state.masked && k > q;
          var isCellSelected = q === state.cell.q && k === state.cell.k;
          var pct = Math.round(w * 100);
          var label = TOKENS[q] + " attending to " + TOKENS[k] + ": " + pct + " percent" +
            (blocked ? " (blocked by the causal mask)" : "");
          var inner = blocked ? "–" : (pct >= 5 ? String(pct) : (w > 0 ? "·" : ""));
          html += '<button type="button" class="att-cell' +
            (isCellSelected ? " is-selected" : "") + (blocked ? " is-masked" : "") +
            '" data-q="' + q + '" data-k="' + k + '" tabindex="' + (isCellSelected ? "0" : "-1") +
            '" aria-label="' + label + '"' +
            (blocked ? "" : ' style="' + cellBackground(w) + '"') +
            ">" + inner + "</button>";
        });
      });

      heatmapEl.innerHTML = html;
    }

    function renderBreakdown() {
      var row = currentMatrix()[state.query];
      var top = argmaxOf(row);
      breakTitleEl.textContent =
        "“" + TOKENS[state.query] + "” gathers mostly from “" + TOKENS[top] + "”";
      breakSubEl.textContent = state.masked
        ? "Row " + (state.query + 1) + " of the heatmap, with future words blocked. Percentages add up to 100%."
        : "Row " + (state.query + 1) + " of the heatmap. Percentages add up to 100%.";

      var order = row.map(function (w, k) { return k; }).sort(function (a, b) {
        return (row[b] - row[a]) || (a - b);
      });

      barsEl.innerHTML = order.map(function (k) {
        var w = row[k];
        var blocked = state.masked && k > state.query;
        var pct = w * 100;
        var pctLabel = blocked ? "blocked" : pct.toFixed(1) + "%";
        return '<div class="att-bar-row' + (k === top && !blocked ? " is-top" : "") +
          (blocked ? " is-masked" : "") + '">' +
          '<span class="att-bar-token">' + TOKENS[k] + "</span>" +
          '<span class="att-bar-track"><span class="att-bar-fill" style="width:' +
            pct.toFixed(1) + '%"></span></span>' +
          '<span class="att-bar-pct">' + pctLabel + "</span></div>";
      }).join("");
    }

    function updateSelectionClasses() {
      root.querySelectorAll(".att-chip").forEach(function (chip) {
        var q = Number(chip.getAttribute("data-q"));
        var selected = q === state.query;
        chip.classList.toggle("is-selected", selected);
        chip.setAttribute("aria-pressed", String(selected));
      });
      root.querySelectorAll(".att-row-label").forEach(function (label) {
        var q = Number(label.getAttribute("data-q"));
        var selected = q === state.query;
        label.classList.toggle("is-selected", selected);
        label.setAttribute("aria-pressed", String(selected));
      });
      root.querySelectorAll(".att-cell").forEach(function (cell) {
        var q = Number(cell.getAttribute("data-q"));
        var k = Number(cell.getAttribute("data-k"));
        var selected = q === state.cell.q && k === state.cell.k;
        cell.classList.toggle("is-selected", selected);
        cell.setAttribute("tabindex", selected ? "0" : "-1");
      });
      root.querySelectorAll(".att-col-label").forEach(function (label, k) {
        label.classList.toggle("is-col-selected", k === state.cell.k);
      });
    }

    function selectCell(q, k) {
      state.query = q;
      state.cell = { q: q, k: k };
      updateSelectionClasses();
      renderReadout(q, k);
      renderBreakdown();
    }

    function selectRow(q) {
      var top = argmaxOf(currentMatrix()[q]);
      selectCell(q, top);
    }

    function refreshAll() {
      headDescEl.textContent = HEADS[state.head].desc;
      maskNoteEl.textContent = state.masked ? MASK_NOTE_ON : MASK_NOTE_OFF;
      renderHeatmap();
      renderReadout(state.cell.q, state.cell.k);
      renderBreakdown();
    }

    /* Head selector */
    root.querySelectorAll("[data-head]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.head = btn.getAttribute("data-head");
        root.querySelectorAll("[data-head]").forEach(function (b) {
          b.setAttribute("aria-pressed", String(b === btn));
        });
        refreshAll();
      });
    });

    /* Causal mask toggle */
    maskToggleEl.addEventListener("click", function () {
      state.masked = !state.masked;
      maskToggleEl.setAttribute("aria-pressed", String(state.masked));
      refreshAll();
    });

    /* Sentence chips */
    root.querySelectorAll(".att-chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        selectRow(Number(chip.getAttribute("data-q")));
      });
      chip.addEventListener("focus", function () {
        selectRow(Number(chip.getAttribute("data-q")));
      });
    });

    /* Heatmap: row labels, cells, hover readout, keyboard navigation */
    heatmapEl.addEventListener("click", function (event) {
      var rowLabel = event.target.closest(".att-row-label");
      if (rowLabel) {
        selectRow(Number(rowLabel.getAttribute("data-q")));
        return;
      }
      var cell = event.target.closest(".att-cell");
      if (cell) {
        selectCell(
          Number(cell.getAttribute("data-q")),
          Number(cell.getAttribute("data-k"))
        );
      }
    });

    heatmapEl.addEventListener("focusin", function (event) {
      var rowLabel = event.target.closest(".att-row-label");
      if (rowLabel) {
        selectRow(Number(rowLabel.getAttribute("data-q")));
        return;
      }
      var cell = event.target.closest(".att-cell");
      if (cell) {
        selectCell(
          Number(cell.getAttribute("data-q")),
          Number(cell.getAttribute("data-k"))
        );
      }
    });

    heatmapEl.addEventListener("mouseover", function (event) {
      var cell = event.target.closest(".att-cell");
      if (cell) {
        renderReadout(
          Number(cell.getAttribute("data-q")),
          Number(cell.getAttribute("data-k"))
        );
      }
    });

    heatmapEl.addEventListener("mouseleave", function () {
      renderReadout(state.cell.q, state.cell.k);
    });

    heatmapEl.addEventListener("keydown", function (event) {
      var cell = event.target.closest(".att-cell");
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
      var next = heatmapEl.querySelector(
        '.att-cell[data-q="' + q + '"][data-k="' + k + '"]'
      );
      if (next) next.focus();
    });

    refreshAll();
  };
})();
