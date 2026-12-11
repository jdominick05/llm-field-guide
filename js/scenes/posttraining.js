/*
 * Scene 07 - From base model to assistant: the post-training pipeline.
 *
 * One dominant interaction: a four-stage stepper (base model, SFT,
 * preference learning, reasoning/verification) where each stage shows
 * the training signal for that phase and what the model does with a
 * prompt because of it. The preference stage contains the scene's one
 * hands-on lab: pick the better of two responses and see which way a
 * preference signal would push the model.
 *
 * Honesty by design: the lab's click trains nothing here. Real
 * preference learning (RLHF / DPO) learns from many comparisons via a
 * reward model or a direct preference objective; this scene labels
 * that simplification in the lab, in the caption and in the fine
 * print. Copy follows guide.html#posttraining.
 */
(function () {
  "use strict";
  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  var instanceCount = 0;

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  var SKY_PROMPT = "Why is the sky blue? Answer in two sentences, for a 10-year-old.";

  var STAGES = [
    {
      id: "base",
      no: "01",
      name: "Base model",
      sub: "Predicts text",
      signalChip: "Signal: next-token prediction on huge text",
      title: "A brilliant autocomplete",
      desc:
        "Pretraining on books, web pages and code taught the model what text looks like. " +
        "Nobody showed it how to behave like an assistant \u2014 it only learned to continue patterns.",
      prompt: SKY_PROMPT,
      reply:
        "\u201cThe sky is blue because of Rayleigh scattering, which scatters blue light more " +
        "strongly than other colours\u2026 10 surprising facts about the sky: 1. On other planets " +
        "the sky can be pink. 2. At sunset\u2026 Why is the ocean blue? Why does the sky turn red?\u201d",
      replyTag: "Behaviour: continues the text \u2014 the \u201ctwo sentences\u201d instruction is just more text to continue",
      traits: [
        ["Follows instructions", "Not reliably \u2014 helpful-sounding text is only one possible continuation"],
        ["Knows when to stop", "No \u2014 it may add more questions or a whole new article"],
        ["Who it sounds like", "A web page, not an assistant talking to you"]
      ]
    },
    {
      id: "sft",
      no: "02",
      name: "SFT",
      sub: "Learns the assistant format",
      signalChip: "Signal: demonstrations \u2014 instruction \u2192 good answer",
      title: "Following instructions, on examples",
      desc:
        "Supervised fine-tuning keeps training on curated dialogues: an instruction, then a good answer. " +
        "The objective is still next-token prediction \u2014 the data is now chosen to teach format, " +
        "task-following, tool use and when to stop.",
      prompt: SKY_PROMPT,
      reply:
        "\u201cSunlight looks white, but it is really lots of colours mixed together. Tiny bits of air " +
        "bump the blue parts around, so blue light bounces everywhere and reaches your eyes from " +
        "all directions.\u201d",
      replyTag: "Behaviour: answers in the requested form, then stops",
      traits: [
        ["Follows instructions", "Yes \u2014 demonstrations taught the instruction \u2192 answer format"],
        ["Knows when to stop", "Yes \u2014 good answers in training ended, so it ends too"],
        ["Who it sounds like", "An assistant, still rough around the edges"]
      ]
    },
    {
      id: "preference",
      no: "03",
      name: "Preference learning",
      sub: "Which answer is better?",
      signalChip: "Signal: comparisons between responses",
      title: "Your turn: which response is better?",
      desc:
        "Judging is easier than demonstrating. Labelers compare two responses to the same prompt and say " +
        "which they prefer \u2014 clearer, safer, more helpful. Below is one toy comparison: pick a side and " +
        "see which way that single preference would push the model.",
      prompt: "I\u2019m nervous about my first job interview tomorrow. What should I do tonight?"
    },
    {
      id: "reasoning",
      no: "04",
      name: "Reasoning & verification",
      sub: "Rewarded only if it checks out",
      signalChip: "Signal: reinforcement on checkable answers (RLVR)",
      title: "Show the working, then check it",
      desc:
        "A third phase trains on tasks with checkable answers \u2014 maths, code that passes tests, logic. " +
        "The model is rewarded only when the result verifies, so it learns to write intermediate steps, " +
        "try alternatives and check its own work before answering.",
      prompt: "What is 37 \u00d7 24? Show your working and check it.",
      steps: [
        "37 \u00d7 20 = 740",
        "37 \u00d7 4 = 148",
        "740 + 148 = 888"
      ],
      checkLine: "Check: 888 \u00f7 24 = 37 \u2014 that matches the starting number, so 888 stands.",
      replyTag: "Behaviour: spends tokens thinking and verifying before committing to an answer",
      traits: [
        ["Shows its working", "Yes \u2014 rewarded solutions were the ones that did"],
        ["Verifies its own work", "Yes, on checkable tasks \u2014 the check is how the reward was earned"],
        ["Speed", "Slower: reasoning spends many extra tokens before answering"]
      ]
    }
  ];

  var PREF_RESPONSES = {
    a: {
      label: "Response A",
      text: "\u201cGet a good night\u2019s sleep and just be yourself. Good luck.\u201d",
      traits: ["Brevity", "Reassurance"],
      pushMore: "brief, to the point, low on detail",
      pushLess: "long, step-by-step answers"
    },
    b: {
      label: "Response B",
      text:
        "\u201cTonight, pick one outfit, reread the job description, and write down two short examples " +
        "you could mention. Then stop early \u2014 a rested, prepared version of you is the goal. " +
        "You\u2019ve got this.\u201d",
      traits: ["Concrete steps", "Warmth", "Completeness"],
      pushMore: "concrete steps, encouraging in tone",
      pushLess: "bare one-line replies"
    }
  };

  window.LLMGuide.scenes.posttraining = function (root) {
    if (!root) return;

    instanceCount += 1;
    var uid = instanceCount;
    var ids = {
      labTitle: "posttraining-lab-title-" + uid,
      stageTitle: "posttraining-stage-title-" + uid,
      dialogTitle: "posttraining-dialog-title-" + uid
    };

    var state = {
      stage: 0,
      preference: null /* "a" | "b" | null */
    };

    var stageButtonsHtml = STAGES.map(function (stage, i) {
      return (
        '<button type="button" class="post-stage-btn" data-stage="' + i + '">' +
          '<span class="post-stage-no" aria-hidden="true">' + stage.no + "</span>" +
          '<span class="post-stage-name">' + escapeHtml(stage.name) + "</span>" +
          '<span class="post-stage-sub">' + escapeHtml(stage.sub) + "</span>" +
          '<span class="post-stage-current" data-current-tag hidden>Current stage</span>' +
          '<span class="post-stage-done" data-done-tag hidden aria-hidden="true">\u2713 done</span>' +
        "</button>"
      );
    }).join("");

    root.innerHTML = `
      <div class="post-scene">
        <header class="post-hero">
          <p class="post-eyebrow">[07] Base to assistant</p>
          <h1>An autocomplete that learned to answer.</h1>
          <p class="post-lede">Pretraining taught the model what text looks like. Post-training teaches it what an assistant looks like &mdash; step through the pipeline, then make one preference call yourself.</p>
        </header>

        <section class="post-lab" aria-labelledby="${ids.labTitle}">
          <div class="post-lab-bar">
            <span id="${ids.labTitle}">The post-training pipeline</span>
            <span class="post-lab-tag"><span class="post-live-dot" aria-hidden="true"></span>Toy pipeline &mdash; signals simplified</span>
          </div>

          <div class="post-stepper" role="group" aria-label="Post-training stages">
            ${stageButtonsHtml}
          </div>
          <p class="post-stage-count" data-stage-count>Stage 1 of 4</p>

          <div class="post-stage-head">
            <h2 class="post-stage-title" id="${ids.stageTitle}" tabindex="-1" data-stage-title></h2>
            <span class="post-signal-chip" data-signal-chip></span>
          </div>
          <p class="post-stage-desc" data-stage-desc></p>

          <div class="post-behaviour" data-behaviour></div>

          <div class="post-readout" data-readout></div>

          <p class="post-sr-only" data-announce role="status" aria-live="polite"></p>

          <div class="post-nav">
            <button type="button" class="post-nav-btn" data-action="prev">&larr; Previous stage</button>
            <button type="button" class="post-nav-btn post-nav-btn--primary" data-action="next">Next stage &rarr;</button>
          </div>
        </section>

        <div class="post-meta">
          <p class="post-caption">
            Four snapshots, simplified. Real post-training mixes these phases, trains on far more
            than one example, and &mdash; at the preference stage &mdash; learns from many
            comparisons, not from a single click like the one above.
          </p>
          <button type="button" class="post-fineprint-btn" data-open-fineprint aria-haspopup="dialog">
            The fine print <span class="post-fineprint-mark" aria-hidden="true">+</span>
          </button>
        </div>

        <dialog class="post-sheet post-sheet--deep" data-fineprint aria-labelledby="${ids.dialogTitle}">
          <div class="post-sheet-head">
            <p class="post-sheet-kicker">[07] Base to assistant / The fine print</p>
            <button type="button" class="post-sheet-close" data-close-fineprint aria-label="Close the fine print">
              Close <span aria-hidden="true">&times;</span>
            </button>
          </div>
          <div class="post-sheet-scroll" tabindex="0" aria-label="Fine print text">
            <h2 class="post-sheet-title" id="${ids.dialogTitle}">From predicting text to being helpful.</h2>
            <p class="post-sheet-lede">
              The pipeline above compresses a training programme into four snapshots.
              Here is each phase in full &mdash; and what the toy leaves out.
            </p>

            <section class="post-deep-section">
              <h3><span>[01]</span> The base model</h3>
              <p>
                After pretraining you have a <strong>base model</strong>: give it &ldquo;The capital of
                France is&rdquo; and it continues &ldquo;Paris&rdquo;. Give it a question and it might
                continue with more questions, because that is also a plausible pattern on the internet.
                It predicts text; it does not, reliably, answer <em>you</em>. Most raw capability comes
                from this phase &mdash; and so does much of its indifference to instructions.
              </p>
            </section>

            <section class="post-deep-section">
              <h3><span>[02]</span> Supervised fine-tuning (SFT)</h3>
              <p>
                Collect demonstrations of the behaviour you want &mdash; instruction, then a good
                answer &mdash; and keep training on them. The objective is still next-token prediction,
                but the data is now a curated dialogue rather than the whole web. This teaches format
                and task-following: how to answer, how to use tools, when to stop. In the scene this is
                the step where the sky answer gains its two-sentence shape and an ending.
              </p>
            </section>

            <section class="post-deep-section">
              <h3><span>[03]</span> Preference learning: RLHF and DPO</h3>
              <p>
                Human judgement is easier to give than to demonstrate. Show labelers two responses to
                the same prompt, ask which is better, and train on the comparison.
                <strong>RLHF</strong> (reinforcement learning from human feedback) fits a reward model
                to those preferences and optimizes the policy against it, with a leash keeping it close
                to the SFT model. <strong>DPO</strong> (direct preference optimization) skips the separate
                reward model and optimizes the policy directly on preference pairs. Both push the model
                toward answers people prefer: clearer, safer, more helpful.
              </p>
              <p>
                <strong>What the toy simplifies:</strong> one click in this scene trains nothing. Real
                preference learning aggregates many comparisons, deals with labeler disagreement and
                reward hacking, and applies gradients over many steps &mdash; mostly <em>after</em>
                collecting the pairs, not the moment one is chosen. The lab only shows the
                <em>direction</em> a preference signal pushes: toward the chosen kind of answer, away
                from the other.
              </p>
            </section>

            <section class="post-deep-section">
              <h3><span>[04]</span> Reasoning and verification</h3>
              <p>
                Many modern models get a third phase: reinforcement learning on tasks with checkable
                answers &mdash; maths with a verifiable final value, code that passes tests, logic
                puzzles. The model is rewarded for solutions that check out, which encourages it to
                write intermediate steps, try alternatives and verify its own work. This is
                <strong>RL with verifiable rewards</strong> (RLVR), and it is why &ldquo;reasoning
                models&rdquo; can spend many tokens thinking before answering. At test time you can
                also spend more compute &mdash; sampling several attempts and picking the best &mdash;
                which is sometimes called <em>test-time compute scaling</em>.
              </p>
            </section>

            <section class="post-deep-section">
              <h3><span>[05]</span> Distillation, and what post-training does not do</h3>
              <p>
                There is also <strong>distillation</strong>: training a smaller model on a larger
                model&rsquo;s outputs (or its probability distributions), so the student absorbs some
                of the teacher&rsquo;s skill at a fraction of the size; it can be mixed into any phase
                above. Myth check: post-training does not usually teach the model new facts about the
                world. It mostly teaches <em>behaviour</em> &mdash; format, tone, refusal, tool use
                and reasoning habits. Most raw capability comes from pretraining, and most personality
                comes from this second phase.
              </p>
            </section>

            <p class="post-deep-key">
              <span class="post-deep-key-label">Key idea</span>
              Pretraining teaches the model what text looks like. Post-training teaches it what an
              assistant looks like.
            </p>
          </div>
        </dialog>
      </div>
    `;

    var el = {
      stageBtns: root.querySelectorAll("[data-stage]"),
      stageCount: root.querySelector("[data-stage-count]"),
      stageTitle: root.querySelector("[data-stage-title]"),
      signalChip: root.querySelector("[data-signal-chip]"),
      stageDesc: root.querySelector("[data-stage-desc]"),
      behaviour: root.querySelector("[data-behaviour]"),
      readout: root.querySelector("[data-readout]"),
      announce: root.querySelector("[data-announce]"),
      prevBtn: root.querySelector('[data-action="prev"]'),
      nextBtn: root.querySelector('[data-action="next"]'),
      dialog: root.querySelector("[data-fineprint]"),
      openBtn: root.querySelector("[data-open-fineprint]"),
      closeBtn: root.querySelector("[data-close-fineprint]")
    };

    function promptBlock(prompt) {
      return (
        '<p class="post-prompt">' +
          '<span class="post-prompt-label">Prompt</span>' +
          '<span class="post-prompt-text">\u201c' + escapeHtml(prompt) + "\u201d</span>" +
        "</p>"
      );
    }

    function renderReplyStage(stage) {
      var html = promptBlock(stage.prompt) + '<div class="post-reply">';
      if (stage.steps) {
        html += '<ol class="post-steps">';
        stage.steps.forEach(function (step) {
          html += "<li>" + escapeHtml(step) + "</li>";
        });
        html += "</ol>";
        html +=
          '<p class="post-check"><span class="post-check-tag">Check passed</span> ' +
          escapeHtml(stage.checkLine) +
          "</p>";
      } else {
        html += '<p class="post-reply-text">' + escapeHtml(stage.reply) + "</p>";
      }
      html += '<p class="post-reply-tag">' + escapeHtml(stage.replyTag) + "</p>";
      html += "</div>";
      return html;
    }

    function renderPreferenceStage() {
      var cards = ["a", "b"]
        .map(function (key) {
          var resp = PREF_RESPONSES[key];
          var chosen = state.preference === key;
          var rejected = state.preference !== null && !chosen;
          var traits = resp.traits
            .map(function (t) {
              return '<span class="post-resp-trait">' + escapeHtml(t) + "</span>";
            })
            .join("");
          var tag = "";
          if (chosen) tag = '<span class="post-resp-tag post-resp-tag--chosen">Preferred \u2713</span>';
          else if (rejected) tag = '<span class="post-resp-tag">Not preferred</span>';
          var btnLabel = chosen ? "Preferred \u2713" : "Prefer " + resp.label.slice(-1);
          return (
            '<article class="post-resp-card' + (chosen ? " is-chosen" : "") + (rejected ? " is-not-chosen" : "") + '">' +
              '<p class="post-resp-head"><span class="post-resp-label">' + resp.label + "</span>" + tag + "</p>" +
              '<p class="post-resp-text">' + resp.text + "</p>" +
              '<p class="post-resp-traits" data-traits>' + traits + "</p>" +
              '<button type="button" class="post-prefer-btn" data-prefer="' + key + '" aria-pressed="' +
                (chosen ? "true" : "false") + '">' + btnLabel + "</button>" +
            "</article>"
          );
        })
        .join("");

      return (
        promptBlock(STAGES[2].prompt) +
        '<div class="post-resp-grid">' + cards + "</div>" +
        '<p class="post-toy-note">' +
          "Toy simplification: your click does not train this page. Real RLHF fits a reward model to " +
          "many comparisons (or DPO optimizes the policy directly on pairs) and then trains over many " +
          "steps. Choosing here only shows the <strong>direction</strong> one preference would push." +
        "</p>"
      );
    }

    function renderTraits(traits) {
      var rows = traits
        .map(function (pair) {
          return (
            '<div class="post-trait"><dt>' + escapeHtml(pair[0]) + "</dt>" +
            "<dd>" + escapeHtml(pair[1]) + "</dd></div>"
          );
        })
        .join("");
      return '<dl class="post-traits">' + rows + "</dl>";
    }

    function renderReadout() {
      var stage = STAGES[state.stage];
      var html;
      if (stage.id === "preference") {
        if (!state.preference) {
          html =
            '<p class="post-readout-label">Preference signal</p>' +
            '<p class="post-readout-empty">No preference chosen yet in this toy. Pick a response ' +
            "above to see which way its signal would push the model.</p>";
        } else {
          var resp = PREF_RESPONSES[state.preference];
          var other = PREF_RESPONSES[state.preference === "a" ? "b" : "a"];
          html =
            '<p class="post-readout-label">Toy signal from your choice</p>' +
            renderTraits([
              ["More likely afterwards", "Answers like " + resp.label.slice(-1) + " (" + resp.pushMore + ")"],
              ["Less likely afterwards", "Answers like " + other.label.slice(-1) + " (" + resp.pushLess + ")"],
              ["What real training adds", "Many labelers, many pairs, then RLHF or DPO training steps"]
            ]);
        }
      } else {
        html =
          '<p class="post-readout-label">What this stage changes</p>' + renderTraits(stage.traits);
      }
      el.readout.innerHTML = html;
    }

    function renderStepper() {
      Array.prototype.forEach.call(el.stageBtns, function (btn, i) {
        var isCurrent = i === state.stage;
        var isDone = i < state.stage;
        btn.classList.toggle("is-current", isCurrent);
        btn.classList.toggle("is-done", isDone);
        if (isCurrent) btn.setAttribute("aria-current", "step");
        else btn.removeAttribute("aria-current");
        var currentTag = btn.querySelector("[data-current-tag]");
        var doneTag = btn.querySelector("[data-done-tag]");
        if (currentTag) currentTag.hidden = !isCurrent;
        if (doneTag) doneTag.hidden = !isDone;
      });
      el.stageCount.textContent = "Stage " + (state.stage + 1) + " of " + STAGES.length;
      el.prevBtn.disabled = state.stage === 0;
      el.nextBtn.disabled = state.stage === STAGES.length - 1;
    }

    function renderStage(announceText) {
      var stage = STAGES[state.stage];
      el.stageTitle.textContent = stage.name + " \u2014 " + stage.title;
      el.signalChip.textContent = stage.signalChip;
      el.stageDesc.textContent = stage.desc;
      el.behaviour.innerHTML =
        stage.id === "preference" ? renderPreferenceStage() : renderReplyStage(stage);
      if (stage.id === "preference") bindPreferButtons();
      renderReadout();
      renderStepper();
      if (announceText) el.announce.textContent = announceText;
    }

    function goToStage(index, focusTitle) {
      state.stage = Math.min(STAGES.length - 1, Math.max(0, index));
      var stage = STAGES[state.stage];
      renderStage(
        "Stage " + (state.stage + 1) + " of " + STAGES.length + ": " + stage.name + ". " + stage.title + "."
      );
      if (focusTitle) el.stageTitle.focus();
    }

    function bindPreferButtons() {
      Array.prototype.forEach.call(el.behaviour.querySelectorAll("[data-prefer]"), function (btn) {
        btn.addEventListener("click", function () {
          state.preference = btn.getAttribute("data-prefer");
          var resp = PREF_RESPONSES[state.preference];
          /* Re-render in place; focus stays on the clicked button because
             it is rebuilt with the same data-prefer identity. Restore
             focus explicitly since innerHTML replacement drops it. */
          renderStage(null);
          var again = el.behaviour.querySelector('[data-prefer="' + state.preference + '"]');
          if (again) again.focus();
          el.announce.textContent =
            "Preferred response " + resp.label.slice(-1) + ". Toy signal: pushed toward " +
            resp.pushMore + ".";
        });
      });
    }

    Array.prototype.forEach.call(el.stageBtns, function (btn) {
      btn.addEventListener("click", function () {
        goToStage(parseInt(btn.getAttribute("data-stage"), 10) || 0, false);
      });
    });

    el.prevBtn.addEventListener("click", function () {
      goToStage(state.stage - 1, true);
    });
    el.nextBtn.addEventListener("click", function () {
      goToStage(state.stage + 1, true);
    });

    /* Fine-print dialog: Escape and backdrop close natively with
       showModal; focus returns to the opener either way. */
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
        if (window.LLMGuide.ui && typeof window.LLMGuide.ui.openDialog === "function") {
          window.LLMGuide.ui.openDialog(el.dialog, el.openBtn);
        } else if (typeof el.dialog.showModal === "function") {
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

    renderStage(null);
  };
})();
