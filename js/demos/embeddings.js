(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.demos = window.LLMGuide.demos || {};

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
    "Pick a preset, such as king − man + woman. We will do the subtraction and addition with the 2D coordinates above, draw the computed point as a star, and tell you the nearest other word to it.";
  var ANALOGY_DEFAULT_NOTE =
    "These presets work because the words were placed here to form rough parallelograms. In a real model the coordinates are learned, the space has hundreds or thousands of dimensions, and arithmetic like this works only approximately — but the idea is the same.";

  window.LLMGuide.demos.embeddings = function (root) {
    var lib = window.LLMGuide.lib;
    if (!lib) {
      root.textContent = "This demo needs the shared library, which did not load.";
      return;
    }

    root.innerHTML =
      '<div class="demo-head">' +
        '<span class="demo-title">Try it &middot; Embeddings &mdash; meaning as geometry</span>' +
        '<span class="demo-tag">2D map</span>' +
      "</div>" +
      '<div class="demo-body ev-body">' +
        '<p class="ev-intro">A model turns every word into a list of numbers called a <strong>vector</strong>. ' +
          "Words used in similar ways end up with similar vectors, so &ldquo;meaning&rdquo; becomes geometry: similar words sit near each other, pointing in similar directions. " +
          "This is a toy map of 22 words in just two dimensions. <strong>Click, tap, hover or Tab to</strong> a word to see its nearest neighbours.</p>" +

        '<div class="ev-layout">' +
          '<div class="ev-plot-col">' +
            '<div class="ev-plotwrap">' +
              '<svg class="ev-svg" viewBox="0 0 540 540" role="group" ' +
                'aria-label="Scatter plot of 22 words. Use Tab to move between words, or use the word picker."></svg>' +
            "</div>" +
            '<div class="ev-legend" aria-label="Word groups">' +
              '<span class="ev-legend-item"><span class="ev-legend-dot ev-dot--animals"></span>Animals</span>' +
              '<span class="ev-legend-item"><span class="ev-legend-dot ev-dot--royalty"></span>Royalty</span>' +
              '<span class="ev-legend-item"><span class="ev-legend-dot ev-dot--food"></span>Food</span>' +
              '<span class="ev-legend-item"><span class="ev-legend-dot ev-dot--tech"></span>Tech</span>' +
              '<span class="ev-legend-item"><span class="ev-legend-dot ev-dot--feelings"></span>Feelings</span>' +
              '<span class="ev-legend-item"><span class="ev-legend-dot ev-dot--people"></span>People</span>' +
            "</div>" +
            '<p class="demo-note ev-plot-note">Each dot is a word, and its position <em>is</em> its toy vector: ' +
              "the horizontal coordinate and the vertical coordinate. The axis names are invented on purpose &mdash; there is no &ldquo;animal axis&rdquo;.</p>" +
          "</div>" +

          '<div class="ev-side">' +
            '<label class="ev-select-label" for="ev-word-picker">Choose a word</label>' +
            '<select class="ev-select" id="ev-word-picker"></select>' +

            '<div class="ev-selected-head">' +
              '<span class="ev-selected-word"></span>' +
              '<span class="ev-group"><span class="ev-group-dot"></span><span class="ev-group-name"></span></span>' +
            "</div>" +
            '<p class="ev-coords"></p>' +
            '<p class="ev-desc"></p>' +

            '<p class="ev-near-title">Nearest words by cosine similarity</p>' +
            '<div class="ev-near-list"></div>' +
            '<p class="ev-cosine-note"><strong>Cosine similarity</strong> compares direction, not distance from the origin: ' +
              "1 means exactly the same direction, 0 means unrelated directions, &minus;1 means opposite. Bars show the score, clamped at 0.</p>" +
          "</div>" +
        "</div>" +

        '<div class="ev-analogy">' +
          '<div class="ev-analogy-head">' +
            '<span class="ev-analogy-title">Vector arithmetic</span>' +
            '<span class="ev-analogy-sub">same step, applied somewhere else</span>' +
          "</div>" +
          '<div class="btn-row ev-presets" role="group" aria-label="Vector arithmetic presets">' +
            '<button type="button" class="btn btn--ghost ev-preset-btn" data-preset="0" aria-pressed="false">king &minus; man + woman</button>' +
            '<button type="button" class="btn btn--ghost ev-preset-btn" data-preset="1" aria-pressed="false">prince &minus; man + woman</button>' +
            '<button type="button" class="btn btn--ghost ev-preset-btn" data-preset="2" aria-pressed="false">wolf &minus; dog + cat</button>' +
          "</div>" +
          '<p class="ev-analogy-eq"></p>' +
          '<p class="ev-analogy-detail"></p>' +
          '<p class="ev-analogy-note"></p>' +
        "</div>" +

        '<p class="demo-note ev-footnote">Real embeddings have <strong>hundreds or thousands of dimensions</strong>, not two, ' +
          "and nobody places them by hand: they are learned during training, nudged a little each time the model guesses well or badly. " +
          "The 2D picture here is only a projection for display, and the words were placed by hand for this page so the clusters and the arithmetic are easy to see honestly.</p>" +
      "</div>";

    /* ---------------------------------------------------------- *
     * Plot geometry
     * ---------------------------------------------------------- */
    var NS = "http://www.w3.org/2000/svg";
    var svg = root.querySelector(".ev-svg");
    var selectEl = root.querySelector(".ev-select");
    var selectedWordEl = root.querySelector(".ev-selected-word");
    var groupDotEl = root.querySelector(".ev-group-dot");
    var groupNameEl = root.querySelector(".ev-group-name");
    var coordsEl = root.querySelector(".ev-coords");
    var descEl = root.querySelector(".ev-desc");
    var nearListEl = root.querySelector(".ev-near-list");
    var presetBtns = root.querySelectorAll(".ev-preset-btn");
    var analogyEqEl = root.querySelector(".ev-analogy-eq");
    var analogyDetailEl = root.querySelector(".ev-analogy-detail");
    var analogyNoteEl = root.querySelector(".ev-analogy-note");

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

    var defs = svgEl("defs", null);
    [
      ["ev-marker-step", "#8fb8f0"],
      ["ev-marker-applied", "#f0b46a"]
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
        "class": isZero ? "ev-axis" : "ev-grid-line"
      }));
      svg.appendChild(svgEl("line", {
        x1: PLOT.left, y1: toY(t), x2: PLOT.left + PLOT.width, y2: toY(t),
        "class": isZero ? "ev-axis" : "ev-grid-line"
      }));
      svg.appendChild(svgEl("text", {
        x: toX(t), y: PLOT.top + PLOT.height + 18,
        "class": "ev-tick", "text-anchor": "middle"
      }, String(t)));
      svg.appendChild(svgEl("text", {
        x: PLOT.left - 8, y: toY(t),
        "class": "ev-tick", "text-anchor": "end", "dominant-baseline": "middle"
      }, String(t)));
    });

    svg.appendChild(svgEl("rect", {
      x: PLOT.left, y: PLOT.top, width: PLOT.width, height: PLOT.height,
      "class": "ev-plot-border"
    }));

    svg.appendChild(svgEl("text", {
      x: PLOT.left + PLOT.width / 2, y: PLOT.top + PLOT.height + 37,
      "class": "ev-axis-title", "text-anchor": "middle"
    }, "dimension 1 (invented for this demo) →"));

    svg.appendChild(svgEl("text", {
      x: 15, y: PLOT.top + PLOT.height / 2,
      "class": "ev-axis-title", "text-anchor": "middle",
      transform: "rotate(-90 15 " + (PLOT.top + PLOT.height / 2) + ")"
    }, "← dimension 2 (invented for this demo)"));

    /* Points (built once; selection only toggles classes + dot radius) */
    var pointsGroup = svgEl("g", { "class": "ev-points" });
    svg.appendChild(pointsGroup);

    var pointEls = {};
    WORDS.forEach(function (w) {
      var cx = toX(w.x);
      var cy = toY(w.y);
      var pos = labelPos(w.label, cx, cy);

      var g = svgEl("g", {
        "class": "ev-point ev-point--" + w.group,
        tabindex: "0",
        role: "button",
        "aria-pressed": "false",
        "aria-label":
          w.word + ", " + GROUP_LABELS[w.group] +
          ", vector (" + fmt(w.x) + ", " + fmt(w.y) + "). Press Enter to select."
      });
      g.setAttribute("data-word", w.word);

      g.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 19, "class": "ev-hit" }));
      g.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 14, "class": "ev-focus-ring" }));
      g.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 12, "class": "ev-input-ring" }));
      g.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 14, "class": "ev-ring" }));

      var dot = svgEl("circle", {
        cx: cx, cy: cy, r: 7,
        "class": "ev-dot ev-dot--" + w.group
      });
      g.appendChild(dot);

      g.appendChild(svgEl("text", {
        x: pos.x, y: pos.y,
        "class": "ev-label", "text-anchor": pos.anchor
      }, w.word));

      pointsGroup.appendChild(g);
      pointEls[w.word] = { g: g, dot: dot, data: w };
    });

    var overlay = svgEl("g", { "class": "ev-overlay", "aria-hidden": "true" });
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

    function renderNearest(selected) {
      var scored = WORDS.filter(function (w) {
        return w.word !== selected.word;
      }).map(function (w) {
        return {
          word: w.word,
          group: w.group,
          score: lib.cosine([selected.x, selected.y], [w.x, w.y])
        };
      }).sort(function (a, b) {
        return b.score - a.score || a.word.localeCompare(b.word);
      }).slice(0, 5);

      nearListEl.replaceChildren();

      scored.forEach(function (item, i) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ev-near-row";
        btn.setAttribute(
          "aria-label",
          "Select " + item.word + ", cosine similarity " + item.score.toFixed(3)
        );

        var rank = document.createElement("span");
        rank.className = "ev-near-rank";
        rank.textContent = String(i + 1);

        var name = document.createElement("span");
        name.className = "ev-near-word";
        name.textContent = item.word;

        var meter = document.createElement("span");
        meter.className = "meter ev-near-meter";
        meter.setAttribute("aria-hidden", "true");
        var fill = document.createElement("span");
        fill.style.width = (Math.max(0, Math.min(1, item.score)) * 100).toFixed(1) + "%";
        meter.appendChild(fill);

        var score = document.createElement("span");
        score.className = "ev-near-score";
        score.textContent = item.score.toFixed(3);

        btn.appendChild(rank);
        btn.appendChild(name);
        btn.appendChild(meter);
        btn.appendChild(score);
        btn.addEventListener("click", function () {
          selectWord(item.word, { focusPoint: true });
        });
        nearListEl.appendChild(btn);
      });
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
      groupDotEl.className = "ev-group-dot ev-dot--" + w.group;
      groupNameEl.textContent = GROUP_LABELS[w.group];
      coordsEl.textContent = "vector = (" + fmt(w.x) + ", " + fmt(w.y) + ")";
      descEl.textContent = GROUP_NOTES[w.group];

      renderNearest(w);

      if (options.focusPoint && pointEls[word]) {
        pointEls[word].g.focus();
      }
    }

    /* Point interactions: hover, click, Tab focus, Enter/Space */
    Object.keys(pointEls).forEach(function (key) {
      var g = pointEls[key].g;
      g.addEventListener("mouseenter", function () { selectWord(key); });
      g.addEventListener("click", function () { selectWord(key); });
      g.addEventListener("focus", function () { selectWord(key); });
      g.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          selectWord(key);
        } else if (event.key === " " || event.key === "Spacebar") {
          event.preventDefault();
        }
      });
      g.addEventListener("keyup", function (event) {
        if (event.key === " " || event.key === "Spacebar") {
          event.preventDefault();
          selectWord(key);
        }
      });
    });

    selectEl.addEventListener("change", function () {
      selectWord(selectEl.value);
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
        "ev-arrow-line ev-arrow-line--step", "ev-marker-step");
      drawArrow(toX(A.x), toY(A.y), rx, ry,
        "ev-arrow-line ev-arrow-line--applied", "ev-marker-applied");

      overlay.appendChild(svgEl("circle", {
        cx: rx, cy: ry, r: 16, "class": "ev-star-ring"
      }));
      overlay.appendChild(svgEl("polygon", {
        points: starPoints(rx, ry, 12, 5), "class": "ev-star"
      }));

      var inputs = [preset.a, preset.b, preset.c];
      var nearest = WORDS.filter(function (w) {
        return inputs.indexOf(w.word) === -1;
      }).map(function (w) {
        return {
          word: w.word,
          dist: Math.hypot(R[0] - w.x, R[1] - w.y),
          score: lib.cosine(R, [w.x, w.y])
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
    }

    Array.prototype.forEach.call(presetBtns, function (btn) {
      btn.addEventListener("click", function () {
        setAnalogy(Number(btn.getAttribute("data-preset")));
      });
    });

    clearAnalogy();
    selectWord("dog");
  };
})();
