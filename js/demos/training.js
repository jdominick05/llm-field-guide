(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.demos = window.LLMGuide.demos || {};

  var CORPUS = "the model learns patterns. the model predicts the next token. " +
    "patterns in text. the next token matters. a model learns from text. text has patterns.";
  var PROMPT = "the ";
  var SAMPLE_LENGTH = 60;
  /* Fixed seed: the sample is reproducible and directly comparable
   * before and after training. */
  var SAMPLE_SEED = 303339;

  var lib = (window.LLMGuide && window.LLMGuide.lib) || {};
  var mulberry32 = lib.mulberry32 || function (seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  var sampleIndex = lib.sampleIndex || function (probs, rng) {
    var r = rng();
    var acc = 0;
    for (var i = 0; i < probs.length; i++) {
      acc += probs[i];
      if (r < acc) return i;
    }
    return probs.length - 1;
  };

  var VOCAB = Array.from(new Set(CORPUS)).sort();
  var CHAR_INDEX = {};
  VOCAB.forEach(function (ch, i) { CHAR_INDEX[ch] = i; });

  function emptyCounts() {
    return VOCAB.map(function () {
      return new Array(VOCAB.length).fill(0);
    });
  }

  function addCorpusPass(counts) {
    for (var i = 0; i < CORPUS.length - 1; i++) {
      counts[CHAR_INDEX[CORPUS[i]]][CHAR_INDEX[CORPUS[i + 1]]]++;
    }
  }

  /* Loss of a count matrix on the corpus. With smoothing, every next
   * character keeps a small chance (add-one smoothing); without it, this
   * is the best this bigram model could ever do on this text. */
  function corpusLoss(counts, smoothed) {
    var total = 0;
    for (var i = 0; i < CORPUS.length - 1; i++) {
      var row = counts[CHAR_INDEX[CORPUS[i]]];
      var rowTotal = row.reduce(function (a, b) { return a + b; }, 0);
      var p;
      if (smoothed) {
        p = (row[CHAR_INDEX[CORPUS[i + 1]]] + 1) / (rowTotal + VOCAB.length);
      } else {
        p = row[CHAR_INDEX[CORPUS[i + 1]]] / rowTotal;
      }
      total += -Math.log2(p);
    }
    return total / (CORPUS.length - 1);
  }

  function probsFor(counts, prevChar) {
    var row = counts[CHAR_INDEX[prevChar]];
    var rowTotal = row.reduce(function (a, b) { return a + b; }, 0);
    return row.map(function (count) {
      return (count + 1) / (rowTotal + VOCAB.length);
    });
  }

  window.LLMGuide.demos.training = function (root) {
    var counts = emptyCounts();
    var steps = 0;
    var initialLoss = corpusLoss(counts, true);

    var floorCounts = emptyCounts();
    addCorpusPass(floorCounts);
    var floorLoss = corpusLoss(floorCounts, false);

    var history = [{ step: 0, loss: initialLoss }];

    function currentLoss() {
      return history[history.length - 1].loss;
    }

    function generateSample() {
      var rng = mulberry32(SAMPLE_SEED);
      var out = PROMPT;
      var prev = PROMPT.charAt(PROMPT.length - 1);
      while (out.length < SAMPLE_LENGTH) {
        var probs = probsFor(counts, prev);
        var next = VOCAB[sampleIndex(probs, rng)];
        out += next;
        prev = next;
      }
      return out;
    }

    root.innerHTML =
      '<div class="demo-head">' +
        '<span class="demo-title">Training · predict, measure surprise, adjust</span>' +
        '<span class="demo-tag">Interactive demo</span>' +
      "</div>" +
      '<div class="demo-body">' +
        '<p class="tr-intro">Learning, in one loop: guess the next character, measure how surprised you were, adjust a little, and repeat. Watch the <strong>loss</strong> — the model’s average surprise, in bits per character — fall as the guesses improve.</p>' +

        '<p class="tr-label">The text it learns from:</p>' +
        '<p class="tr-corpus"></p>' +

        '<div class="grid-2 tr-stats">' +
          '<div class="stat"><div class="stat-value tr-loss-value"></div>' +
            '<div class="stat-label">Loss — surprise per character (lower is better)</div></div>' +
          '<div class="stat"><div class="stat-value tr-step-value">0</div>' +
            '<div class="stat-label">Training steps (passes over the text)</div></div>' +
        "</div>" +

        '<div class="tr-meter-row">' +
          "<span>Learning progress</span>" +
          '<span class="meter tr-meter" role="meter" aria-label="Learning progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></span>' +
          '<output class="tr-meter-value">0%</output>' +
        "</div>" +
        '<p class="tr-meter-note">Progress is measured against the best this tiny model could ever do on this text — not against perfection.</p>' +

        '<div class="tr-curve-wrap">' +
          '<div class="tr-curve-box"></div>' +
          '<p class="tr-curve-caption"><span>Loss per step — lower means less surprised</span><span class="tr-curve-now"></span></p>' +
        "</div>" +

        '<div class="btn-row tr-buttons">' +
          '<button type="button" class="btn btn--primary tr-train-1">Train 1 step</button>' +
          '<button type="button" class="btn tr-train-10">Train 10 steps</button>' +
          '<button type="button" class="btn btn--ghost tr-reset">Reset</button>' +
        "</div>" +

        '<div class="tr-sample-wrap">' +
          '<div class="tr-sample-head"><span class="tr-sample-label">Sample output — 60 characters, starting from “the ”</span>' +
          '<span class="tr-sample-status" aria-live="polite"></span></div>' +
          '<output class="tr-sample" aria-label="Sample output generated by the model"></output>' +
        "</div>" +

        '<ol class="tr-loop" aria-label="The training loop">' +
          "<li><strong>1 · Predict</strong> — guess the next character.</li>" +
          "<li><strong>2 · Measure surprise</strong> — that surprise is the loss.</li>" +
          "<li><strong>3 · Adjust</strong> — nudge the counts towards what actually came next.</li>" +
          "<li><strong>4 · Repeat</strong> — until the guesses stop being surprising.</li>" +
        "</ol>" +

        '<p class="demo-note">This demo learns by counting, not by gradient descent — but the loss, the surprise and the improvement are the same ideas. Each step counts the whole text once more and gives every possible next character a tiny chance (add-one smoothing), so the model is never completely certain about anything.</p>' +
        '<p class="demo-note">Notice what the sample output is: fragments of the training text stitched together. This model only reproduces what it saw — it has memorised which letters follow which, but it has no idea what the words mean. That is the simplest form of overfitting: perfect on the practice text, clueless beyond it.</p>' +
      "</div>";

    var corpusEl = root.querySelector(".tr-corpus");
    var lossEl = root.querySelector(".tr-loss-value");
    var stepEl = root.querySelector(".tr-step-value");
    var meterEl = root.querySelector(".tr-meter");
    var meterFillEl = meterEl.querySelector("span");
    var meterValueEl = root.querySelector(".tr-meter-value");
    var curveBoxEl = root.querySelector(".tr-curve-box");
    var curveNowEl = root.querySelector(".tr-curve-now");
    var sampleEl = root.querySelector(".tr-sample");
    var sampleStatusEl = root.querySelector(".tr-sample-status");

    corpusEl.textContent = CORPUS;

    function progressPercent(loss) {
      var denom = initialLoss - floorLoss;
      if (!(denom > 0)) return 0;
      var pct = ((initialLoss - loss) / denom) * 100;
      if (pct < 0) pct = 0;
      if (pct > 100) pct = 100;
      return pct;
    }

    function renderCurve() {
      var W = 360;
      var H = 170;
      var padL = 46;
      var padR = 14;
      var padT = 12;
      var padB = 30;
      var plotW = W - padL - padR;
      var plotH = H - padT - padB;

      var xMax = Math.max(20, Math.ceil(steps / 10) * 10);
      var yMax = Math.ceil(initialLoss * 10) / 10;
      var yMin = Math.floor(floorLoss * 10) / 10 - 0.1;

      function xFor(step) {
        return padL + (step / xMax) * plotW;
      }
      function yFor(loss) {
        var t = (loss - yMin) / (yMax - yMin);
        if (t < 0) t = 0;
        if (t > 1) t = 1;
        return padT + (1 - t) * plotH;
      }

      var yTicks = [yMax, (yMax + yMin) / 2, yMin];
      var grid = yTicks.map(function (tick) {
        var y = yFor(tick);
        return '<line x1="' + padL + '" y1="' + y.toFixed(1) +
          '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) +
          '" stroke="var(--line)" stroke-width="1" stroke-dasharray="3 3"/>' +
          '<text x="' + (padL - 8) + '" y="' + (y + 3).toFixed(1) +
          '" text-anchor="end" style="fill:var(--muted)" font-family="monospace" font-size="10">' +
          tick.toFixed(1) + "</text>";
      }).join("");

      var xTicks = [0, xMax / 2, xMax].map(function (tick, i) {
        var anchor = i === 0 ? "start" : (i === 2 ? "end" : "middle");
        return '<text x="' + xFor(tick).toFixed(1) + '" y="' + (H - 10) +
          '" text-anchor="' + anchor + '" style="fill:var(--faint)" font-family="monospace" font-size="10">' +
          tick + "</text>";
      }).join("");

      var points = history.map(function (point) {
        return xFor(point.step).toFixed(1) + "," + yFor(point.loss).toFixed(1);
      }).join(" ");
      var last = history[history.length - 1];
      var lastX = xFor(last.step).toFixed(1);
      var lastY = yFor(last.loss).toFixed(1);
      var bottomY = (padT + plotH).toFixed(1);
      var areaPoints = points + " " + lastX + "," + bottomY + " " +
        xFor(0).toFixed(1) + "," + bottomY;

      var label = "Loss curve: " + initialLoss.toFixed(2) +
        " bits per character before training, " + last.loss.toFixed(2) +
        " bits after " + last.step + (last.step === 1 ? " step" : " steps") + ".";

      curveBoxEl.innerHTML =
        '<svg class="tr-curve" viewBox="0 0 ' + W + " " + H +
          '" role="img" aria-label="' + label + '" preserveAspectRatio="xMidYMid meet">' +
          "<title>" + label + "</title>" +
          grid +
          '<line x1="' + padL + '" y1="' + bottomY + '" x2="' + (W - padR) +
            '" y2="' + bottomY + '" stroke="var(--line-strong)" stroke-width="1"/>' +
          xTicks +
          '<polygon points="' + areaPoints + '" fill="var(--accent)" opacity="0.12"/>' +
          '<polyline points="' + points + '" fill="none" stroke="var(--accent)" ' +
            'stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
          '<circle cx="' + padL + '" cy="' + yFor(initialLoss).toFixed(1) +
            '" r="3" fill="var(--accent)"/>' +
          '<circle cx="' + lastX + '" cy="' + lastY +
            '" r="4" fill="var(--accent-2)" stroke="var(--bg)" stroke-width="1.5"/>' +
          '<text x="' + (W - padR) + '" y="' + (padT + 4) +
            '" text-anchor="end" style="fill:var(--faint)" font-family="monospace" font-size="10">bits / character</text>' +
        "</svg>";
    }

    function renderSample() {
      var text = generateSample();
      sampleEl.textContent = text;
      if (steps === 0) {
        sampleStatusEl.textContent = "Random letters — nothing learned yet.";
      } else if (steps < 10) {
        sampleStatusEl.textContent = "Fragments of the training text are starting to appear.";
      } else {
        sampleStatusEl.textContent = "Stitched together from fragments of the training text.";
      }
    }

    function render() {
      var loss = currentLoss();
      var pct = Math.round(progressPercent(loss));
      lossEl.textContent = loss.toFixed(2) + " bits";
      stepEl.textContent = String(steps);
      meterFillEl.style.width = pct + "%";
      meterEl.setAttribute("aria-valuenow", String(pct));
      meterValueEl.textContent = pct + "%";
      curveNowEl.textContent = "now " + loss.toFixed(2) + " bits";
      renderCurve();
    }

    function trainSteps(n) {
      for (var s = 0; s < n; s++) {
        addCorpusPass(counts);
        steps++;
        history.push({ step: steps, loss: corpusLoss(counts, true) });
      }
      render();
      renderSample();
    }

    root.querySelector(".tr-train-1").addEventListener("click", function () {
      trainSteps(1);
    });
    root.querySelector(".tr-train-10").addEventListener("click", function () {
      trainSteps(10);
    });
    root.querySelector(".tr-reset").addEventListener("click", function () {
      counts = emptyCounts();
      steps = 0;
      history = [{ step: 0, loss: corpusLoss(counts, true) }];
      render();
      renderSample();
    });

    render();
    renderSample();
  };
})();
