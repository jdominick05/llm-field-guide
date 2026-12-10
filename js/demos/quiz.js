/*
 * The LLM Field Guide - "Check your understanding" quiz demo.
 *
 * Questions are read from an embedded JSON block in index.html:
 *   <script type="application/json" class="quiz-data">[ ... ]</script>
 * Shape: [{ "q": "...", "options": ["...", ...], "answer": 0, "why": "..." }]
 * If that block is missing or unusable, a small built-in sample quiz is
 * used instead (and a short note tells the reader so).
 *
 * One question at a time. Picking an answer marks the chosen option and
 * the correct one, explains why in an aria-live region, then offers a
 * Next button. Each attempt shuffles the question order and the
 * options within each question (with the answer key remapped, balanced
 * across positions - see LLMGuide.lib.prepareQuizAttempt). At the end
 * there is a friendly verdict and a review list of every missed
 * question with its explanation and a link back to its chapter, plus
 * a Try again button for a fresh shuffle. No running score is shown
 * while answering.
 */
(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.demos = window.LLMGuide.demos || {};

  var FALLBACK_QUESTIONS = [
    {
      q: "What is a \u201Ctoken\u201D in a large language model?",
      options: [
        "A single letter, always",
        "A chunk of text \u2014 part of a word, a whole word, or a piece of punctuation \u2014 that the model reads and writes in pieces",
        "A secret password the model uses to log in",
        "The total number of words in a whole book"
      ],
      answer: 1,
      why: "Models don\u2019t read whole sentences at once. They split text into tokens \u2014 sometimes whole words, often smaller pieces \u2014 and work with those numbered chunks. That\u2019s why a model can\u2019t always count the letters in a word: it never sees the letters, only the tokens."
    },
    {
      q: "At its simplest, what is a large language model doing when it writes a reply?",
      options: [
        "Copying sentences word-for-word from a book it memorised",
        "Looking up the one correct answer in a database",
        "Predicting, one token at a time, a plausible next token given everything that has come so far",
        "Thinking in exactly the same way a human friend does, in every respect"
      ],
      answer: 2,
      why: "Step by step, the model asks: given all the text so far, what token plausibly comes next? It picks (or samples) one, adds it to the pile, and repeats. A whole reply is just that loop running many times."
    },
    {
      q: "Why can a model sometimes give a confident answer that turns out to be wrong?",
      options: [
        "Because it is deliberately lying to you",
        "Because it predicts plausible-sounding text, and plausible is not the same as true \u2014 it has no built-in fact-checker",
        "Because its training data was deleted yesterday",
        "Because tokens are stored in alphabetical order"
      ],
      answer: 1,
      why: "The model is trained to produce text that sounds right, not text that has been verified. Most of the time plausible and true line up, but when they don\u2019t, the result can be a fluent, confident statement that is simply made up \u2014 sometimes called a \u201Challucination\u201D."
    }
  ];

  var instanceCount = 0;

  function copyQuestions(questions) {
    var copy = [];
    for (var i = 0; i < questions.length; i++) {
      var item = {
        q: questions[i].q,
        options: questions[i].options.slice(),
        answer: questions[i].answer,
        why: questions[i].why
      };
      if (questions[i].chapter) item.chapter = questions[i].chapter;
      if (questions[i].chapterLabel) item.chapterLabel = questions[i].chapterLabel;
      copy.push(item);
    }
    return copy;
  }

  function getLib() {
    return window.LLMGuide && window.LLMGuide.lib ? window.LLMGuide.lib : null;
  }

  /*
   * Keep only well-formed questions. Returns null if nothing usable
   * remains. Prefers the shared pure helper in LLMGuide.lib; the local
   * copy mirrors it (validate the key against the original options and
   * remap it while empty options are dropped) so the demo still works
   * if lib.js failed to load. Either way the key can never be silently
   * re-keyed to a different option when options are filtered.
   */
  function normalizeQuestions(raw) {
    var lib = getLib();
    if (lib && typeof lib.normalizeQuestions === "function") {
      return lib.normalizeQuestions(raw);
    }
    if (!Array.isArray(raw)) return null;
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var item = raw[i];
      if (!item || typeof item !== "object") continue;
      var qText = typeof item.q === "string" ? item.q.trim() : "";
      if (!qText || !Array.isArray(item.options)) continue;

      var answerIndex = item.answer;
      if (
        typeof answerIndex !== "number" ||
        !isFinite(answerIndex) ||
        Math.floor(answerIndex) !== answerIndex ||
        answerIndex < 0 ||
        answerIndex >= item.options.length
      ) {
        continue;
      }

      var options = [];
      var answer = -1;
      for (var k = 0; k < item.options.length; k++) {
        var rawOpt = item.options[k];
        var optText =
          typeof rawOpt === "string"
            ? rawOpt.trim()
            : rawOpt === null || rawOpt === undefined
              ? ""
              : String(rawOpt).trim();
        if (!optText) continue;
        if (k === answerIndex) answer = options.length;
        options.push(optText);
      }
      if (options.length < 2 || answer < 0) continue;

      var question = {
        q: qText,
        options: options,
        answer: answer,
        why: typeof item.why === "string" ? item.why.trim() : ""
      };
      if (typeof item.chapter === "string" && /^[A-Za-z][A-Za-z0-9_-]*$/.test(item.chapter.trim())) {
        question.chapter = item.chapter.trim();
      }
      if (typeof item.chapterLabel === "string" && item.chapterLabel.trim()) {
        question.chapterLabel = item.chapterLabel.trim();
      }
      out.push(question);
    }
    return out.length ? out : null;
  }

  /* Chapters a question can link back to, by anchor id and title. */
  var CHAPTERS = {
    "big-picture": "The big picture",
    tokens: "Tokens: the atoms of text",
    embeddings: "Embeddings: meaning as coordinates",
    attention: "Attention: how tokens talk to each other",
    transformer: "The transformer block",
    training: "How models learn",
    posttraining: "From base model to assistant",
    inference: "Inference and sampling",
    context: "Context and memory",
    using: "Using LLMs well",
    limits: "Where they fail",
    efficiency: "Speed and efficiency",
    safety: "Safety and alignment"
  };

  /*
   * Which chapter a question belongs to. Question data carries no
   * chapter field, so this maps the current bank (and the built-in
   * fallback set) by distinctive wording; an explicit valid `chapter`
   * on the question wins. Substring rules run most-specific first.
   */
  var CHAPTER_RULES = [
    ["prompt injection", "safety"],
    ["mixture-of-experts", "efficiency"],
    ["mixture of experts", "efficiency"],
    ["hallucinate", "limits"],
    ["confident answer that turns out to be wrong", "limits"],
    ["rag improves", "using"],
    ["tone, format and refusal", "posttraining"],
    ["kv cache", "context"],
    ["top-p", "inference"],
    ["temperature", "inference"],
    ["causal mask", "attention"],
    ["what does the query do", "attention"],
    ["embedding vector", "embeddings"],
    ["core training objective", "training"],
    ["when it writes a reply", "big-picture"],
    ["strawberry", "tokens"],
    ["tokenizer splits", "tokens"],
    ["token", "tokens"]
  ];

  function chapterForQuestion(question) {
    if (question.chapter && CHAPTERS[question.chapter]) {
      return {
        id: question.chapter,
        label: question.chapterLabel || CHAPTERS[question.chapter]
      };
    }
    var text = (question.q || "").toLowerCase();
    for (var i = 0; i < CHAPTER_RULES.length; i++) {
      if (text.indexOf(CHAPTER_RULES[i][0]) !== -1) {
        var id = CHAPTER_RULES[i][1];
        return { id: id, label: CHAPTERS[id] };
      }
    }
    return null;
  }

  function withChapterInfo(questions) {
    return questions.map(function (question) {
      var copy = copyQuestions([question])[0];
      var chapter = chapterForQuestion(copy);
      if (chapter) {
        copy.chapter = chapter.id;
        copy.chapterLabel = chapter.label;
      }
      return copy;
    });
  }

  function loadQuestions(root) {
    var scriptEl = root.querySelector("script.quiz-data");
    if (scriptEl) {
      try {
        var rawText = (scriptEl.textContent || "").trim();
        if (rawText) {
          var normalized = normalizeQuestions(JSON.parse(rawText));
          if (normalized) {
            return { questions: normalized, usedFallback: false };
          }
        }
      } catch (err) {
        /* Fall through to the built-in sample questions. */
      }
    }
    return { questions: copyQuestions(FALLBACK_QUESTIONS), usedFallback: true };
  }

  function makeRng(seed) {
    var lib = getLib();
    if (lib && typeof lib.mulberry32 === "function") {
      return lib.mulberry32(seed >>> 0);
    }
    return Math.random;
  }

  function shuffled(items, rng) {
    var lib = getLib();
    if (lib && typeof lib.shuffle === "function") return lib.shuffle(items, rng);
    var copy = items.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  /*
   * One attempt: shuffled question order, shuffled distractors, and the
   * correct answer placed at a balanced position (no position holds the
   * key for more than ceil(n / positions) questions). Prefers the pure
   * helper in LLMGuide.lib; the local copy keeps the same guarantees
   * if lib.js failed to load.
   */
  function prepareAttempt(questions, rng) {
    var lib = getLib();
    if (lib && typeof lib.prepareQuizAttempt === "function") {
      var prepared = lib.prepareQuizAttempt(questions, rng);
      if (prepared && prepared.length) return prepared;
    }
    var normalized = normalizeQuestions(questions);
    if (!normalized) return [];
    var positions = 2;
    normalized.forEach(function (question) {
      if (question.options.length > positions) positions = question.options.length;
    });
    var slots = shuffled(
      normalized.map(function (_question, idx) {
        return idx % positions;
      }),
      rng
    );
    return shuffled(normalized, rng).map(function (question, idx) {
      var correct = question.options[question.answer];
      var distractors = shuffled(
        question.options.filter(function (_opt, optIdx) {
          return optIdx !== question.answer;
        }),
        rng
      );
      var target = slots[idx] % question.options.length;
      var options = distractors.slice();
      options.splice(target, 0, correct);
      var copy = copyQuestions([question])[0];
      copy.options = options;
      copy.answer = target;
      return copy;
    });
  }

  function sameAttempt(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i].q !== b[i].q || a[i].answer !== b[i].answer) return false;
    }
    return true;
  }

  function attemptSeed(attemptNumber) {
    return ((Date.now() >>> 0) ^ Math.imul(attemptNumber + 1, 2654435761) ^ 0x9e3779b9) >>> 0;
  }

  function verdictFor(score, total) {
    if (!total) {
      return {
        title: "Everyone starts somewhere.",
        text: "No questions were answered this time, but no harm done. Have another go whenever you\u2019re ready \u2014 every answer comes with an explanation."
      };
    }
    var ratio = score / total;
    if (ratio >= 1) {
      return {
        title: "Perfect \u2014 outstanding.",
        text: "You got every question right this time, so there\u2019s nothing to revisit below. If you\u2019d like a tougher round, hit Try again \u2014 the questions and answer positions will come back in a fresh shuffle."
      };
    }
    if (ratio >= 0.75) {
      return {
        title: "Solid \u2014 you clearly know your tokens from your transformers.",
        text: "Most of the big ideas have landed. The questions you missed are listed below with their explanations and a link back to the chapter \u2014 start there, then try again to check they\u2019ve stuck."
      };
    }
    if (ratio >= 0.5) {
      return {
        title: "Good going \u2014 the main ideas are landing.",
        text: "You\u2019ve got the shape of how these models work. The questions you missed are listed below with their explanations and a chapter link \u2014 a quick skim back over those, then another shuffle, should push this higher."
      };
    }
    if (ratio > 0) {
      return {
        title: "A good start.",
        text: "Nobody absorbs all of this in one pass. The questions you missed are listed below with their explanations and a chapter link \u2014 skim those, then Try again; seeing the same ideas in a fresh order helps them stick."
      };
    }
    return {
      title: "Everyone starts somewhere.",
      text: "No worries at all \u2014 that\u2019s what the explanations are for. Every question you missed is listed below with its explanation and a link to re-read its chapter, then try again. It\u2019s surprising how much sticks the second time round."
    };
  }

  function makeEl(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  window.LLMGuide.demos.quiz = function (root) {
    if (!root) return;

    instanceCount += 1;
    var uid = instanceCount;

    var loaded = loadQuestions(root);
    var baseQuestions = withChapterInfo(loaded.questions);

    /* Allow re-initialisation without duplicating the demo. The embedded
       JSON <script> is left in place (it is inert) so data stays readable. */
    var previous = root.querySelectorAll(".quiz-wrap");
    for (var p = previous.length - 1; p >= 0; p--) {
      previous[p].remove();
    }

    /* ---------------- Skeleton ---------------- */
    var wrap = makeEl("div", "quiz-wrap");

    var head = makeEl("div", "demo-head");
    head.appendChild(makeEl("span", "demo-title", "Check your understanding"));
    head.appendChild(makeEl("span", "demo-tag", "Quiz"));
    wrap.appendChild(head);

    var body = makeEl("div", "demo-body quiz-body");
    wrap.appendChild(body);

    if (loaded.usedFallback) {
      body.appendChild(
        makeEl(
          "p",
          "demo-note quiz-fallback-note",
          "Note: we couldn\u2019t load the full question set, so here\u2019s a short sample quiz instead \u2014 same idea, fewer questions."
        )
      );
    }

    var progressRow = makeEl("div", "quiz-progress-row");
    var progressText = makeEl("p", "quiz-progress-text", "");
    progressRow.appendChild(progressText);
    body.appendChild(progressRow);

    var meter = makeEl("div", "meter quiz-meter");
    meter.setAttribute("role", "progressbar");
    meter.setAttribute("aria-label", "Quiz progress");
    meter.setAttribute("aria-valuemin", "0");
    meter.setAttribute("aria-valuemax", "100");
    meter.setAttribute("aria-valuenow", "0");
    var meterFill = makeEl("span", "");
    meter.appendChild(meterFill);
    body.appendChild(meter);

    /* Question view */
    var questionView = makeEl("section", "quiz-question-view");

    var questionId = "quiz-question-" + uid;
    var questionEl = makeEl("h3", "quiz-question", "");
    questionEl.id = questionId;
    questionEl.setAttribute("tabindex", "-1");
    questionView.appendChild(questionEl);

    var optionsEl = makeEl("div", "quiz-options");
    optionsEl.setAttribute("role", "group");
    optionsEl.setAttribute("aria-labelledby", questionId);
    questionView.appendChild(optionsEl);

    var feedback = makeEl("div", "quiz-feedback");
    feedback.setAttribute("aria-live", "polite");
    feedback.setAttribute("aria-atomic", "true");
    feedback.hidden = true;
    var feedbackTitle = makeEl("p", "quiz-feedback-title", "");
    var feedbackText = makeEl("p", "quiz-feedback-text", "");
    feedback.appendChild(feedbackTitle);
    feedback.appendChild(feedbackText);
    questionView.appendChild(feedback);

    var actions = makeEl("div", "quiz-actions btn-row");
    var nextBtn = makeEl("button", "btn btn--primary quiz-next", "Next question");
    nextBtn.type = "button";
    nextBtn.hidden = true;
    actions.appendChild(nextBtn);
    questionView.appendChild(actions);

    body.appendChild(questionView);

    /* Results view */
    var resultsView = makeEl("section", "quiz-results");
    resultsView.hidden = true;

    var resultsTitle = makeEl("h3", "quiz-results-title", "");
    resultsTitle.setAttribute("tabindex", "-1");
    resultsView.appendChild(resultsTitle);

    var resultsText = makeEl("p", "quiz-results-text", "");
    resultsView.appendChild(resultsText);

    var stats = makeEl("div", "grid-2 quiz-stats");
    var scoreValue = makeEl("div", "stat-value", "");
    var scoreStat = makeEl("div", "stat");
    scoreStat.appendChild(scoreValue);
    scoreStat.appendChild(makeEl("div", "stat-label", "Correct answers"));
    var percentValue = makeEl("div", "stat-value", "");
    var percentStat = makeEl("div", "stat");
    percentStat.appendChild(percentValue);
    percentStat.appendChild(makeEl("div", "stat-label", "Share correct"));
    stats.appendChild(scoreStat);
    stats.appendChild(percentStat);
    resultsView.appendChild(stats);

    /* Review list: every missed question, filled in by showResults. */
    var reviewWrap = makeEl("div", "quiz-review");
    reviewWrap.hidden = true;
    resultsView.appendChild(reviewWrap);

    var resultsActions = makeEl("div", "quiz-results-actions btn-row");
    var tryAgainBtn = makeEl("button", "btn btn--primary quiz-try-again", "Try again");
    tryAgainBtn.type = "button";
    resultsActions.appendChild(tryAgainBtn);
    resultsView.appendChild(resultsActions);

    resultsView.appendChild(
      makeEl(
        "p",
        "demo-note quiz-results-note",
        "The questions and answer positions will come back in a fresh shuffle \u2014 same questions, same explanations."
      )
    );

    body.appendChild(resultsView);

    body.appendChild(
      makeEl(
        "p",
        "demo-note quiz-note",
        "No timer and no pressure \u2014 this is just a friendly check, with no running score while you answer. At the end you\u2019ll see how many you got right, plus the explanation and a chapter link for anything you missed. Read the explanation after every answer, right or wrong."
      )
    );

    root.appendChild(wrap);

    /* ---------------- State ---------------- */
    var order = prepareAttempt(baseQuestions, makeRng(attemptSeed(0)));
    if (!order.length) order = copyQuestions(baseQuestions);
    var index = 0;
    var score = 0;
    var answeredCount = 0;
    var records = [];
    var answered = false;
    var attempt = 0;

    function updateMeter(pct) {
      var clamped = Math.max(0, Math.min(100, pct));
      meterFill.style.width = clamped + "%";
      meter.setAttribute("aria-valuenow", String(Math.round(clamped)));
    }

    /* Meter basis is "answered" throughout: it only moves when a
       question is answered, never merely because a new one is shown. */
    function updateAnsweredMeter() {
      updateMeter(order.length ? (answeredCount / order.length) * 100 : 0);
    }

    function renderQuestion(moveFocus) {
      var current = order[index];
      answered = false;

      progressText.textContent =
        "Question " + (index + 1) + " of " + order.length;
      updateAnsweredMeter();

      questionEl.textContent = current.q;
      optionsEl.textContent = "";

      feedback.hidden = true;
      feedbackTitle.textContent = "";
      feedbackText.textContent = "";
      delete feedback.dataset.result;

      nextBtn.hidden = true;

      current.options.forEach(function (optionText, optionIndex) {
        var btn = makeEl("button", "quiz-option");
        btn.type = "button";

        var letter = makeEl(
          "span",
          "quiz-option-letter",
          String.fromCharCode(65 + optionIndex)
        );
        letter.setAttribute("aria-hidden", "true");

        var text = makeEl("span", "quiz-option-text", optionText);

        var status = makeEl("span", "quiz-option-status", "");
        status.hidden = true;

        btn.appendChild(letter);
        btn.appendChild(text);
        btn.appendChild(status);

        btn.addEventListener("click", function () {
          answerQuestion(optionIndex);
        });

        optionsEl.appendChild(btn);
      });

      if (moveFocus) questionEl.focus();
    }

    function answerQuestion(chosenIndex) {
      if (answered) return;
      answered = true;

      var current = order[index];
      var isCorrect = chosenIndex === current.answer;
      if (isCorrect) score += 1;
      answeredCount += 1;
      records.push({
        question: current,
        chosenIndex: chosenIndex,
        isCorrect: isCorrect
      });

      var buttons = optionsEl.children;
      for (var i = 0; i < buttons.length; i++) {
        var btn = buttons[i];
        btn.disabled = true;
        var status = btn.querySelector(".quiz-option-status");
        if (i === current.answer) {
          btn.classList.add("is-correct");
          status.hidden = false;
          status.textContent =
            i === chosenIndex ? "\u2713 Correct \u2014 your answer" : "\u2713 Correct answer";
        } else if (i === chosenIndex) {
          btn.classList.add("is-wrong");
          status.hidden = false;
          status.textContent = "\u2717 Your answer";
        } else {
          btn.classList.add("is-dimmed");
        }
      }

      updateAnsweredMeter();

      feedback.dataset.result = isCorrect ? "correct" : "wrong";
      feedbackTitle.textContent = isCorrect
        ? "That\u2019s right \u2014 nice work."
        : "Not quite \u2014 that\u2019s okay, here\u2019s why.";
      feedbackText.textContent = current.why
        ? current.why
        : isCorrect
          ? "You picked the correct answer."
          : "The correct answer is: " + current.options[current.answer];
      feedback.hidden = false;

      nextBtn.textContent =
        index >= order.length - 1 ? "See my results" : "Next question";
      nextBtn.hidden = false;
      /* The chosen button is now disabled, so move focus on to Next. */
      nextBtn.focus();
    }

    function renderReview() {
      reviewWrap.textContent = "";
      var missed = records.filter(function (record) {
        return !record.isCorrect;
      });

      if (!missed.length) {
        reviewWrap.appendChild(
          makeEl(
            "p",
            "quiz-review-empty",
            "Nothing to revisit \u2014 you answered every question correctly this time."
          )
        );
        reviewWrap.hidden = false;
        return;
      }

      reviewWrap.appendChild(
        makeEl(
          "h4",
          "quiz-review-title",
          "Questions to revisit (" + missed.length + ")"
        )
      );

      var list = makeEl("ul", "quiz-review-list");
      missed.forEach(function (record) {
        var question = record.question;
        var item = makeEl("li", "quiz-review-item");

        item.appendChild(makeEl("p", "quiz-review-question", question.q));

        var meta = makeEl("p", "quiz-review-meta", "");
        meta.appendChild(
          makeEl(
            "span",
            "quiz-review-your",
            "Your answer: " + question.options[record.chosenIndex]
          )
        );
        meta.appendChild(
          makeEl(
            "span",
            "quiz-review-correct",
            "Correct answer: " + question.options[question.answer]
          )
        );
        item.appendChild(meta);

        item.appendChild(
          makeEl(
            "p",
            "quiz-review-why",
            question.why || "The correct answer is: " + question.options[question.answer]
          )
        );

        var chapter = chapterForQuestion(question);
        if (chapter) {
          var link = makeEl("a", "quiz-review-link", "Re-read chapter: " + chapter.label);
          link.setAttribute("href", "#" + chapter.id);
          item.appendChild(link);
        }

        list.appendChild(item);
      });

      reviewWrap.appendChild(list);
      reviewWrap.hidden = false;
    }

    function showResults() {
      questionView.hidden = true;
      resultsView.hidden = false;

      progressText.textContent = "Quiz complete";
      updateMeter(100);

      var pct = order.length ? Math.round((score / order.length) * 100) : 0;
      scoreValue.textContent = score + " / " + order.length;
      percentValue.textContent = pct + "%";

      var verdict = verdictFor(score, order.length);
      resultsTitle.textContent = verdict.title;
      resultsText.textContent = verdict.text;

      renderReview();

      resultsTitle.focus();
    }

    nextBtn.addEventListener("click", function () {
      if (index < order.length - 1) {
        index += 1;
        renderQuestion(true);
      } else {
        showResults();
      }
    });

    tryAgainBtn.addEventListener("click", function () {
      attempt += 1;
      var seed = attemptSeed(attempt);
      var nextOrder = prepareAttempt(baseQuestions, makeRng(seed));
      if (!nextOrder.length) nextOrder = copyQuestions(baseQuestions);

      /* Reshuffle if we happen to land on exactly the same attempt again. */
      var tries = 0;
      while (order.length > 1 && sameAttempt(nextOrder, order) && tries < 5) {
        tries += 1;
        nextOrder = prepareAttempt(
          baseQuestions,
          makeRng((seed + tries * 1013904223) >>> 0)
        );
        if (!nextOrder.length) nextOrder = copyQuestions(baseQuestions);
      }

      order = nextOrder;
      index = 0;
      score = 0;
      answeredCount = 0;
      records = [];

      resultsView.hidden = true;
      questionView.hidden = false;
      renderQuestion(true);
    });

    renderQuestion(false);
  };
})();
