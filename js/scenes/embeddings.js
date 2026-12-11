/*
 * Scene 03 - Embeddings: meaning as a visible map.
 *
 * Classic script, no modules, no dependencies. Registers
 * LLMGuide.scenes.embeddings and builds everything inside the
 * root element the shell hands it.
 *
 * The toy word vectors, group notes and arithmetic presets are reused
 * from the long-read demo in js/demos/embeddings.js. Nearest-neighbour
 * scores are computed from those vectors with cosine similarity
 * (LLMGuide.lib.cosine when present, an identical local fallback
 * otherwise) - never hard-coded.
 */
(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  /* Hand-placed 2D vectors for teaching. Clusters sit along different
     directions from the origin so cosine (direction) similarity groups
     them sensibly, and king/queen/prince/princess plus
     man/woman form rough parallelograms so the arithmetic presets work.
     label "side" says which side of the dot its name is printed on. */
  var WORDS = [
    { word: "cat", x: -0.36, y: 0.59, group: "animals", label: "right" },
    { word: "dog", x: -0.51, y: 0.46, group: "animals", label: "bottom" },
    { word: "wolf", x: -0.64, y: 0.67, group: "animals", label: "left" },
    { word: "lion", x: -0.44, y: 0.81, group: "animals", label: "top" },
    { word: "horse", x: -0.65, y: 0.50, group: "animals", label: "left" },

    { word: "king", x: 0.28, y: 0.82, group: "royalty", label: "top" },
    { word: "queen", x: 0.43, y: 0.75, group: "royalty", label: "right" },
    { word: "prince", x: 0.19, y: 0.65, group: "royalty", label: "left" },
    { word: "princess", x: 0.36, y: 0.55, group: "royalty", label: "bottom" },

    { word: "pizza", x: 0.32, y: -0.78, group: "food", label: "bottom" },
    { word: "bread", x: 0.59, y: -0.66, group: "food", label: "right" },
    { word: "apple", x: 0.58, y: -0.48, group: "food", label: "top" },
    { word: "banana", x: 0.41, y: -0.62, group: "food", label: "bottom" },

    { word: "computer", x: 0.87, y: 0.01, group: "tech", label: "top" },
    { word: "phone", x: 0.66, y: 0.18, group: "tech", label: "left" },
    { word: "algorithm", x: 0.89, y: 0.14, group: "tech", label: "top" },
    { word: "model", x: 0.72, y: 0.29, group: "tech", label: "top" },

    { word: "happy", x: -0.83, y: -0.17, group: "feelings", label: "left" },
    { word: "sad", x: -0.73, y: -0.39, group: "feelings", label: "bottom" },
    { word: "angry", x: -0.85, y: -0.31, group: "feelings", label: "left" },

    { word: "man", x: -0.28, y: -0.75, group: "people", label: "left" },
    { word: "woman", x: -0.13, y: -0.80, group: "people", label: "top" }
  ];

  var GROUP_LABELS = {
    animals: "Animals",
    royalty: "Royalty",
    food: "Food",
    tech: "Tech",
    feelings: "Feelings",
    people: "People"
  };
  var GROUP_ORDER = ["animals", "royalty", "food", "tech", "feelings", "people"];

  var GROUP_NOTES = {
    animals: "It sits in the animals neighbourhood — words for creatures that tend to appear in similar sentences.",
    royalty: "It sits among the royalty words. King, queen, prince and princess form a little parallelogram, which the arithmetic below uses.",
    food: "It sits with the other food words, even though pizza and banana have little else in common.",
    tech: "It sits with the tech words — machines and ideas about machines.",
    feelings: "It sits with the feeling words: happy, sad and angry nearby, pointing in a similar direction.",
    people: "Man and woman are the pair used for the step in the vector arithmetic below."
  };

  var PRESETS = [
    {
      a: "king", b: "man", c: "woman",
      note: "In words: take the step that turns man into woman, and apply that same step starting from king. Landing next to queen is the famous party trick."
    },
    {
      a: "prince", b: "man", c: "woman",
      note: "The same man → woman step again, this time starting from prince. It lands next to princess — just what you would expect if the step means “the female counterpart”."
    },
    {
      a: "wolf", b: "dog", c: "cat",
      note: "Here dog → wolf is a “pet to wild cousin” step. Applying that same step to cat lands next to lion, the wild cousin of a cat."
    }
  ];

  var ANALOGY_DEFAULT_EQ = "No preset chosen yet";
  var ANALOGY_DEFAULT_DETAIL =
    "Pick a preset, such as king − man + woman. We will do the subtraction and addition with the 2D coordinates on the map, draw the computed point as a star, and tell you the nearest other word to it.";
  var ANALOGY_DEFAULT_NOTE =
    "These presets work because the words were placed here to form rough parallelograms. In a real model the coordinates are learned, the space has hundreds or thousands of dimensions, and arithmetic like this works only approximately — but the idea is the same.";

  var mountCount = 0;

  window.LLMGuide.scenes.embeddings = function (root) {
    if (!root) return;
    mountCount += 1;
    var uid = "emb" + mountCount;
    var lib = window.LLMGuide.lib || null;

    function cosine(a, b) {
      if (lib && typeof lib.cosine === "function") return lib.cosine(a, b);
      var dot = a[0] * b[0] + a[1] * b[1];
      var mag = Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]);
      return mag ? dot / mag : 0;
    }

    root.innerHTML =
      '<header class="emb-hero">' +
        '<h1 class="emb-hero-title">Meaning is a place.</h1>' +
        '<p class="emb-lede">Embeddings turn arbitrary token IDs into points in a space where distance starts to mean something.</p>' +
      "</header>" +

      '<section class="emb-lab" aria-labelledby="' + uid + '-lab-title">' +
        '<div class="emb-lab-bar">' +
          '<span id="' + uid + '-lab-title">Embedding map</span>' +
          '<span class="emb-lab-tag"><span class="emb-live-dot" aria-hidden="true"></span>' +
            WORDS.length + ' toy words &middot; 2D</span>' +
        "</div>" +

        '<p class="emb-intro">Words used in similar ways get similar vectors, so &ldquo;meaning&rdquo; becomes geometry. ' +
          "<strong>Click, tap, hover or Tab to</strong> a word to see its nearest neighbours.</p>" +

        '<div class="emb-layout">' +
          '<div class="emb-plot-col">' +
            '<div class="emb-plotwrap">' +
              '<svg class="emb-svg" viewBox="0 0 540 540" role="group" ' +
                'aria-label="Scatter plot of ' + WORDS.length + ' words. Use Tab to move between words, or use the word picker."></svg>' +
            "</div>" +
            '<div class="emb-legend" aria-label="Word groups">' +
              GROUP_ORDER.map(function (g) {
                return '<span class="emb-legend-item"><span class="emb-legend-dot emb-dot--' + g + '" aria-hidden="true"></span>' + GROUP_LABELS[g] + "</span>";
              }).join("") +
            "</div>" +
            '<p class="emb-plot-note">Each dot is a word, and its position <em>is</em> its toy vector: ' +
              "the horizontal coordinate and the vertical coordinate. The axis names are invented on purpose &mdash; there is no &ldquo;animal axis&rdquo;.</p>" +
          "</div>" +

          '<div class="emb-side">' +
            '<label class="emb-select-label" for="' + uid + '-picker">Choose a word</label>' +
            '<select class="emb-select" id="' + uid + '-picker"></select>' +

            '<div class="emb-selected-head">' +
              '<span class="emb-selected-word"></span>' +
              '<span class="emb-group"><span class="emb-group-dot" aria-hidden="true"></span><span class="emb-group-name"></span></span>' +
            "</div>" +
            '<p class="emb-coords"></p>' +
            '<p class="emb-desc"></p>' +

            '<p class="emb-near-title">Nearest words by cosine similarity</p>' +
            '<div class="emb-near-list"></div>' +
            '<p class="emb-cosine-note"><strong>Cosine similarity</strong> compares direction, not distance from the origin: ' +
              "1 means exactly the same direction, 0 means unrelated directions, &minus;1 means opposite. " +
              "Bars are clamped at 0; the number beside each bar is the exact score.</p>" +
          "</div>" +
        "</div>" +

        '<div class="emb-analogy">' +
          '<div class="emb-analogy-head">' +
            '<span class="emb-analogy-title">Vector arithmetic</span>' +
            '<span class="emb-analogy-sub">same step, applied somewhere else</span>' +
          "</div>" +
          '<div class="emb-presets" role="group" aria-label="Vector arithmetic presets">' +
            PRESETS.map(function (p, i) {
              return '<button type="button" class="emb-preset-btn" data-preset="' + i + '" aria-pressed="false">' +
                p.a + " &minus; " + p.b + " + " + p.c + "</button>";
            }).join("") +
          "</div>" +
          '<p class="emb-analogy-eq"></p>' +
          '<p class="emb-analogy-detail"></p>' +
          '<p class="emb-analogy-note"></p>' +
        "</div>" +

        '<p class="sr-only emb-status" role="status" aria-live="polite"></p>' +
      "</section>" +

      '<div class="emb-meta">' +
        '<p class="emb-caption">' + WORDS.length + " words &middot; " + GROUP_ORDER.length + " groups &middot; 2 invented dimensions. " +
          "Real embeddings have hundreds or thousands of learned dimensions; the fine print explains the difference.</p>" +
        '<button class="emb-btn" type="button" data-open-deep>The fine print <span class="emb-btn-mark" aria-hidden="true">+</span></button>' +
      "</div>" +

      '<dialog class="emb-sheet emb-sheet--deep" aria-labelledby="' + uid + '-deep-title">' +
        '<div class="emb-sheet-head">' +
          '<p class="emb-sheet-kicker">[03] Embeddings / The fine print</p>' +
          '<button class="emb-sheet-close" type="button" data-close aria-label="Close the fine print">Close <span aria-hidden="true">&times;</span></button>' +
        "</div>" +
        '<div class="emb-sheet-scroll">' +
          '<h2 id="' + uid + '-deep-title">Meaning as coordinates.</h2>' +
          '<p class="emb-sheet-lede">Token IDs are arbitrary labels. Embeddings turn them into points in a high-dimensional space where distance starts to mean something. Here is the mechanism, and where this page cuts corners.</p>' +

          '<section class="emb-deep-section">' +
            "<h3><span>[01]</span> Learned vectors, not hand-written ones</h3>" +
            "<p>Inside the model, each token ID is used to look up a row in a big table called the " +
            "<strong>embedding matrix</strong>: one vector of several thousand numbers per token. These vectors are not " +
            "hand-written. They are learned during training, and the pressure that shapes them is always the same: " +
            "tokens that are useful in similar contexts get pushed to similar vectors, because that helps the model predict well. " +
            "On this page the vectors are two numbers per word, drawn as the dot&rsquo;s coordinates on the map &mdash; the shape of the idea, not the size of the real thing.</p>" +
          "</section>" +

          '<section class="emb-deep-section">' +
            "<h3><span>[02]</span> Similarity is geometry</h3>" +
            "<p>Once meaning is geometry, you can measure it. The similarity of two vectors is usually measured with " +
            "<strong>cosine similarity</strong> &mdash; the cosine of the angle between them, which ignores magnitude and ranges from " +
            "&minus;1 (opposite) through 0 (unrelated) to 1 (same direction). That is what the bars on this page compute, live, from the toy coordinates: " +
            "words pointing a similar way from the origin score near 1, however far from the origin they sit. A classic illustration: " +
            "the vector for <em>queen</em> lands near <em>king</em> &minus; <em>man</em> + <em>woman</em>. That is not because the model " +
            "&ldquo;knows&rdquo; what royalty is; it is because those relationships show up consistently in text and get encoded consistently in the space.</p>" +
          "</section>" +

          '<section class="emb-deep-section">' +
            "<h3><span>[03]</span> A map with thousands of axes</h3>" +
            "<p><strong>Analogy:</strong> a map of a city &mdash; nearby places are similar in some sense (same neighbourhood), and " +
            "directions between points carry meaning (north = up, downtown = east). An embedding space is a map with thousands of axes " +
            "instead of two, and the &ldquo;directions&rdquo; encode things like tense, gender, topic or sentiment. The dimensions have no names; " +
            "only the geometry matters. That is why the axes on this page are labelled &ldquo;invented&rdquo;: there is no animal axis, " +
            "only a horizontal and a vertical number per word.</p>" +
          "</section>" +

          '<section class="emb-deep-section">' +
            "<h3><span>[04]</span> Position: learned vectors and RoPE</h3>" +
            "<p>One more piece is needed before attention: <strong>position</strong>. Attention treats its input as a bag of tokens with no " +
            "inherent order, so the model adds positional information to the embeddings &mdash; either learned position vectors or, in most " +
            "modern models, rotary embeddings (<strong>RoPE</strong>) that rotate each vector by an amount that depends on its position. " +
            "Otherwise &ldquo;the dog bit the man&rdquo; and &ldquo;the man bit the dog&rdquo; would be indistinguishable. This map shows " +
            "token embeddings only; it does not draw the positional part.</p>" +
          "</section>" +

          '<section class="emb-deep-section">' +
            "<h3><span>[05]</span> What this page simplifies</h3>" +
            "<p>The 22 words here were <strong>placed by hand in two dimensions</strong>, so the clusters and the arithmetic parallelograms are easy to see honestly. " +
            "Real embeddings have hundreds or thousands of dimensions, nobody places them by hand, and the 2D picture is only a projection for display. " +
            "The arithmetic presets work here because the points were arranged to form rough parallelograms; in a real model the same kind of " +
            "arithmetic works only approximately. The cosine scores on this page, though, are not labels pasted on afterwards &mdash; they are computed " +
            "from the coordinates you can see.</p>" +
          "</section>" +

          '<p class="emb-deep-key"><span class="emb-deep-key-label">Key idea</span>' +
          "An embedding is a learned fingerprint of how a token is used. Similar usage, similar direction. The dimensions have no names &mdash; only the geometry matters.</p>" +

          '<p class="emb-deep-more">' +
            '<a href="guide.html#embeddings">Read the full Embeddings chapter in the current guide <span aria-hidden="true">&rarr;</span></a>' +
            '<span class="emb-deep-footnote">Scores on this page come from the toy 2D vectors, not any real model.</span>' +
          "</p>" +
        "</div>" +
      "</dialog>";

    /* ---------------------------------------------------------- *
     * Plot geometry
     * ---------------------------------------------------------- */
    var NS = "http://www.w3.org/2000/svg";
    var svg = root.querySelector(".emb-svg");
    var selectEl = root.querySelector(".emb-select");
    var selectedWordEl = root.querySelector(".emb-selected-word");
    var groupChipEl = root.querySelector(".emb-group");
    var groupDotEl = root.querySelector(".emb-group-dot");
    var groupNameEl = root.querySelector(".emb-group-name");
    var coordsEl = root.querySelector(".emb-coords");
    var descEl = root.querySelector(".emb-desc");
    var nearListEl = root.querySelector(".emb-near-list");
    var presetBtns = root.querySelectorAll(".emb-preset-btn");
    var analogyEqEl = root.querySelector(".emb-analogy-eq");
    var analogyDetailEl = root.querySelector(".emb-analogy-detail");
    var analogyNoteEl = root.querySelector(".emb-analogy-note");
    var statusEl = root.querySelector(".emb-status");
    var openDeepBtn = root.querySelector("[data-open-deep]");
    var dialog = root.querySelector(".emb-sheet--deep");
    var closeBtn = dialog ? dialog.querySelector("[data-close]") : null;

    var PLOT = { left: 46, top: 16, width: 480, height: 480, min: -1.1, max: 1.1 };

    function toX(x) {
      return PLOT.left + ((x - PLOT.min) / (PLOT.max - PLOT.min)) * PLOT.width;
    }
    function toY(y) {
      return PLOT.top + ((PLOT.max - y) / (PLOT.max - PLOT.min)) * PLOT.height;
    }
    function fmt(n) {
      return n.toFixed(2).replace("-", "−");
    }
    function byWord(word) {
      for (var i = 0; i < WORDS.length; i++) {
        if (WORDS[i].word === word) return WORDS[i];
      }
      return null;
    }
    function svgEl(tag, attrs, text) {
      var el = document.createElementNS(NS, tag);
      if (attrs) {
        Object.keys(attrs).forEach(function (key) {
          el.setAttribute(key, attrs[key]);
        });
      }
      if (text != null) el.textContent = text;
      return el;
    }
    function labelPos(side, cx, cy) {
      if (side === "left") return { x: cx - 11, y: cy + 4, anchor: "end" };
      if (side === "right") return { x: cx + 11, y: cy + 4, anchor: "start" };
      if (side === "bottom") return { x: cx, y: cy + 19, anchor: "middle" };
      return { x: cx, y: cy - 11, anchor: "middle" };
    }

    /* Title, markers, grid, axes, ticks */
    svg.appendChild(
      svgEl("title", null, "Scatter plot of 22 words placed by their two toy vector coordinates.")
    );

    var stepMarkerId = uid + "-marker-step";
    var appliedMarkerId = uid + "-marker-applied";
    var defs = svgEl("defs", null);
    [
      [stepMarkerId, "#6b8fff"],
      [appliedMarkerId, "#f0b46a"]
    ].forEach(function (pair) {
      var marker = svgEl("marker", {
        id: pair[0],
        viewBox: "0 0 10 10",
        refX: "8",
        refY: "5",
        markerWidth: "7",
        markerHeight: "7",
        orient: "auto-start-reverse",
        markerUnits: "userSpaceOnUse"
      });
      marker.appendChild(svgEl("path", { d: "M0,0 L10,5 L0,10 z", fill: pair[1] }));
      defs.appendChild(marker);
    });
    svg.appendChild(defs);

    var TICKS = [-1, -0.5, 0, 0.5, 1];
    TICKS.forEach(function (t) {
      var isZero = t === 0;
      svg.appendChild(svgEl("line", {
        x1: toX(t), y1: PLOT.top, x2: toX(t), y2: PLOT.top + PLOT.height,
        "class": isZero ? "emb-axis" : "emb-grid-line"
      }));
      svg.appendChild(svgEl("line", {
        x1: PLOT.left, y1: toY(t), x2: PLOT.left + PLOT.width, y2: toY(t),
        "class": isZero ? "emb-axis" : "emb-grid-line"
      }));
      svg.appendChild(svgEl("text", {
        x: toX(t), y: PLOT.top + PLOT.height + 18,
        "class": "emb-tick", "text-anchor": "middle"
      }, String(t)));
      svg.appendChild(svgEl("text", {
        x: PLOT.left - 8, y: toY(t),
        "class": "emb-tick", "text-anchor": "end", "dominant-baseline": "middle"
      }, String(t)));
    });

    svg.appendChild(svgEl("rect", {
      x: PLOT.left, y: PLOT.top, width: PLOT.width, height: PLOT.height,
      "class": "emb-plot-border"
    }));

    svg.appendChild(svgEl("text", {
      x: PLOT.left + PLOT.width / 2, y: PLOT.top + PLOT.height + 37,
      "class": "emb-axis-title", "text-anchor": "middle"
    }, "dimension 1 (invented for this demo) →"));

    svg.appendChild(svgEl("text", {
      x: 15, y: PLOT.top + PLOT.height / 2,
      "class": "emb-axis-title", "text-anchor": "middle",
      transform: "rotate(-90 15 " + (PLOT.top + PLOT.height / 2) + ")"
    }, "← dimension 2 (invented for this demo)"));

    /* Points (built once; selection only toggles classes + dot radius) */
    var pointsGroup = svgEl("g", { "class": "emb-points" });
    svg.appendChild(pointsGroup);

    var pointEls = {};
    WORDS.forEach(function (w) {
      var cx = toX(w.x);
      var cy = toY(w.y);
      var pos = labelPos(w.label, cx, cy);

      var g = svgEl("g", {
        "class": "emb-point emb-point--" + w.group,
        tabindex: "0",
        role: "button",
        "aria-pressed": "false",
        "aria-label":
          w.word + ", " + GROUP_LABELS[w.group] +
          ", vector (" + fmt(w.x) + ", " + fmt(w.y) + "). Press Enter to select."
      });
      g.setAttribute("data-word", w.word);

      g.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 19, "class": "emb-hit" }));
      g.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 14, "class": "emb-focus-ring" }));
      g.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 12, "class": "emb-input-ring" }));
      g.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 14, "class": "emb-ring" }));

      var dot = svgEl("circle", {
        cx: cx, cy: cy, r: 7,
        "class": "emb-dot emb-dot--" + w.group
      });
      g.appendChild(dot);

      g.appendChild(svgEl("text", {
        x: pos.x, y: pos.y,
        "class": "emb-label", "text-anchor": pos.anchor
      }, w.word));

      pointsGroup.appendChild(g);
      pointEls[w.word] = { g: g, dot: dot, data: w };
    });

    var overlay = svgEl("g", { "class": "emb-overlay", "aria-hidden": "true" });
    svg.appendChild(overlay);

    /* Word picker */
    WORDS.forEach(function (w) {
      var opt = document.createElement("option");
      opt.value = w.word;
      opt.textContent = w.word + " · " + GROUP_LABELS[w.group];
      selectEl.appendChild(opt);
    });

    /* ---------------------------------------------------------- *
     * State + rendering
     * ---------------------------------------------------------- */
    var state = { selected: null, analogyIndex: -1 };

    function announce(text) {
      if (statusEl) statusEl.textContent = text;
    }

    function clearOverlay() {
      while (overlay.firstChild) overlay.removeChild(overlay.firstChild);
      Object.keys(pointEls).forEach(function (key) {
        pointEls[key].g.classList.remove("is-input");
      });
    }

    function clearAnalogy() {
      state.analogyIndex = -1;
      clearOverlay();
      Array.prototype.forEach.call(presetBtns, function (btn) {
        btn.setAttribute("aria-pressed", "false");
      });
      analogyEqEl.textContent = ANALOGY_DEFAULT_EQ;
      analogyEqEl.classList.remove("is-active");
      analogyDetailEl.textContent = ANALOGY_DEFAULT_DETAIL;
      analogyNoteEl.textContent = ANALOGY_DEFAULT_NOTE;
    }

    function nearestTo(selected, count) {
      return WORDS.filter(function (w) {
        return w.word !== selected.word;
      }).map(function (w) {
        return {
          word: w.word,
          group: w.group,
          score: cosine([selected.x, selected.y], [w.x, w.y])
        };
      }).sort(function (a, b) {
        return b.score - a.score || a.word.localeCompare(b.word);
      }).slice(0, count);
    }

    function renderNearest(selected) {
      var scored = nearestTo(selected, 5);
      nearListEl.replaceChildren();

      scored.forEach(function (item, i) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "emb-near-row";

        /* No aria-label: the accessible name is built from the content
           so it always contains the visible rank, word and score in
           reading order (axe label-content-name-mismatch). The
           sr-only framing supplies the verb and the unit. */
        var selectVerb = document.createElement("span");
        selectVerb.className = "sr-only";
        selectVerb.textContent = "Select ";

        var rank = document.createElement("span");
        rank.className = "emb-near-rank";
        rank.textContent = String(i + 1);

        var name = document.createElement("span");
        name.className = "emb-near-word";
        name.textContent = item.word;

        var meter = document.createElement("span");
        meter.className = "emb-near-meter";
        meter.setAttribute("aria-hidden", "true");
        var fill = document.createElement("span");
        fill.className = "emb-near-fill emb-dot--" + item.group;
        fill.style.width = (Math.max(0, Math.min(1, item.score)) * 100).toFixed(1) + "%";
        meter.appendChild(fill);

        var cosineWord = document.createElement("span");
        cosineWord.className = "sr-only";
        cosineWord.textContent = ", cosine similarity ";

        var score = document.createElement("span");
        score.className = "emb-near-score";
        score.textContent = item.score.toFixed(3);

        btn.appendChild(selectVerb);
        btn.appendChild(rank);
        btn.appendChild(name);
        btn.appendChild(meter);
        btn.appendChild(cosineWord);
        btn.appendChild(score);
        btn.addEventListener("click", function () {
          selectWord(item.word, { focusPoint: true, source: "neighbour" });
        });
        nearListEl.appendChild(btn);
      });

      return scored;
    }

    function selectWord(word, options) {
      options = options || {};
      var w = byWord(word);
      if (!w) return;

      if (!options.keepAnalogy) clearAnalogy();

      state.selected = word;

      Object.keys(pointEls).forEach(function (key) {
        var entry = pointEls[key];
        var isSelected = key === word;
        entry.g.classList.toggle("is-selected", isSelected);
        entry.g.setAttribute("aria-pressed", isSelected ? "true" : "false");
        entry.dot.setAttribute("r", isSelected ? "9" : "7");
      });

      selectEl.value = word;
      selectedWordEl.textContent = w.word;
      groupDotEl.className = "emb-group-dot emb-dot--" + w.group;
      groupChipEl.setAttribute("data-group", w.group);
      groupNameEl.textContent = GROUP_LABELS[w.group];
      coordsEl.textContent = "vector = (" + fmt(w.x) + ", " + fmt(w.y) + ")";
      descEl.textContent = GROUP_NOTES[w.group];

      var scored = renderNearest(w);

      /* Hover scrubbing updates the panel silently; clicks, keys and the
         picker announce, so a screen reader is not spammed by a sweep
         of the mouse across the map. */
      if (options.source !== "hover" && scored.length) {
        announce(
          w.word + " selected, " + GROUP_LABELS[w.group] + ". Nearest: " +
          scored[0].word + ", cosine " + scored[0].score.toFixed(3) + "."
        );
      }

      if (options.focusPoint && pointEls[word]) {
        pointEls[word].g.focus();
      }
    }

    /* Point interactions: hover, click, Tab focus, Enter/Space */
    Object.keys(pointEls).forEach(function (key) {
      var g = pointEls[key].g;
      g.addEventListener("mouseenter", function () { selectWord(key, { source: "hover" }); });
      g.addEventListener("click", function () { selectWord(key, { source: "click" }); });
      g.addEventListener("focus", function () { selectWord(key, { source: "focus" }); });
      g.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          selectWord(key, { source: "key" });
        } else if (event.key === " " || event.key === "Spacebar") {
          event.preventDefault();
        }
      });
      g.addEventListener("keyup", function (event) {
        if (event.key === " " || event.key === "Spacebar") {
          event.preventDefault();
          selectWord(key, { source: "key" });
        }
      });
    });

    selectEl.addEventListener("change", function () {
      selectWord(selectEl.value, { source: "picker" });
    });

    /* ---------------------------------------------------------- *
     * Vector arithmetic overlay
     * ---------------------------------------------------------- */
    function drawArrow(x1, y1, x2, y2, className, markerId) {
      var dx = x2 - x1;
      var dy = y2 - y1;
      var len = Math.hypot(dx, dy) || 1;
      var ux = dx / len;
      var uy = dy / len;
      overlay.appendChild(svgEl("line", {
        x1: x1 + ux * 10, y1: y1 + uy * 10,
        x2: x2 - ux * 11, y2: y2 - uy * 11,
        "class": className,
        "marker-end": "url(#" + markerId + ")"
      }));
    }

    function starPoints(cx, cy, outer, inner) {
      var pts = [];
      for (var i = 0; i < 10; i++) {
        var angle = (-90 + i * 36) * Math.PI / 180;
        var r = i % 2 ? inner : outer;
        pts.push(
          (cx + r * Math.cos(angle)).toFixed(1) + "," +
          (cy + r * Math.sin(angle)).toFixed(1)
        );
      }
      return pts.join(" ");
    }

    function setAnalogy(index) {
      var preset = PRESETS[index];
      if (!preset) return;
      var A = byWord(preset.a);
      var B = byWord(preset.b);
      var C = byWord(preset.c);

      clearOverlay();
      state.analogyIndex = index;

      Array.prototype.forEach.call(presetBtns, function (btn, i) {
        btn.setAttribute("aria-pressed", i === index ? "true" : "false");
      });
      [preset.a, preset.b, preset.c].forEach(function (word) {
        if (pointEls[word]) pointEls[word].g.classList.add("is-input");
      });

      var R = [A.x - B.x + C.x, A.y - B.y + C.y];
      var rx = toX(R[0]);
      var ry = toY(R[1]);

      drawArrow(toX(B.x), toY(B.y), toX(C.x), toY(C.y),
        "emb-arrow-line emb-arrow-line--step", stepMarkerId);
      drawArrow(toX(A.x), toY(A.y), rx, ry,
        "emb-arrow-line emb-arrow-line--applied", appliedMarkerId);

      overlay.appendChild(svgEl("circle", {
        cx: rx, cy: ry, r: 16, "class": "emb-star-ring"
      }));
      overlay.appendChild(svgEl("polygon", {
        points: starPoints(rx, ry, 12, 5), "class": "emb-star"
      }));

      var inputs = [preset.a, preset.b, preset.c];
      var nearest = WORDS.filter(function (w) {
        return inputs.indexOf(w.word) === -1;
      }).map(function (w) {
        return {
          word: w.word,
          dist: Math.hypot(R[0] - w.x, R[1] - w.y),
          score: cosine(R, [w.x, w.y])
        };
      }).sort(function (a, b) {
        return a.dist - b.dist || b.score - a.score;
      })[0];

      analogyEqEl.textContent =
        preset.a + " − " + preset.b + " + " + preset.c +
        " = (" + fmt(R[0]) + ", " + fmt(R[1]) + ")";
      analogyEqEl.classList.add("is-active");

      analogyDetailEl.textContent =
        "The amber star is that computed point. The blue arrow is the " +
        preset.b + " → " + preset.c + " step, redrawn in amber starting from " + preset.a + ". " +
        "The nearest other word to the star is " + nearest.word +
        " (distance " + nearest.dist.toFixed(2) + " plot units, cosine " +
        nearest.score.toFixed(3) + "). " +
        preset.a + ", " + preset.b + " and " + preset.c +
        " are excluded from that search.";

      analogyNoteEl.textContent = preset.note;

      announce(
        analogyEqEl.textContent + ". Nearest other word: " + nearest.word +
        ", cosine " + nearest.score.toFixed(3) + "."
      );
    }

    Array.prototype.forEach.call(presetBtns, function (btn) {
      btn.addEventListener("click", function () {
        setAnalogy(Number(btn.getAttribute("data-preset")));
      });
    });

    /* ---------------------------------------------------------- *
     * Fine-print drawer
     * ---------------------------------------------------------- */
    var lastOpener = null;

    function returnFocus() {
      if (lastOpener && document.contains(lastOpener)) {
        lastOpener.focus();
      }
      lastOpener = null;
    }

    function openDialog() {
      if (!dialog) return;
      lastOpener = openDeepBtn;
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
      if (closeBtn) closeBtn.focus();
    }

    function closeDialog() {
      if (!dialog) return;
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
        returnFocus();
      }
    }

    if (openDeepBtn) openDeepBtn.addEventListener("click", openDialog);
    if (closeBtn) {
      closeBtn.addEventListener("click", function () { closeDialog(); });
    }
    if (dialog) {
      /* Native Escape fires cancel/close; return focus either way. */
      dialog.addEventListener("close", returnFocus);
      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) closeDialog();
      });
    }

    clearAnalogy();
    selectWord("dog", { source: "init" });
  };
})();
