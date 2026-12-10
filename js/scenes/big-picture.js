/*
 * Scene 01 - The big picture: a playable next-token machine.
 *
 * Classic script, no modules, no network. Registers
 * window.LLMGuide.scenes["big-picture"] and builds everything inside the
 * root element the shell hands it.
 *
 * The candidate table below is hand-authored for teaching. The numbers are
 * invented logits, turned into percentages with softmax (LLMGuide.lib when
 * loaded, the same maths locally otherwise). They are NOT output from a
 * trained model - the scene says so on the panel and again in the fine
 * print. What is real is the loop: pick a token, append it, re-score.
 *
 * States are keyed first by the last two tokens ("on the", "Then a"),
 * then by the last token, then by a small category table (nouns, verbs,
 * subjects) so every reachable token has a plausible continuation and
 * the sentence can loop through a full stop into a new sentence.
 */
(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  var instanceCount = 0;

  var START_TOKENS = ["the", "cat", "sat", "on", "the"];

  function set() {
    var entries = [];
    for (var i = 0; i < arguments.length; i++) {
      entries.push({ token: arguments[i][0], logit: arguments[i][1] });
    }
    return entries;
  }

  /* ------------------------------------------------------------------ *
   * Hand-authored candidate sets. Logits only fix the order and spread;
   * softmax turns them into the percentages shown.
   * ------------------------------------------------------------------ */

  var AFTER_ON_THE = set(
    ["mat", 3.0], ["floor", 1.3], ["sofa", 1.0], ["rug", 0.7], ["windowsill", 0.0]
  );

  /* After a place or time noun: a verb phrase, an ending, or a new
     prepositional phrase ("... in the ...", "... before breakfast"). */
  var NOUN_FOLLOW = set(["and", 2.4], [".", 0.9], ["before", 0.5], ["in", 0.2]);

  var AFTER_AND = set(
    ["slept", 2.4], ["purred", 1.2], ["waited", 0.7], ["stretched", 0.4]
  );

  var VERB_FOLLOW = set([".", 2.2], ["on", 1.0], ["there", 0.5], ["quietly", 0.2]);

  var AFTER_THERE_QUIETLY = set([".", 2.3], ["all", 0.9], ["before", 0.4], ["in", 0.1]);

  var AFTER_ALL = set(
    ["afternoon", 1.8], ["morning", 1.1], ["night", 0.5], ["day", 0.2]
  );

  var AFTER_BEFORE = set(
    ["breakfast", 1.7], ["morning", 1.0], ["dinner", 0.5], ["noon", 0.2]
  );

  /* Determiner slot, after in / on / Then / Later / Soon. */
  var DETERMINER_SLOT = set(["the", 2.4], ["a", 0.9], ["its", 0.4], ["this", 0.1]);

  /* After a lowercase determiner in mid-sentence. */
  var AFTER_DETERMINER = set(
    ["corner", 2.3], ["shade", 1.1], ["blanket", 0.6], ["basket", 0.3]
  );

  /* Sentence-initial subjects, after "The" or "Then the" and friends. */
  var SUBJECTS = set(["cat", 2.2], ["dog", 1.2], ["fox", 0.7], ["cub", 0.3]);

  var SUBJECT_VERBS = set(["sat", 2.1], ["purred", 1.1], ["ran", 0.6], ["slept", 0.2]);

  var AFTER_PERIOD = set(["The", 2.0], ["Then", 1.2], ["Soon", 0.7], ["Later", 0.4]);

  /* One-token states, with small per-noun variations on the main path. */
  var ONE_TOKEN = {
    "mat": set(["and", 2.6], [".", 0.8], ["in", 0.3], ["before", 0.0]),
    "floor": set(["and", 2.2], [".", 1.1], ["in", 0.4], ["before", 0.1]),
    "sofa": set(["and", 2.3], [".", 0.9], ["before", 0.5], ["in", 0.2]),
    "rug": set(["and", 2.4], [".", 0.7], ["in", 0.4], ["before", 0.2]),
    "windowsill": set(["and", 2.0], [".", 1.2], ["in", 0.5], ["before", 0.3]),
    "and": AFTER_AND,
    ".": AFTER_PERIOD,
    "in": DETERMINER_SLOT,
    "on": DETERMINER_SLOT,
    "before": AFTER_BEFORE,
    "all": AFTER_ALL,
    "there": AFTER_THERE_QUIETLY,
    "quietly": AFTER_THERE_QUIETLY,
    "the": AFTER_DETERMINER,
    "a": AFTER_DETERMINER,
    "this": AFTER_DETERMINER,
    "its": AFTER_DETERMINER,
    "The": SUBJECTS,
    "Then": DETERMINER_SLOT,
    "Later": DETERMINER_SLOT,
    "Soon": DETERMINER_SLOT
  };

  /* Category fallbacks for tokens that share one continuation set. */
  var CATEGORY = {
    "corner": NOUN_FOLLOW, "shade": NOUN_FOLLOW,
    "blanket": NOUN_FOLLOW, "basket": NOUN_FOLLOW,
    "afternoon": NOUN_FOLLOW, "morning": NOUN_FOLLOW,
    "day": NOUN_FOLLOW, "night": NOUN_FOLLOW,
    "breakfast": NOUN_FOLLOW, "noon": NOUN_FOLLOW, "dinner": NOUN_FOLLOW,
    "slept": VERB_FOLLOW, "purred": VERB_FOLLOW, "waited": VERB_FOLLOW,
    "stretched": VERB_FOLLOW, "sat": VERB_FOLLOW, "ran": VERB_FOLLOW,
    "cat": SUBJECT_VERBS, "dog": SUBJECT_VERBS,
    "fox": SUBJECT_VERBS, "cub": SUBJECT_VERBS
  };

  /* Two-token states override the one-token table where the pair matters:
     "on the mat..." is the opening move, and a sentence that starts with
     "Then the..." needs a subject, not a corner. */
  var TWO_TOKEN = {
    "on the": AFTER_ON_THE,
    "on a": set(["mat", 2.6], ["rug", 1.1], ["blanket", 0.6], ["basket", 0.3]),
    "on this": set(["mat", 2.4], ["rug", 1.2], ["blanket", 0.7], ["basket", 0.4])
  };
  (function () {
    var starters = ["Then", "Later", "Soon"];
    var determiners = ["the", "a", "this", "its"];
    starters.forEach(function (starter) {
      determiners.forEach(function (det) {
        TWO_TOKEN[starter + " " + det] = SUBJECTS;
      });
    });
  })();

  function candidatesFor(tokens) {
    if (tokens.length >= 2) {
      var pair = tokens[tokens.length - 2] + " " + tokens[tokens.length - 1];
      if (TWO_TOKEN[pair]) return TWO_TOKEN[pair];
    }
    var last = tokens[tokens.length - 1];
    if (ONE_TOKEN[last]) return ONE_TOKEN[last];
    if (CATEGORY[last]) return CATEGORY[last];
    return AFTER_PERIOD;
  }

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */

  function softmaxValues(logits) {
    var lib = window.LLMGuide && window.LLMGuide.lib;
    if (lib && typeof lib.softmax === "function") {
      try {
        return lib.softmax(logits);
      } catch (err) {
        /* fall through to the local copy */
      }
    }
    var max = -Infinity;
    logits.forEach(function (z) { if (z > max) max = z; });
    var exps = logits.map(function (z) { return Math.exp(z - max); });
    var sum = exps.reduce(function (a, b) { return a + b; }, 0);
    return exps.map(function (e) { return e / sum; });
  }

  function pct(p) {
    return (p * 100).toFixed(1) + "%";
  }

  function spoken(token) {
    if (token === ".") return "a period";
    return token;
  }

  function sentenceText(tokens) {
    var out = "";
    tokens.forEach(function (token, i) {
      if (i === 0) out = token;
      else if (token === ".") out += token;
      else out += " " + token;
    });
    return out;
  }

  /* ------------------------------------------------------------------ *
   * Scene
   * ------------------------------------------------------------------ */

  window.LLMGuide.scenes["big-picture"] = function (root) {
    if (!root) return;

    instanceCount += 1;
    var uid = "bp" + instanceCount + "-";
    var ids = {
      title: uid + "title",
      labTitle: uid + "lab-title",
      promptLabel: uid + "prompt-label",
      candTitle: uid + "cand-title",
      dialog: uid + "fine-print",
      dialogTitle: uid + "fine-print-title"
    };

    root.innerHTML =
      '<div class="bp">' +
        '<div class="bp-hero">' +
          '<p class="bp-eyebrow">[01] &middot; The big picture</p>' +
          '<h1 class="bp-title" id="' + ids.title + '">It only ever predicts what comes next.</h1>' +
          '<p class="bp-lede">Strip away the chat bubble and an LLM is a machine that ' +
            'assigns probabilities to what might come next in a piece of text. ' +
            'Don&rsquo;t take our word for it &mdash; run the loop yourself:</p>' +
        '</div>' +

        '<section class="bp-lab" aria-labelledby="' + ids.labTitle + '">' +
          '<div class="bp-lab-bar">' +
            '<span class="bp-lab-title" id="' + ids.labTitle + '">' +
              '<span class="bp-live-dot" aria-hidden="true"></span>Next-token machine' +
            '</span>' +
            '<span class="bp-lab-actions">' +
              '<span class="bp-toy-tag">Hand-authored toy &middot; not a trained model</span>' +
              '<button class="bp-reset" type="button" data-reset>' +
                '<span aria-hidden="true">&#8635;</span> Reset' +
              '</button>' +
            '</span>' +
          '</div>' +

          '<div class="bp-prompt-block">' +
            '<p class="bp-prompt-label" id="' + ids.promptLabel + '">Text so far</p>' +
            '<p class="bp-sentence" data-sentence></p>' +
          '</div>' +

          '<div class="bp-cand-head">' +
            '<h3 class="bp-cand-title" id="' + ids.candTitle + '">What comes next?</h3>' +
            '<p class="bp-cand-hint">Pick a bar to append that token. Tab, arrow keys and Enter work too.</p>' +
          '</div>' +
          '<div class="bp-candidates" data-candidates role="group" aria-labelledby="' +
            ids.candTitle + '"></div>' +

          '<p class="bp-status" data-status></p>' +
          '<p class="bp-sr-only" data-live role="status" aria-live="polite"></p>' +
        '</section>' +

        '<div class="bp-meta">' +
          '<p class="bp-caption">This is a hand-authored toy, not a trained model. ' +
            'The loop is the real one &mdash; pick, append, re-score &mdash; the numbers are invented.</p>' +
          '<button class="bp-btn" type="button" data-open-fineprint>' +
            'The fine print <span class="bp-btn-mark" aria-hidden="true">+</span>' +
          '</button>' +
        '</div>' +

        finePrintHtml(ids) +
      '</div>';

    var sentenceEl = root.querySelector("[data-sentence]");
    var candidatesEl = root.querySelector("[data-candidates]");
    var statusEl = root.querySelector("[data-status]");
    var liveEl = root.querySelector("[data-live]");
    var resetBtn = root.querySelector("[data-reset]");
    var openBtn = root.querySelector("[data-open-fineprint]");
    var dialog = root.querySelector("[data-fineprint]");

    var tokens = START_TOKENS.slice();
    var steps = 0;
    var lastTrigger = null;

    function rankedCandidates() {
      var entries = candidatesFor(tokens);
      var probs = softmaxValues(entries.map(function (e) { return e.logit; }));
      var ranked = entries.map(function (entry, i) {
        return { token: entry.token, p: probs[i], order: i };
      });
      ranked.sort(function (a, b) {
        return b.p - a.p || a.order - b.order;
      });
      return ranked;
    }

    function renderSentence() {
      sentenceEl.replaceChildren();
      tokens.forEach(function (token, i) {
        /* A full stop glues to the word before it; every other token
           arrives with its leading space, like a real token chunk. */
        if (i > 0 && token !== ".") {
          sentenceEl.appendChild(document.createTextNode(" "));
        }
        var span = document.createElement("span");
        span.className = "bp-token" + (i === tokens.length - 1 ? " bp-token--latest" : "");
        span.textContent = token;
        sentenceEl.appendChild(span);
      });
    }

    function renderCandidates(focusFirst) {
      var ranked = rankedCandidates();
      candidatesEl.replaceChildren();
      ranked.forEach(function (entry, i) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "bp-candidate" + (i === 0 ? " bp-candidate--top" : "");
        btn.tabIndex = i === 0 ? 0 : -1;
        btn.style.setProperty("--i", String(i));
        var rankText = "0" + (i + 1);
        /* The name opens with the exact visible rank-token-percentage run
           (WCAG 2.5.3 label-in-name), then says what activating it does. */
        btn.setAttribute(
          "aria-label",
          "Candidate " + rankText + " " + entry.token + " " + pct(entry.p) +
            ": append " + spoken(entry.token) + ", " + pct(entry.p) +
            " chance" + (i === 0 ? ", the most likely next token" : "") + "."
        );

        var rank = document.createElement("span");
        rank.className = "bp-cand-rank";
        rank.setAttribute("aria-hidden", "true");
        rank.textContent = rankText;

        var label = document.createElement("span");
        label.className = "bp-cand-token";
        label.textContent = entry.token;

        var track = document.createElement("span");
        track.className = "bp-cand-track";
        track.setAttribute("aria-hidden", "true");
        var fill = document.createElement("span");
        fill.className = "bp-cand-fill";
        fill.style.width = (entry.p * 100).toFixed(1) + "%";
        track.appendChild(fill);

        var value = document.createElement("span");
        value.className = "bp-cand-pct";
        value.textContent = pct(entry.p);

        /* Space text nodes keep the visible rank-token-percentage run
           intact as one string; as grid items they render nothing. */
        btn.appendChild(rank);
        btn.appendChild(document.createTextNode(" "));
        btn.appendChild(label);
        btn.appendChild(track);
        btn.appendChild(document.createTextNode(" "));
        btn.appendChild(value);
        candidatesEl.appendChild(btn);
      });

      var top = ranked[0];
      var status =
        "Most likely next: \u201C" + top.token + "\u201D at " + pct(top.p) + ".";
      if (steps > 0) status = "Step " + steps + ". " + status;
      if (tokens[tokens.length - 1] === ".") {
        status += " Sentence finished \u2014 the toy simply keeps going.";
      }
      statusEl.textContent = status;

      if (focusFirst) {
        var first = candidatesEl.querySelector(".bp-candidate");
        if (first) first.focus();
      }
      return ranked;
    }

    function render(focusFirst) {
      renderSentence();
      renderCandidates(focusFirst);
    }

    function announce(text) {
      liveEl.textContent = text;
    }

    function pick(token) {
      tokens.push(token);
      steps += 1;
      render(true);
      announce(
        "Appended " + spoken(token) + ". The text now reads: " +
          sentenceText(tokens) + ". Choose the next token."
      );
    }

    candidatesEl.addEventListener("click", function (event) {
      var target = event.target;
      var btn = target && target.closest ? target.closest(".bp-candidate") : null;
      if (!btn || !candidatesEl.contains(btn)) return;
      var label = btn.querySelector(".bp-cand-token");
      if (label) pick(label.textContent);
    });

    candidatesEl.addEventListener("keydown", function (event) {
      var target = event.target;
      var btn = target && target.closest ? target.closest(".bp-candidate") : null;
      if (!btn || !candidatesEl.contains(btn)) return;
      var buttons = Array.prototype.slice.call(
        candidatesEl.querySelectorAll(".bp-candidate")
      );
      var index = buttons.indexOf(btn);
      if (index < 0) return;

      var next = null;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") next = index + 1;
      else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = index - 1;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = buttons.length - 1;
      if (next === null) return;

      event.preventDefault();
      next = Math.max(0, Math.min(buttons.length - 1, next));
      buttons.forEach(function (b, i) { b.tabIndex = i === next ? 0 : -1; });
      buttons[next].focus();
    });

    resetBtn.addEventListener("click", function () {
      tokens = START_TOKENS.slice();
      steps = 0;
      render(false);
      announce(
        "Reset. The text now reads: " + sentenceText(tokens) +
          ". Choose the next token."
      );
    });

    /* ---------------------------------------------------------------- *
     * Fine-print dialog
     * ---------------------------------------------------------------- */

    function returnFocus() {
      if (lastTrigger && lastTrigger.isConnected) lastTrigger.focus();
    }

    function openDialog() {
      /* The fine-print button is the only trigger; remembering it directly
         keeps focus return working however the click was activated. */
      lastTrigger = openBtn;
      if (dialog && typeof dialog.showModal === "function") {
        if (!dialog.open) dialog.showModal();
      } else if (dialog) {
        dialog.setAttribute("open", "");
      }
      /* No body scroll-lock here: the shell owns page chrome, and the
         native modal dialog already makes the background inert. */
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

    if (dialog) {
      dialog.addEventListener("close", returnFocus);
      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) closeDialog();
      });
      var closeBtn = dialog.querySelector("[data-close-fineprint]");
      if (closeBtn) {
        closeBtn.addEventListener("click", closeDialog);
      }
    }

    openBtn.addEventListener("click", openDialog);

    render(false);
  };

  function finePrintHtml(ids) {
    return (
      '<dialog class="bp-sheet" data-fineprint aria-labelledby="' + ids.dialogTitle + '">' +
        '<div class="bp-sheet-head">' +
          '<p class="bp-sheet-kicker">[01] The big picture / The fine print</p>' +
          '<button class="bp-sheet-close" type="button" data-close-fineprint aria-label="Close the fine print">' +
            'Close <span aria-hidden="true">&times;</span>' +
          '</button>' +
        '</div>' +
        '<div class="bp-sheet-scroll" tabindex="0">' +
          '<h2 id="' + ids.dialogTitle + '">One simple trick, at scale.</h2>' +
          '<p class="bp-sheet-lede">The scene above is a toy. Here is the real mechanism, ' +
            'condensed from chapter 01 of the current guide.</p>' +

          '<section class="bp-deep-section">' +
            '<h3><span>[01]</span> Predict the next token &mdash; that is the whole job</h3>' +
            '<p>A <strong>large language model</strong> is a mathematical function with a huge ' +
              'number of tunable knobs, called <em>parameters</em>. Give it a sequence of text ' +
              'and it returns a score for every possible next chunk of text: how likely each ' +
              'one is. Pick one chunk, glue it on the end, feed the whole thing back in, and ' +
              'you get the chunk after that. Repeat, and you have a chatbot, a code assistant, ' +
              'a translator or a summarizer &mdash; all from the same loop.</p>' +
            '<p class="bp-flow" aria-label="The generation loop">' +
              '<span>Your text</span><span aria-hidden="true">&rarr;</span>' +
              '<span>tokens</span><span aria-hidden="true">&rarr;</span>' +
              '<span>vectors</span><span aria-hidden="true">&rarr;</span>' +
              '<span class="bp-flow-accent">transformer layers</span><span aria-hidden="true">&rarr;</span>' +
              '<span>next-token scores</span><span aria-hidden="true">&rarr;</span>' +
              '<span>pick one</span><span aria-hidden="true">&rarr;</span>' +
              '<span>append &amp; repeat</span>' +
            '</p>' +
            '<p>Think of the world&rsquo;s most over-trained autocomplete. Your phone suggests ' +
              'the next word from a few words of context. An LLM suggests the next token from a ' +
              'context that can be hundreds of thousands of tokens long &mdash; and it has read ' +
              'enough text that its suggestions are often genuinely useful.</p>' +
          '</section>' +

          '<section class="bp-deep-section">' +
            '<h3><span>[02]</span> Why a simple task forces so much knowledge</h3>' +
            '<p>That single objective sounds too simple to produce something that can write a ' +
              'poem, debug a program or explain a tax form. It is the whole trick. To get very ' +
              'good at predicting the next token across the entire written internet, a model is ' +
              'forced to internalize grammar, facts, styles of reasoning, formats, idioms and ' +
              'something that behaves a lot like common sense. The task is simple; the skill ' +
              'required to do it well is not.</p>' +
          '</section>' +

          '<section class="bp-deep-section">' +
            '<h3><span>[03]</span> Myth check: not a database</h3>' +
            '<p>An LLM is <em>not</em> a database that looks up stored sentences, and it is not ' +
              'a search engine in disguise. It stores statistical patterns in billions of ' +
              'numbers, and it computes an answer token by token. That is also why it can ' +
              'produce a confident sentence that happens to be false.</p>' +
          '</section>' +

          '<section class="bp-deep-section">' +
            '<h3><span>[04]</span> What this toy simplifies</h3>' +
            '<p>The table behind the scene is hand-written and keyed by the last word or two. ' +
              'A real model scores <strong>every token in its vocabulary</strong> &mdash; ' +
              'typically tens or hundreds of thousands &mdash; using the full context, on every ' +
              'step. Here you see only four or five options, and their percentages are rescaled ' +
              'to share 100% among the options shown.</p>' +
            '<p>You choose the pick above. A real system chooses by a rule: always the top ' +
              'token (greedy decoding), or a weighted random draw shaped by settings such as ' +
              'temperature, top-k and top-p. Picking a low-percentage token here can make odd ' +
              'text &mdash; sampled text can do the same there. Every number on this page is ' +
              'invented for teaching; the loop is the real thing.</p>' +
          '</section>' +

          '<p class="bp-deep-key">' +
            '<span class="bp-deep-key-label">Key idea</span>' +
            'Generation is a loop: score what might come next, pick one, append it, ' +
            'and score again. Everything else is how good the scoring gets.' +
          '</p>' +
          '<p class="bp-deep-footnote">Percentages on this page come from the hand-authored ' +
            'toy table, not from any real model.</p>' +
        '</div>' +
      '</dialog>'
    );
  }
})();
