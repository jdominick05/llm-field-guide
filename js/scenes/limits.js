/*
 * Scene 11 - Where they fail: spot the unsupported claim.
 *
 * A fixed, constructed example: an invented ferry notice (the source) and
 * a short model-style answer written for this scene. The reader marks each
 * of the five claims supported/unsupported, then "Check answers" reveals
 * the verdict against the source. No live model, no network: the answer
 * below is authored text, labelled as a constructed example.
 *
 * Verdicts are three-way (supported / contradicted / absent from source)
 * even though the marking is two-way - "unsupported" covers both a claim
 * the source contradicts and one it simply never mentions, and the reveal
 * says which. The full explanation lives in the fine-print dialog.
 */
(function () {
  "use strict";
  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  var instanceCount = 0;

  /* The model-style answer, claim by claim. `supported` is the two-way
     answer the reader marks; `kind` is the finer verdict shown on reveal;
     `why` quotes the deciding line of the source (or its absence). */
  var CLAIMS = [
    {
      text: "Crossings run every 30 minutes from 06:00.",
      supported: true,
      kind: "supported",
      verdict: "Supported by the source",
      why: "The notice says so outright: crossings every 30 minutes, from 06:00."
    },
    {
      text: "An adult single costs £4.20, and bicycles travel free.",
      supported: true,
      kind: "supported",
      verdict: "Supported by the source",
      why: "Both halves are stated: the £4.20 adult fare, and bicycles carried free (subject to space)."
    },
    {
      text: "Children under five travel free.",
      supported: true,
      kind: "supported",
      verdict: "Supported by the source",
      why: "Stated directly in the notice, in the same sentence as the fare."
    },
    {
      text: "The last Sunday sailing leaves at 23:00, the same as every other night.",
      supported: false,
      kind: "contradicted",
      verdict: "Contradicted by the source",
      why: "The notice gives Sundays an earlier last sailing: 22:00. The claim sounds just as confident — and it is wrong against the evidence."
    },
    {
      text: "You can pay with a contactless card on board.",
      supported: false,
      kind: "absent",
      verdict: "Not in the source",
      why: "Plausible — and possibly true in real life — but the notice never mentions payment. Unsupported is not the same as false; it means this source cannot settle it."
    }
  ];

  window.LLMGuide.scenes.limits = function (root) {
    if (!root || root.dataset.sceneMounted === "limits") return;
    root.dataset.sceneMounted = "limits";

    instanceCount += 1;
    var uid = instanceCount;
    var ids = {
      labTitle: "lim-lab-title-" + uid,
      sourceTitle: "lim-source-title-" + uid,
      answerTitle: "lim-answer-title-" + uid,
      progress: "lim-progress-" + uid,
      dialogTitle: "lim-dialog-title-" + uid
    };

    var state = {
      marks: CLAIMS.map(function () { return null; }), /* "supported" | "unsupported" | null */
      revealed: false
    };

    function claimListItems() {
      return CLAIMS.map(function (claim, i) {
        var no = i + 1;
        return (
          '<li class="lim-claim" data-claim="' + i + '">' +
            '<span class="lim-claim-no" aria-hidden="true">' + no + "</span>" +
            '<div class="lim-claim-main">' +
              '<p class="lim-claim-text">' +
                '<span class="lim-sr-only">Claim ' + no + ": </span>" + claim.text +
              "</p>" +
              '<div class="lim-claim-mark" role="group" aria-label="Claim ' + no +
                ': mark supported or unsupported">' +
                '<button type="button" class="lim-mark lim-mark--supported" data-mark="supported" data-claim="' + i +
                  '" aria-pressed="false" aria-label="Claim ' + no + ': supported">Supported</button>' +
                '<button type="button" class="lim-mark lim-mark--unsupported" data-mark="unsupported" data-claim="' + i +
                  '" aria-pressed="false" aria-label="Claim ' + no + ': unsupported">Unsupported</button>' +
              "</div>" +
              '<div class="lim-verdict" data-verdict hidden>' +
                '<p class="lim-verdict-head"><span class="lim-badge" data-badge></span>' +
                '<span class="lim-yourmark" data-yourmark></span></p>' +
                '<p class="lim-why" data-why></p>' +
              "</div>" +
            "</div>" +
          "</li>"
        );
      }).join("");
    }

    root.innerHTML = `
      <div class="lim-hero">
        <p class="lim-eyebrow">[11] Where they fail</p>
        <h1 class="lim-title">Fluent is not the same as true.</h1>
        <p class="lim-lede">
          A model is trained to produce a plausible continuation, not a verified one.
          Mark each claim in this answer against the source &mdash; then check where the confidence outran the evidence.
        </p>
      </div>

      <section class="lim-lab" aria-labelledby="${ids.labTitle}">
        <div class="lim-lab-bar">
          <span id="${ids.labTitle}">Spot the unsupported claim</span>
          <span class="lim-lab-tag">Constructed example &mdash; no live model</span>
        </div>

        <p class="lim-instructions" id="${ids.progress}">
          Read the source, then mark every claim <strong>Supported</strong> or <strong>Unsupported</strong>
          by that source alone. &ldquo;Unsupported&rdquo; also means <em>not mentioned at all</em> &mdash;
          a claim can sound right and still have no evidence behind it here.
        </p>

        <div class="lim-stage">
          <section class="lim-source" aria-labelledby="${ids.sourceTitle}">
            <h2 class="lim-pane-title" id="${ids.sourceTitle}">The source</h2>
            <p class="lim-source-kind">Harbour Ferry &mdash; service notice</p>
            <ul class="lim-source-list">
              <li>Crossings run every 30 minutes, from 06:00 to 23:00.</li>
              <li>Adult single fare: &pound;4.20. Children under five travel free.</li>
              <li>Bicycles are carried free, subject to space.</li>
              <li>On Sundays the last sailing is at 22:00.</li>
              <li>Please arrive at the pier at least 10 minutes before departure.</li>
            </ul>
            <p class="lim-source-note">Invented notice, written for this exercise. Judge the answer against this text and nothing else.</p>
          </section>

          <section class="lim-answer" aria-labelledby="${ids.answerTitle}">
            <h2 class="lim-pane-title" id="${ids.answerTitle}">The model&rsquo;s answer <span class="lim-pane-sub">(constructed)</span></h2>
            <p class="lim-answer-intro">
              &ldquo;Thinking of the harbour ferry? Here is what to expect: &hellip;&rdquo;
              The five sentences below were written for this scene &mdash; one fluent paragraph,
              the way a model would phrase it.
            </p>
            <ol class="lim-claims">${claimListItems()}</ol>
          </section>
        </div>

        <div class="lim-actions">
          <p class="lim-progress" data-progress role="status">0 of 5 marked</p>
          <div class="lim-action-btns">
            <button type="button" class="lim-btn lim-btn--ghost" data-reset>Reset</button>
            <button type="button" class="lim-btn lim-btn--primary" data-check>Check answers</button>
          </div>
        </div>

        <div class="lim-results" data-results hidden>
          <p class="lim-score" data-score></p>
          <p class="lim-results-note" data-results-note></p>
        </div>

        <p class="lim-honest-note">
          This answer is a fixed, constructed example &mdash; nothing here generates text.
          Verdicts are judged against the notice above only: &ldquo;not in the source&rdquo; does not mean false in the world.
        </p>
      </section>

      <div class="lim-failures">
        <div class="lim-failure">
          <h2 class="lim-failure-title">Hallucination</h2>
          <p>A plausible detail that the evidence contradicts &mdash; or never mentions. Claim 4 and claim 5 arrived in the same confident tone as the true ones.</p>
        </div>
        <div class="lim-failure">
          <h2 class="lim-failure-title">Staleness</h2>
          <p>Weights are a snapshot from training. A fact that <em>was</em> true can be repeated after the world moved on &mdash; newer facts must arrive via context or tools.</p>
        </div>
        <div class="lim-failure">
          <h2 class="lim-failure-title">Eval gap</h2>
          <p>A benchmark score is not proof on your cases. &ldquo;It felt better&rdquo; is not a measurement; a small private eval, scored the same way every time, is.</p>
        </div>
      </div>

      <div class="lim-meta">
        <p class="lim-caption">The tone never changes when the model leaves the evidence. That is the point: fluency is trained; truth is not checkable from the tone.</p>
        <button class="lim-btn lim-btn--fine" type="button" data-open-deep aria-haspopup="dialog">
          The fine print
          <span class="lim-btn-mark" aria-hidden="true">+</span>
        </button>
      </div>

      <dialog class="lim-sheet" data-deep-dialog aria-labelledby="${ids.dialogTitle}">
        <div class="lim-sheet-head">
          <p class="lim-sheet-kicker">[11] Where they fail / The fine print</p>
          <button class="lim-sheet-close" type="button" data-close-deep aria-label="Close the fine print">
            Close <span aria-hidden="true">&times;</span>
          </button>
        </div>

        <div class="lim-sheet-scroll">
          <h2 class="lim-deep-title" id="${ids.dialogTitle}">Why &ldquo;it sounds right&rdquo; is not verification.</h2>
          <p class="lim-deep-lede">
            The exercise above is small on purpose. Here is the mechanism behind the gaps,
            the other honest limits, and what to do instead of trusting the tone.
          </p>

          <section class="lim-deep-section">
            <h3><span>[01]</span> Hallucination: plausible, not true</h3>
            <p>
              A model is optimized to produce a <strong>plausible continuation</strong>, not a true one.
              When it does not know something, &ldquo;I don&rsquo;t know&rdquo; is only one possible continuation
              among many &mdash; and often not the most likely one, because training text is full of confident
              answers. It has no internal truth oracle and no belief state to consult; it generates the most
              helpful-<em>looking</em> sequence, and sometimes that sequence is wrong.
            </p>
            <p>
              In the exercise, claim 5 is the subtle case: contactless payment is perfectly plausible, but the
              source is silent. A check against evidence can only say <em>unsupported</em> &mdash; it cannot tell
              you the claim is false. Mitigations help but do not cure: grounding in retrieved sources, requiring
              citations, tools (search, calculators, code execution), training to abstain, and a separate
              verification pass. The structural fix is to make output <strong>checkable</strong> &mdash; a quote,
              a link, a test &mdash; rather than to trust the tone.
            </p>
          </section>

          <section class="lim-deep-section">
            <h3><span>[02]</span> Staleness: a snapshot, not a live feed</h3>
            <p>
              Weight-encoded knowledge is a <strong>snapshot taken at training time</strong> (a knowledge cutoff).
              Anything newer must arrive through the context window or through tools. So a model can repeat a
              once-true timetable, price or office-holder with undiminished confidence after the world has moved
              on. That is staleness, and it is a different failure from hallucination: the answer was supported
              once, by evidence that has since expired. The antidote is the same discipline as the exercise:
              check against a current source, not against how right the sentence feels.
            </p>
          </section>

          <section class="lim-deep-section">
            <h3><span>[03]</span> Eval gaps: scores are not your task</h3>
            <p>
              Evaluation is part of the limit. Public benchmarks saturate quickly and can leak into training data
              (<strong>contamination</strong>), so a high score is not proof of skill on your task. The reliable
              move is a <strong>small private eval</strong> built from real cases you care about, scored the same
              way every time &mdash; which is, in miniature, what you just did: fixed cases, fixed source, same
              verdict rule. &ldquo;It felt better&rdquo; is not a measurement, and a fluent demo is not an eval.
            </p>
          </section>

          <section class="lim-deep-section">
            <h3><span>[04]</span> Privacy: what you paste leaves your machine</h3>
            <p>
              Prompts travel to wherever the model runs. Check the retention and training policies of the service
              you use, and <strong>do not paste secrets</strong> &mdash; credentials, private documents, personal
              data &mdash; into a chat box. Redact first, ask whether the task needs the sensitive detail at all,
              and remember that &ldquo;no memory between calls&rdquo; cuts both ways: the model does not remember
              you, but the service may log the call. Persistence is a product feature built around the model,
              not a property of the weights.
            </p>
          </section>

          <section class="lim-deep-section">
            <h3><span>[05]</span> Other honest limits</h3>
            <p>
              A small per-step error rate compounds over a long chain (<strong>multi-step fragility</strong>),
              answers can shift with framing rather than evidence (<strong>sycophancy</strong> and prompt
              sensitivity), and more context is not always better context (&ldquo;lost in the middle&rdquo;).
              None of these announce themselves in the tone of the answer &mdash; which is why verification has
              to be a step you add, not a feeling you wait for.
            </p>
          </section>

          <section class="lim-deep-section">
            <h3><span>[06]</span> What this scene simplifies</h3>
            <p>
              The notice and the answer are <strong>invented and fixed</strong> for this exercise; nothing here
              generates text or calls a model. Real answers mix supported, contradicted and absent claims in
              messier proportions, and judging them needs the actual source material &mdash; here the verdicts
              were authored with the claims, so the check is exact. Two wrong stories to avoid: that the model
              <em>understands exactly like a person</em>, and that it is <em>just random noise</em>. It is
              neither: a statistical model of text with no ground truth to check itself against.
            </p>
          </section>

          <p class="lim-deep-key">
            <span class="lim-deep-key-label">Key idea</span>
            Fluent confidence is a style, not evidence. Make the output checkable &mdash;
            quote, link, test &mdash; and check it against the source, every time.
          </p>

          <p class="lim-deep-more">
            <a href="guide.html#limits">Read the full Where they fail chapter in the current guide <span aria-hidden="true">&rarr;</span></a>
            <span class="lim-deep-footnote">Constructed example: the ferry notice and answer are invented; the failure modes are the chapter&rsquo;s.</span>
          </p>
        </div>
      </dialog>
    `;

    var el = {
      claims: root.querySelectorAll("li.lim-claim"),
      markBtns: root.querySelectorAll("[data-mark]"),
      verdicts: root.querySelectorAll("[data-verdict]"),
      progress: root.querySelector("[data-progress]"),
      checkBtn: root.querySelector("[data-check]"),
      resetBtn: root.querySelector("[data-reset]"),
      results: root.querySelector("[data-results]"),
      score: root.querySelector("[data-score]"),
      resultsNote: root.querySelector("[data-results-note]"),
      dialog: root.querySelector("[data-deep-dialog]"),
      openDeep: root.querySelector("[data-open-deep]"),
      closeDeep: root.querySelector("[data-close-deep]")
    };

    function markedCount() {
      return state.marks.filter(function (m) { return m !== null; }).length;
    }

    function renderProgress() {
      el.progress.textContent = markedCount() + " of " + CLAIMS.length + " marked";
    }

    function renderMarks() {
      el.markBtns.forEach(function (btn) {
        var i = Number(btn.getAttribute("data-claim"));
        var val = btn.getAttribute("data-mark");
        btn.setAttribute("aria-pressed", state.marks[i] === val ? "true" : "false");
      });
      renderProgress();
    }

    function markLabel(val) {
      if (val === "supported") return "Supported";
      if (val === "unsupported") return "Unsupported";
      return "Unmarked";
    }

    function reveal() {
      var correct = 0;
      CLAIMS.forEach(function (claim, i) {
        var li = el.claims[i];
        var verdict = el.verdicts[i];
        var mark = state.marks[i];
        var expected = claim.supported ? "supported" : "unsupported";
        var ok = mark === expected;
        if (ok) correct += 1;

        li.classList.add("is-revealed", "is-" + claim.kind);
        li.classList.toggle("is-correct", ok);
        li.classList.toggle("is-wrong", !ok);

        var badge = verdict.querySelector("[data-badge]");
        var sym = claim.kind === "supported" ? "✓ " : claim.kind === "contradicted" ? "✗ " : "? ";
        badge.textContent = sym + claim.verdict;

        var yourmark = verdict.querySelector("[data-yourmark]");
        yourmark.textContent =
          "You marked: " + markLabel(mark) + (mark === null ? "" : ok ? " — correct" : " — not quite");

        verdict.querySelector("[data-why]").textContent = claim.why;
        verdict.hidden = false;
      });

      el.markBtns.forEach(function (btn) { btn.disabled = true; });
      el.checkBtn.disabled = true;
      el.checkBtn.textContent = "Checked";

      el.score.textContent =
        correct === CLAIMS.length
          ? "You got all " + CLAIMS.length + " right."
          : "You marked " + correct + " of " + CLAIMS.length + " correctly.";
      el.resultsNote.textContent =
        correct === CLAIMS.length
          ? "Every verdict matched the source. Notice claims 4 and 5 anyway: they were written to sound exactly like the true ones."
          : "The mismatches are the lesson — re-read the notice lines quoted under each claim, then Reset and try again.";
      el.results.hidden = false;
      el.progress.textContent =
        "Checked: " + correct + " of " + CLAIMS.length + " correct";
    }

    function reset() {
      state.marks = CLAIMS.map(function () { return null; });
      state.revealed = false;
      CLAIMS.forEach(function (claim, i) {
        var li = el.claims[i];
        li.classList.remove("is-revealed", "is-supported", "is-contradicted", "is-absent", "is-correct", "is-wrong");
        el.verdicts[i].hidden = true;
      });
      el.markBtns.forEach(function (btn) { btn.disabled = false; });
      el.checkBtn.disabled = false;
      el.checkBtn.textContent = "Check answers";
      el.results.hidden = true;
      el.score.textContent = "";
      el.resultsNote.textContent = "";
      renderMarks();
    }

    el.markBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (state.revealed) return;
        var i = Number(btn.getAttribute("data-claim"));
        var val = btn.getAttribute("data-mark");
        /* Toggle: clicking the active mark again clears it. */
        state.marks[i] = state.marks[i] === val ? null : val;
        renderMarks();
      });
    });

    el.checkBtn.addEventListener("click", function () {
      if (state.revealed) return;
      state.revealed = true;
      reveal();
    });

    el.resetBtn.addEventListener("click", reset);

    /* Fine-print dialog: open, close (button / backdrop / Escape), return focus. */
    function openDialog() {
      if (!el.dialog) return;
      if (typeof el.dialog.showModal === "function") {
        if (!el.dialog.open) el.dialog.showModal();
      } else {
        el.dialog.setAttribute("open", "");
      }
      if (el.closeDeep) el.closeDeep.focus();
    }

    function closeDialog() {
      if (!el.dialog) return;
      if (typeof el.dialog.close === "function" && el.dialog.open) {
        el.dialog.close();
      } else {
        el.dialog.removeAttribute("open");
        if (el.openDeep) el.openDeep.focus();
      }
    }

    if (el.openDeep) el.openDeep.addEventListener("click", openDialog);
    if (el.closeDeep) el.closeDeep.addEventListener("click", closeDialog);
    if (el.dialog) {
      el.dialog.addEventListener("click", function (event) {
        if (event.target === el.dialog) closeDialog();
      });
      el.dialog.addEventListener("close", function () {
        if (el.openDeep) el.openDeep.focus();
      });
      if (typeof el.dialog.showModal !== "function") {
        el.dialog.addEventListener("keydown", function (event) {
          if (event.key === "Escape") closeDialog();
        });
      }
    }

    renderMarks();
  };
})();
