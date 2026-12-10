/*
 * Scene 06 - How models learn.
 *
 * Visual-first rebuild of the training demo: a tiny corpus, a large loss
 * readout, a loss curve, and before/after samples. The bigram-counting
 * logic is reused from js/demos/training.js (same corpus, corpusLoss with
 * add-one smoothing, fixed-seed sample); this toy learns by counting, not
 * gradient descent - the fine-print dialog says exactly how real training
 * differs.
 */
(function () {
  "use strict";
  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  var instanceCount = 0;

  /* Same corpus, prompt, sample length and seed as js/demos/training.js. */
  var CORPUS =
    "the model learns patterns. the model predicts the next token. " +
    "patterns in text. the next token matters. a model learns from text. text has patterns.";
  var PROMPT = "the ";
  var SAMPLE_LENGTH = 60;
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

  /* Loss of a count matrix on the corpus (as in the demo): smoothed with
   * add-one so every next character keeps a small chance. */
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

  function generateFor(counts) {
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

  window.LLMGuide.scenes.training = function (root) {
    if (!root) return;
    instanceCount += 1;
    var uid = instanceCount;
    var ids = {
      corpus: "training-corpus-" + uid,
      dialogTitle: "training-dialog-title-" + uid,
      status: "training-status-" + uid
    };

    var counts = emptyCounts();
    var steps = 0;
    var initialLoss = corpusLoss(counts, true);
    var floorCounts = emptyCounts();
    addCorpusPass(floorCounts);
    var floorLoss = corpusLoss(floorCounts, false);
    var history = [{ step: 0, loss: initialLoss }];
    /* The "before" sample is fixed at step 0 so it stays comparable. */
    var beforeSample = generateFor(counts);

    var reducedMotion = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var stageTimers = [];

    root.innerHTML = `
      <div class="tr-scene">
        <header class="tr-hero">
          <h1>Guess. Measure the surprise. Adjust.</h1>
          <p class="tr-lede">Training is one loop, repeated: predict the next character, measure how surprised you were &mdash; that surprise is the <strong>loss</strong> &mdash; then adjust a little and go again. Press train and watch the loss fall.</p>
        </header>

        <div class="tr-panel">
          <div class="tr-panel-bar">
            <p class="tr-corpus-label" id="${ids.corpus}-label">The text it learns from</p>
            <span class="tr-panel-tag">${CORPUS.length} characters, one tiny corpus</span>
          </div>
          <p class="tr-corpus" data-corpus aria-labelledby="${ids.corpus}-label"></p>

          <ol class="tr-loop" aria-label="The training loop: guess, measure surprise, adjust">
            <li class="tr-stage" data-stage><strong>1 &middot; Guess</strong><span>predict the next character</span></li>
            <li class="tr-stage" data-stage><strong>2 &middot; Measure</strong><span>surprise = loss, in bits</span></li>
            <li class="tr-stage" data-stage><strong>3 &middot; Adjust</strong><span>nudge towards what actually came next</span></li>
          </ol>

          <div class="tr-main">
            <div class="tr-readout">
              <p class="tr-readout-label">Loss &mdash; surprise per character</p>
              <p class="tr-loss-value" data-loss>&mdash;</p>
              <p class="tr-readout-sub">Lower is better. Bits per character, computed from the counts below &mdash; never hard-coded.</p>
              <p class="tr-steps"><span class="tr-steps-value" data-steps>0</span> training steps <span class="tr-steps-note">(passes over the text)</span></p>
              <div class="tr-meter-row">
                <span class="tr-meter-caption" id="training-meter-label-${uid}">Learning progress</span>
                <span class="meter tr-meter" data-meter role="meter" aria-labelledby="training-meter-label-${uid}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span data-meter-fill></span></span>
                <output class="tr-meter-value" data-meter-value>0%</output>
              </div>
              <p class="tr-meter-note">Progress is measured against the best this tiny model could ever do on this text &mdash; not against perfection.</p>
            </div>
            <div class="tr-curve-wrap">
              <p class="tr-curve-label">Loss per step</p>
              <div class="tr-curve-box" data-curve></div>
              <p class="tr-curve-caption"><span>Lower means less surprised</span><span data-curve-now></span></p>
            </div>
          </div>

          <div class="tr-actions">
            <div class="tr-btn-row">
              <button type="button" class="tr-btn tr-btn--primary" data-action="train10">Train 10 steps</button>
              <button type="button" class="tr-btn" data-action="train1">Train 1 step</button>
              <button type="button" class="tr-btn tr-btn--small" data-action="reset">Reset</button>
            </div>
            <p class="tr-sr-only" id="${ids.status}" data-status role="status" aria-live="polite"></p>
            <p class="tr-honest-note"><strong>Honest simplification:</strong> this toy learns by <em>counting</em>, not by gradient descent. The loss, the surprise and the improvement are the same ideas &mdash; the fine print explains the real mechanism.</p>
          </div>

          <div class="tr-samples">
            <div class="tr-sample-panel">
              <h2 class="tr-sample-title">Before training</h2>
              <p class="tr-sample-sub">Same prompt &ldquo;the &rdquo;, same seed &mdash; nothing learned yet.</p>
              <p class="tr-sample tr-sample--before" data-sample-before></p>
            </div>
            <div class="tr-sample-panel">
              <h2 class="tr-sample-title">Now <span class="tr-sample-now" data-sample-now-label>&mdash; step 0</span></h2>
              <p class="tr-sample-sub" data-sample-status>Random letters &mdash; nothing learned yet.</p>
              <p class="tr-sample" data-sample-now></p>
            </div>
          </div>
        </div>

        <div class="tr-meta">
          <p class="tr-caption">
            Each step counts the whole text once more and gives every possible next character a tiny chance
            (add-one smoothing), so the model is never completely certain about anything.
            Notice what training produces: fragments of the training text stitched together &mdash; memorised, not understood.
          </p>
          <button type="button" class="tr-fineprint-btn" data-open-fineprint aria-haspopup="dialog">
            The fine print <span class="tr-fineprint-mark" aria-hidden="true">+</span>
          </button>
        </div>

        <dialog class="tr-dialog" data-fineprint aria-labelledby="${ids.dialogTitle}">
          <div class="tr-sheet-head">
            <p class="tr-sheet-kicker">[06] How models learn / The fine print</p>
            <button type="button" class="tr-sheet-close" data-close-fineprint aria-label="Close the fine print">
              Close <span aria-hidden="true">&times;</span>
            </button>
          </div>
          <div class="tr-sheet-scroll" tabindex="0" aria-label="Fine print text">
            <h2 id="${ids.dialogTitle}">Loss falls. Here is how.</h2>
            <p class="tr-sheet-lede">
              The scene runs one tiny loop with countable parts. Here is the real loop it stands in for &mdash;
              and exactly where the toy stops being faithful.
            </p>

            <section class="tr-deep-section">
              <h3><span>[01]</span> Loss: measuring surprise</h3>
              <p>
                Pretraining uses a shockingly simple objective. Take a chunk of text, hide the next token,
                ask the model to predict it, and compare its probability distribution with the truth.
                The comparison is a <strong>loss</strong> &mdash; cross-entropy, which is low when the model put
                high probability on the actual next token and high when it was confident and wrong.
                In this scene the loss is measured in <strong>bits per character</strong>: with no training the
                model is nearly guessing, so each character costs several bits of surprise; after enough
                counting passes the loss settles near the best this bigram model could ever do on this text.
                That floor is worth naming: a model that only remembers which character follows which cannot
                reach zero, because the same character is followed by different ones in different places.
              </p>
            </section>

            <section class="tr-deep-section">
              <h3><span>[02]</span> Gradient descent: adjusting downhill</h3>
              <p>
                Then compute the gradient of that loss with respect to every parameter, and take a small step
                downhill (<strong>gradient descent</strong>). The analogy from the guide: you are lost in fog on a
                mountainside and want the valley. You cannot see far, but you can feel the slope under your feet,
                so you take a step downhill, feel again, step again. The gradient is the slope; the
                <em>learning rate</em> is how big your steps are. Too big and you bounce across the valley;
                too small and you die of old age on the way down. Concretely, one training iteration is:
                take a batch of text, run the model forward to get next-token probabilities at every position,
                compute the average cross-entropy loss, backpropagate to get the gradient for every parameter,
                update with an optimizer (usually AdamW) under a learning-rate schedule &mdash; and repeat,
                hundreds of thousands of times across many GPUs, on trillions of tokens.
              </p>
            </section>

            <section class="tr-deep-section">
              <h3><span>[03]</span> Why this toy is not gradient descent</h3>
              <p>
                This scene learns by <strong>counting</strong>, not by gradient descent. Each &ldquo;step&rdquo; re-reads the
                whole corpus and increments a table of &ldquo;which character followed which&rdquo; counts, with add-one
                smoothing so no continuation is ever impossible. There are no weights being nudged downhill, no
                gradient, no learning rate, no batches &mdash; the counts jump straight to their empirical frequencies,
                which is why the loss falls so quickly and then flattens. What <em>is</em> faithful: the loop&rsquo;s shape
                (predict, measure surprise, adjust, repeat), the loss falling and levelling off, and the sample
                improving from noise to fragments of the training text. What is simplified away: everything that
                makes real training hard &mdash; optimisation, generalisation beyond the training text, and scale.
                A real model&rsquo;s parameters are adjusted by gradient descent on a loss computed over tokens it has
                never been shown in this exact form; this toy has memorised which letters follow which, and has
                no idea what the words mean.
              </p>
            </section>

            <section class="tr-deep-section">
              <h3><span>[04]</span> Scaling laws</h3>
              <p>
                Loss falls predictably as you increase parameters, data and compute &mdash; roughly as a power law.
                That predictability is why labs spend fortunes: a small run forecasts a bigger one. The Chinchilla
                result famously showed that many early models were under-trained for their size, and that for a
                fixed compute budget you should scale data and parameters together. Modern models are trained on
                many trillions of tokens, far past the original &ldquo;compute-optimal&rdquo; point, because inference cost
                rewards a smaller model that has read more. Nothing in this scene scales: more counting passes
                over the same handful of characters only approach this toy&rsquo;s floor.
              </p>
            </section>

            <section class="tr-deep-section">
              <h3><span>[05]</span> Data quality and overfitting</h3>
              <p>
                Two failure modes shape everything: <strong>overfitting</strong> (memorising the training data instead of
                learning patterns that generalise) and <strong>data quality</strong> (deduplicated, filtered, diverse text is
                worth more than raw volume). Held-out validation data is how you tell the difference: a model that
                has only memorised scores well on text it has seen and badly on text it has not. This toy is the
                simplest form of overfitting &mdash; perfect on the practice text, clueless beyond it. Its sample is
                fragments of the training text stitched together, which looks like learning until you ask it for
                anything new.
              </p>
            </section>

            <p class="tr-deep-key">
              <span class="tr-deep-key-label">Key idea</span>
              Pretraining is self-supervised: the text is both the question and the answer.
              All a real model needs is a lot of text, a lot of compute, and the next-token objective &mdash;
              gradient descent does the rest. This toy keeps the objective and the loss curve, and replaces
              the descent with counting, on purpose and on the label.
            </p>
          </div>
        </dialog>
      </div>
    `;

    var el = {
      corpus: root.querySelector("[data-corpus]"),
      loss: root.querySelector("[data-loss]"),
      steps: root.querySelector("[data-steps]"),
      meter: root.querySelector("[data-meter]"),
      meterFill: root.querySelector("[data-meter-fill]"),
      meterValue: root.querySelector("[data-meter-value]"),
      curve: root.querySelector("[data-curve]"),
      curveNow: root.querySelector("[data-curve-now]"),
      status: root.querySelector("[data-status]"),
      sampleBefore: root.querySelector("[data-sample-before]"),
      sampleNow: root.querySelector("[data-sample-now]"),
      sampleNowLabel: root.querySelector("[data-sample-now-label]"),
      sampleStatus: root.querySelector("[data-sample-status]"),
      stages: root.querySelectorAll("[data-stage]"),
      dialog: root.querySelector("[data-fineprint]"),
      openBtn: root.querySelector("[data-open-fineprint]"),
      closeBtn: root.querySelector("[data-close-fineprint]")
    };

    el.corpus.textContent = CORPUS;
    el.sampleBefore.textContent = beforeSample;

    function currentLoss() {
      return history[history.length - 1].loss;
    }

    function progressPercent(loss) {
      var denom = initialLoss - floorLoss;
      if (!(denom > 0)) return 0;
      var pct = ((initialLoss - loss) / denom) * 100;
      if (pct < 0) pct = 0;
      if (pct > 100) pct = 100;
      return pct;
    }

    function renderCurve() {
      var W = 520;
      var H = 260;
      var padL = 52;
      var padR = 16;
      var padT = 16;
      var padB = 38;
      var plotW = W - padL - padR;
      var plotH = H - padT - padB;

      var xMax = Math.max(20, Math.ceil(steps / 10) * 10);
      var yMax = Math.ceil(initialLoss * 10) / 10;
      var yMin = Math.floor(floorLoss * 10) / 10 - 0.1;

      function xFor(step) { return padL + (step / xMax) * plotW; }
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
          '" style="stroke:var(--panel-line, #2e2e2e)" stroke-width="1" stroke-dasharray="3 3"/>' +
          '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) +
          '" text-anchor="end" style="fill:var(--panel-muted, #8f8f8f)" font-family="monospace" font-size="12">' +
          tick.toFixed(1) + "</text>";
      }).join("");

      var xTicks = [0, xMax / 2, xMax].map(function (tick, i) {
        var anchor = i === 0 ? "start" : (i === 2 ? "end" : "middle");
        return '<text x="' + xFor(tick).toFixed(1) + '" y="' + (H - 12) +
          '" text-anchor="' + anchor + '" style="fill:var(--panel-muted, #8f8f8f)" font-family="monospace" font-size="12">' +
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

      el.curve.innerHTML =
        '<svg class="tr-curve" viewBox="0 0 ' + W + " " + H +
          '" role="img" aria-label="' + label + '" preserveAspectRatio="xMidYMid meet">' +
          "<title>" + label + "</title>" +
          grid +
          '<line x1="' + padL + '" y1="' + bottomY + '" x2="' + (W - padR) +
            '" y2="' + bottomY + '" style="stroke:var(--panel-muted, #8f8f8f)" stroke-width="1"/>' +
          xTicks +
          '<polygon points="' + areaPoints + '" style="fill:var(--panel-blue, #6b8fff)" opacity="0.14"/>' +
          '<polyline points="' + points + '" fill="none" style="stroke:var(--panel-blue, #6b8fff)" ' +
            'stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>' +
          '<circle cx="' + padL + '" cy="' + yFor(initialLoss).toFixed(1) +
            '" r="4" style="fill:var(--panel-blue, #6b8fff)"/>' +
          '<circle cx="' + lastX + '" cy="' + lastY +
            '" r="5" style="fill:var(--panel-blue, #6b8fff);stroke:var(--panel, #161616)" stroke-width="2"/>' +
          '<text x="' + (W - padR) + '" y="' + (padT + 4) +
            '" text-anchor="end" style="fill:var(--panel-muted, #8f8f8f)" font-family="monospace" font-size="12">bits / character</text>' +
        "</svg>";
    }

    function renderSample() {
      el.sampleNow.textContent = generateFor(counts);
      el.sampleNowLabel.textContent = "\u2014 step " + steps;
      if (steps === 0) {
        el.sampleStatus.textContent = "Random letters \u2014 nothing learned yet.";
      } else if (steps < 10) {
        el.sampleStatus.textContent = "Fragments of the training text are starting to appear.";
      } else {
        el.sampleStatus.textContent = "Stitched together from fragments of the training text.";
      }
    }

    function render() {
      var loss = currentLoss();
      var pct = Math.round(progressPercent(loss));
      el.loss.textContent = loss.toFixed(2);
      el.steps.textContent = String(steps);
      el.meterFill.style.width = pct + "%";
      el.meter.setAttribute("aria-valuenow", String(pct));
      el.meterValue.textContent = pct + "%";
      el.curveNow.textContent = "now " + loss.toFixed(2) + " bits";
      renderCurve();
      renderSample();
    }

    function pulseStages() {
      stageTimers.forEach(function (t) { window.clearTimeout(t); });
      stageTimers = [];
      Array.prototype.forEach.call(el.stages, function (stage) {
        stage.classList.remove("is-active");
      });
      if (reducedMotion) return;
      Array.prototype.forEach.call(el.stages, function (stage, i) {
        stageTimers.push(window.setTimeout(function () {
          Array.prototype.forEach.call(el.stages, function (s) {
            s.classList.remove("is-active");
          });
          stage.classList.add("is-active");
        }, i * 170));
      });
      stageTimers.push(window.setTimeout(function () {
        Array.prototype.forEach.call(el.stages, function (s) {
          s.classList.remove("is-active");
        });
      }, el.stages.length * 170 + 120));
    }

    function trainSteps(n) {
      for (var s = 0; s < n; s++) {
        addCorpusPass(counts);
        steps++;
        history.push({ step: steps, loss: corpusLoss(counts, true) });
      }
      render();
      pulseStages();
      el.status.textContent =
        "Trained " + n + (n === 1 ? " step" : " steps") + ". Loss now " +
        currentLoss().toFixed(2) + " bits per character, down from " +
        initialLoss.toFixed(2) + ".";
    }

    root.querySelector('[data-action="train1"]').addEventListener("click", function () {
      trainSteps(1);
    });
    root.querySelector('[data-action="train10"]').addEventListener("click", function () {
      trainSteps(10);
    });
    root.querySelector('[data-action="reset"]').addEventListener("click", function () {
      stageTimers.forEach(function (t) { window.clearTimeout(t); });
      stageTimers = [];
      Array.prototype.forEach.call(el.stages, function (s) {
        s.classList.remove("is-active");
      });
      counts = emptyCounts();
      steps = 0;
      history = [{ step: 0, loss: corpusLoss(counts, true) }];
      render();
      el.status.textContent =
        "Reset. Loss back to " + currentLoss().toFixed(2) + " bits per character.";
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

    render();
  };
})();
