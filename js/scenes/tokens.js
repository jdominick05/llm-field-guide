/*
 * Scene 02, Tokens - promoted from the approved night-lab prototype.
 *
 * Classic script, no modules, no dependencies and no network. The tokenizer
 * itself lives in js/lib.js so the unit tests keep covering it; this file
 * only builds the scene DOM inside the root the shell hands it, plus the
 * scene's own fine-print dialog. Page-level chrome (theme, sidebar, mobile
 * bar, scene index, pager) belongs to the shell and is not duplicated here.
 */
(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  /* Lowercase on purpose: the opening text must start with the bare piece
     "the", not shatter into "T h e" before the first character is typed. */
  var DEFAULT_TEXT =
    "the model learns patterns from text and predicts the next token.";

  var PRESETS = [
    { label: "strawberry", value: "strawberry" },
    { label: "unbelievable tokenization", value: "unbelievable tokenization" },
    { label: "Japanese", value: "日本語のテキスト" },
    { label: "emoji", value: "🤖🚀✨" },
    { label: "clear", value: "", muted: true }
  ];

  /* Gives every mount unique ids for its labels and dialog, so a second
     mount (or a test harness mounting the scene twice) cannot collide. */
  var mountCount = 0;

  window.LLMGuide.scenes.tokens = function (root) {
    if (!root) return;
    var lib = window.LLMGuide.lib;

    mountCount += 1;
    var suffix = "-" + mountCount;
    var inputId = "tokens-input" + suffix;
    var hintId = "tokens-input-hint" + suffix;
    var labTitleId = "tokens-lab-title" + suffix;
    var deepTitleId = "tokens-fineprint-title" + suffix;

    root.innerHTML =
      '<header class="tokens-hero">' +
        '<h1 class="tokens-hero-title">Nothing here is a word.</h1>' +
        '<p class="tokens-lede">' +
          "A model never reads your sentence. It reads pieces from a fixed vocabulary, " +
          "each with an ID. Type, and watch the seams appear." +
        "</p>" +
      "</header>" +

      '<section class="tokens-lab" aria-labelledby="' + labTitleId + '">' +
        '<div class="tokens-lab-bar">' +
          '<span id="' + labTitleId + '">You type</span>' +
          '<span class="tokens-lab-tag"><span class="tokens-live-dot" aria-hidden="true"></span> Live toy tokenizer</span>' +
        "</div>" +

        '<label class="tokens-sr-only" for="' + inputId + '">Text to turn into tokens</label>' +
        '<textarea class="tokens-input" id="' + inputId + '" rows="2" maxlength="280" ' +
          'spellcheck="false" autocapitalize="off" autocomplete="off" aria-describedby="' + hintId + '"></textarea>' +
        '<p class="tokens-sr-only" id="' + hintId + '">The middle dot in a piece means a space. Each piece shows its vocabulary ID below it.</p>' +

        '<div class="tokens-readout" aria-hidden="true">' +
          "<span>The model sees</span>" +
          '<span class="tokens-readout-rule"></span>' +
          '<span class="tokens-readout-count" data-token-readout>0 pieces</span>' +
        "</div>" +

        '<div class="tokens-pieces" data-tokens role="group" aria-label="Your text as tokens"></div>' +

        '<div class="tokens-inspector" data-inspector aria-hidden="true">' +
          '<span class="tokens-inspector-prompt">Hover or focus a piece to inspect its ID. Press Enter to pin it.</span>' +
        "</div>" +

        '<p class="tokens-sr-only" data-status role="status" aria-live="polite"></p>' +
      "</section>" +

      '<div class="tokens-meta">' +
        '<p class="tokens-caption">The middle dot is a space. The number below each piece is its vocabulary ID.</p>' +

        '<dl class="tokens-stats">' +
          '<div class="tokens-stat">' +
            '<dt class="tokens-stat-label">Characters</dt>' +
            '<dd class="tokens-stat-num" data-stat="chars">0</dd>' +
          "</div>" +
          '<div class="tokens-stat tokens-stat--signal">' +
            '<dt class="tokens-stat-label">Tokens</dt>' +
            '<dd class="tokens-stat-num" data-stat="tokens">0</dd>' +
          "</div>" +
          '<div class="tokens-stat">' +
            '<dt class="tokens-stat-label">Chars / token</dt>' +
            '<dd class="tokens-stat-num" data-stat="cpt">&mdash;</dd>' +
          "</div>" +
          '<div class="tokens-stat">' +
            '<dt class="tokens-stat-label">Words, for scale</dt>' +
            '<dd class="tokens-stat-num" data-stat="words">0</dd>' +
          "</div>" +
        "</dl>" +

        '<div class="tokens-actions">' +
          '<div class="tokens-presets" role="group" aria-label="Example sentences" data-presets>' +
            '<span class="tokens-presets-label">Try</span>' +
          "</div>" +
          '<button class="tokens-fineprint-btn" type="button" aria-haspopup="dialog" data-open-fineprint>' +
            'The fine print <span class="tokens-btn-mark" aria-hidden="true">+</span>' +
          "</button>" +
        "</div>" +
      "</div>" +

      '<dialog class="tokens-sheet tokens-sheet--deep" data-fineprint aria-labelledby="' + deepTitleId + '">' +
        '<div class="tokens-sheet-head">' +
          '<p class="tokens-sheet-kicker">[02] Tokens / The fine print</p>' +
          '<button class="tokens-sheet-close" type="button" data-close-fineprint aria-label="Close the fine print">' +
            'Close <span aria-hidden="true">&times;</span>' +
          "</button>" +
        "</div>" +

        '<div class="tokens-sheet-scroll">' +
          '<h2 class="tokens-sheet-title" id="' + deepTitleId + '">How tokenization really works.</h2>' +
          '<p class="tokens-sheet-lede">' +
            "The scene is a toy. Here is the real mechanism, and the places this page cuts corners." +
          "</p>" +

          '<section class="tokens-deep-section">' +
            "<h3><span>[01]</span> Byte-pair encoding, briefly</h3>" +
            "<p>" +
              "Most modern models use <strong>byte-level BPE</strong>. Start with raw bytes. " +
              "Count which adjacent pair appears most often across a training corpus, merge it " +
              "into a new symbol, and repeat tens of thousands of times. Frequent sequences " +
              "collapse into one token; rare ones stay split. Vocabularies usually hold " +
              "somewhere between 32k and 200k tokens. Each token gets an integer ID, and the " +
              "model only ever sees those IDs." +
            "</p>" +
          "</section>" +

          '<section class="tokens-deep-section">' +
            "<h3><span>[02]</span> Why spelling is hard</h3>" +
            "<p>" +
              "If &ldquo;strawberry&rdquo; arrives as a few chunks, the model never receives its " +
              "individual letters. Counting the r&rsquo;s becomes a question about the contents " +
              "of chunks, not a string scan. The IDs are arbitrary too: 464 might be " +
              "&ldquo;the&rdquo; and 465 might be &ldquo;banana&rdquo;. The meaningful structure arrives " +
              "later, when each ID becomes a vector." +
            "</p>" +
          "</section>" +

          '<section class="tokens-deep-section">' +
            "<h3><span>[03]</span> Not all text is equal</h3>" +
            "<p>" +
              "English prose, source code and non-Latin scripts can need very different token " +
              "counts for the same meaning. That changes price, speed, and how much fits in " +
              "the context window. <strong>Special tokens</strong> also mark structure rather " +
              "than text: beginning or end of sequence, or roles like user and assistant." +
            "</p>" +
          "</section>" +

          '<section class="tokens-deep-section">' +
            "<h3><span>[04]</span> What this page simplifies</h3>" +
            "<p>" +
              "The vocabulary here is a hand-built toy of <span data-vocab-count></span> pieces. " +
              "It matches the longest piece first; it does not learn BPE merges. Anything " +
              "outside the list falls back to a single character with an ID of 1000 plus its " +
              "code point. So the seams look plausible, but a real model will split the same " +
              "text differently &mdash; and real tokenizers often split an emoji into more than " +
              "one token. This toy has no capitalised variants, so &ldquo;The&rdquo; and " +
              "&ldquo; the&rdquo; still split differently." +
            "</p>" +
          "</section>" +

          '<p class="tokens-deep-key">' +
            '<span class="tokens-deep-key-label">Key idea</span>' +
            "A model&rsquo;s entire universe is its vocabulary of tokens. &ldquo;Understanding " +
            "text&rdquo; means being very good at modelling sequences of these IDs." +
          "</p>" +

          '<p class="tokens-deep-more">' +
            '<a href="guide.html#tokens">Read the full Tokens chapter in the guide <span aria-hidden="true">&rarr;</span></a>' +
            '<span class="tokens-deep-footnote">Counts on this page come from the toy vocabulary, not any real model.</span>' +
          "</p>" +
        "</div>" +
      "</dialog>";

    var input = root.querySelector(".tokens-input");
    var tokensBox = root.querySelector("[data-tokens]");
    var inspector = root.querySelector("[data-inspector]");
    var status = root.querySelector("[data-status]");
    var tokenReadout = root.querySelector("[data-token-readout]");
    var vocabCount = root.querySelector("[data-vocab-count]");
    var presetsBox = root.querySelector("[data-presets]");
    var statChars = root.querySelector('[data-stat="chars"]');
    var statTokens = root.querySelector('[data-stat="tokens"]');
    var statCpt = root.querySelector('[data-stat="cpt"]');
    var statWords = root.querySelector('[data-stat="words"]');

    input.value = DEFAULT_TEXT;

    if (vocabCount) {
      vocabCount.textContent =
        lib && lib.VOCAB && lib.VOCAB.length ? String(lib.VOCAB.length) : "\u2014";
    }

    /* ------------------------------------------------------------------ *
     * Fine-print dialog (the scene's own; the shell owns the index one)
     * ------------------------------------------------------------------ */

    var dialog = root.querySelector("[data-fineprint]");
    var openButton = root.querySelector("[data-open-fineprint]");
    var closeButton = root.querySelector("[data-close-fineprint]");
    var finePrintOpener = null;
    /* True only on the no-showModal path, where Escape would otherwise do
       nothing; a real modal dialog handles Escape itself. */
    var fallbackOpen = false;

    function returnFocus() {
      if (finePrintOpener && document.contains(finePrintOpener)) {
        finePrintOpener.focus();
      }
    }

    function openFinePrint(opener) {
      if (!dialog || dialog.open) return;
      finePrintOpener = opener || document.activeElement;
      if (typeof dialog.showModal === "function") {
        fallbackOpen = false;
        dialog.showModal();
      } else {
        fallbackOpen = true;
        dialog.setAttribute("open", "");
      }
      if (closeButton) closeButton.focus();
    }

    function closeFinePrint() {
      if (!dialog) return;
      fallbackOpen = false;
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      } else if (dialog.open || dialog.hasAttribute("open")) {
        dialog.removeAttribute("open");
        returnFocus();
      }
    }

    if (dialog) {
      /* Escape and the close button both land here via the close event;
         returning focus is handled in this one place. */
      dialog.addEventListener("close", returnFocus);
      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) closeFinePrint();
      });
      dialog.addEventListener("keydown", function (event) {
        if (!fallbackOpen) return;
        if (event.key === "Escape" || event.key === "Esc") {
          event.preventDefault();
          closeFinePrint();
        }
      });
    }
    if (openButton) {
      openButton.addEventListener("click", function () {
        openFinePrint(openButton);
      });
    }
    if (closeButton) {
      closeButton.addEventListener("click", closeFinePrint);
    }

    /* Presets are wired even without the library: clicking one reports the
       missing library rather than a dead button. */
    PRESETS.forEach(function (preset) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = preset.muted
        ? "tokens-preset tokens-preset--muted"
        : "tokens-preset";
      button.textContent = preset.label;
      button.setAttribute("data-example", preset.value);
      if (preset.value && preset.value !== preset.label) {
        button.setAttribute("title", preset.value);
      }
      button.addEventListener("click", function (event) {
        input.value = preset.value;
        if (lib) {
          render({ animate: true });
          resizeInput(true);
        }
        /* Keyboard activation (detail 0) hands the user straight to the
           field they are about to keep typing in. */
        if (event.detail === 0) input.focus();
      });
      presetsBox.appendChild(button);
    });

    if (!lib) {
      tokensBox.textContent =
        "The shared library did not load, so the tokenizer is unavailable.";
      return;
    }

    var current = [];
    /* Index pinned via Enter/Space/click, or -1. While pinned, hover and
       focus inspection leave the inspector on the pinned piece. */
    var pinnedIndex = -1;
    var freshTimer = null;
    var announceTimer = null;
    var lastRootWidth = -1;

    /* ------------------------------------------------------------------ *
     * Text helpers
     * ------------------------------------------------------------------ */

    /* lib.tokenize advances by code point, so an emoji is one piece here.
       safeDisplay only repairs genuinely lone surrogates (say, from broken
       pasted text) so they never reach the DOM as invalid characters. */
    function safeDisplay(str) {
      var out = "";
      for (var i = 0; i < str.length; i++) {
        var code = str.charCodeAt(i);
        if (code >= 0xd800 && code <= 0xdbff) {
          var next = str.charCodeAt(i + 1);
          if (next >= 0xdc00 && next <= 0xdfff) {
            out += str.charAt(i) + str.charAt(i + 1);
            i++;
          } else {
            out += "\ufffd";
          }
        } else if (code >= 0xdc00 && code <= 0xdfff) {
          out += "\ufffd";
        } else {
          out += str.charAt(i);
        }
      }
      return out;
    }

    function pieceDisplay(text) {
      return safeDisplay(lib.displayToken(text).replace(/\t/g, "\u21e5"));
    }

    function spoken(text) {
      return text
        .replace(/ /g, "space ")
        .replace(/\n/g, "line break ")
        .replace(/\t/g, "tab ");
    }

    function countCodePoints(str) {
      return Array.from(str).length;
    }

    /* The inspector's note, shared verbatim with each chip's accessible
       name: the visible inspector is aria-hidden, so this text must also
       reach screen-reader users through the chip itself. */
    function inspectorNote(token) {
      if (token.id >= 1000) {
        var cp = token.text.codePointAt(0);
        var hex = cp.toString(16).toUpperCase();
        while (hex.length < 4) hex = "0" + hex;
        return "fallback character / U+" + hex + " / not in the toy vocabulary";
      }
      return "from the toy vocabulary / " +
        countCodePoints(token.text) +
        (countCodePoints(token.text) === 1 ? " character" : " characters");
    }

    function formatCpt(chars, tokens) {
      if (!tokens) return "\u2014";
      return (chars / tokens).toFixed(2);
    }

    /* ------------------------------------------------------------------ *
     * Render
     * ------------------------------------------------------------------ */

    function setStat(node, value) {
      if (node) node.textContent = String(value);
    }

    function resetInspector() {
      inspector.replaceChildren();
      var prompt = document.createElement("span");
      prompt.className = "tokens-inspector-prompt";
      prompt.textContent = "Hover or focus a piece to inspect its ID. Press Enter to pin it.";
      inspector.appendChild(prompt);
    }

    function announce(text) {
      if (!status) return;
      window.clearTimeout(announceTimer);
      announceTimer = window.setTimeout(function () {
        status.textContent = text;
      }, 420);
    }

    /* Immediate variant for direct activation (pinning a piece), so the
       user hears the result of their keypress without the typing delay. */
    function announceNow(text) {
      if (!status) return;
      window.clearTimeout(announceTimer);
      status.textContent = text;
    }

    function makeChip(token, index) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "token-chip";
      chip.setAttribute("data-index", String(index));
      chip.tabIndex = index === 0 ? 0 : -1;
      chip.setAttribute("aria-pressed", "false");

      var shown = pieceDisplay(token.text);
      chip.setAttribute(
        "aria-label",
        "Piece " + (index + 1) + ": " + shown + "#" + token.id +
          ". Token " + spoken(token.text) + ", id " + token.id + ". " +
          inspectorNote(token) + "."
      );

      var text = document.createElement("span");
      text.className = "token-chip-text";
      text.textContent = shown;

      var id = document.createElement("span");
      id.className = "token-chip-id";
      id.textContent = "#" + token.id;

      chip.appendChild(text);
      chip.appendChild(id);
      return chip;
    }

    function removeFresh() {
      window.clearTimeout(freshTimer);
      tokensBox.classList.remove("is-fresh");
    }

    function render(options) {
      var opts = options || {};
      var text = input.value;
      var tokens;

      try {
        tokens = text.length ? lib.tokenize(text) : [];
      } catch (err) {
        tokens = [];
      }

      current = tokens;
      pinnedIndex = -1;
      removeFresh();
      resetInspector();
      tokensBox.replaceChildren();

      if (!text.length) {
        var empty = document.createElement("p");
        empty.className = "tokens-empty";
        empty.textContent =
          "Start typing, or pick an example below. Every piece is a vocabulary entry.";
        tokensBox.appendChild(empty);
      } else {
        tokens.forEach(function (token, index) {
          tokensBox.appendChild(makeChip(token, index));
        });
      }

      var chars = countCodePoints(text);
      var words = text.trim() ? text.trim().split(/\s+/).length : 0;

      setStat(statChars, chars);
      setStat(statTokens, tokens.length);
      setStat(statCpt, formatCpt(chars, tokens.length));
      setStat(statWords, words);

      if (tokenReadout) {
        tokenReadout.textContent =
          tokens.length + (tokens.length === 1 ? " piece" : " pieces");
      }

      tokensBox.setAttribute(
        "aria-label",
        tokens.length
          ? "Your text as " + tokens.length + (tokens.length === 1 ? " token" : " tokens") + ". Use arrow keys to inspect. Press Enter on a piece to pin its details."
          : "No text to tokenize yet."
      );

      /* The boot render passes silent: announcing the initial counts 420ms
         after load talks over the page for no user action. Typing and
         preset renders still announce. */
      if (!opts.silent) {
        announce(
          text.length
            ? chars + (chars === 1 ? " character" : " characters") + ", " +
              tokens.length + (tokens.length === 1 ? " token" : " tokens") + "."
            : "No text yet."
        );
      }

      if (opts.animate && tokens.length) {
        /* Force a style flush so the same class can restart the animation. */
        void tokensBox.offsetWidth;
        tokensBox.classList.add("is-fresh");
        freshTimer = window.setTimeout(removeFresh, 900);
      }
    }

    /* ------------------------------------------------------------------ *
     * Inspector
     * ------------------------------------------------------------------ */

    function inspect(index) {
      var token = current[index];
      if (!token) return;
      /* A pinned piece owns the inspector until it is unpinned. */
      if (pinnedIndex !== -1 && index !== pinnedIndex) return;

      var chips = tokensBox.querySelectorAll(".token-chip");
      Array.prototype.forEach.call(chips, function (chip, i) {
        chip.classList.toggle("is-active", i === index);
      });

      inspector.replaceChildren();

      var id = document.createElement("span");
      id.className = "tokens-inspector-id";
      id.textContent = "#" + token.id;

      var piece = document.createElement("span");
      piece.className = "tokens-inspector-piece";
      piece.textContent = '"' + pieceDisplay(token.text) + '"';

      var sep = document.createElement("span");
      sep.className = "tokens-inspector-sep";
      sep.setAttribute("aria-hidden", "true");
      sep.textContent = "/";

      var note = document.createElement("span");
      note.className = "tokens-inspector-note";
      note.textContent = inspectorNote(token);

      inspector.appendChild(id);
      inspector.appendChild(piece);
      inspector.appendChild(sep);
      inspector.appendChild(note);
    }

    /* Enter/Space (and click) on a chip pins that piece in the inspector,
       so activation does something real; pressing again unpins it and the
       inspector goes back to following hover/focus. */
    function togglePin(index) {
      var token = current[index];
      if (!token) return;

      var chips = tokensBox.querySelectorAll(".token-chip");
      var pinning = pinnedIndex !== index;
      pinnedIndex = pinning ? index : -1;

      Array.prototype.forEach.call(chips, function (chip, i) {
        chip.setAttribute("aria-pressed", pinning && i === index ? "true" : "false");
        chip.classList.toggle("is-pinned", pinning && i === index);
      });

      inspect(index);
      announceNow(
        (pinning ? "Pinned piece " : "Unpinned piece ") + (index + 1) +
          ": " + spoken(token.text) + ", id " + token.id + ". " +
          inspectorNote(token) + "."
      );
    }

    function chipFromEvent(event) {
      var target = event.target;
      if (!target || !target.closest) return null;
      return target.closest(".token-chip");
    }

    tokensBox.addEventListener("pointerover", function (event) {
      var chip = chipFromEvent(event);
      if (!chip) return;
      if (event.relatedTarget && chip.contains(event.relatedTarget)) return;
      inspect(Number(chip.getAttribute("data-index")));
    });

    tokensBox.addEventListener("focusin", function (event) {
      var chip = chipFromEvent(event);
      if (!chip) return;
      inspect(Number(chip.getAttribute("data-index")));
    });

    tokensBox.addEventListener("click", function (event) {
      var chip = chipFromEvent(event);
      if (!chip) return;
      togglePin(Number(chip.getAttribute("data-index")));
    });

    tokensBox.addEventListener("keydown", function (event) {
      var chip = chipFromEvent(event);
      if (!chip) return;

      var chips = Array.prototype.slice.call(tokensBox.querySelectorAll(".token-chip"));
      var index = chips.indexOf(chip);
      if (index < 0) return;

      var next = null;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") next = index + 1;
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = index - 1;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = chips.length - 1;

      if (next === null) return;
      event.preventDefault();
      next = Math.max(0, Math.min(chips.length - 1, next));

      Array.prototype.forEach.call(chips, function (c, i) {
        c.tabIndex = i === next ? 0 : -1;
      });
      chips[next].focus();
      inspect(next);
    });

    /* ------------------------------------------------------------------ *
     * Input sizing
     * ------------------------------------------------------------------ */

    function resizeInput(force) {
      var width = root.clientWidth;
      /* Re-measuring on every ResizeObserver tick would feed back into the
         observer through the height change, so only redo the work when the
         width actually moved (or the caller insists). */
      if (!force && width === lastRootWidth && input.style.height) return;
      lastRootWidth = width;
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, 210) + "px";
    }

    input.addEventListener("input", function () {
      render();
      resizeInput(true);
    });

    if (typeof window.ResizeObserver === "function") {
      var resizeObserver = new window.ResizeObserver(function () {
        resizeInput(false);
      });
      resizeObserver.observe(root);
    } else {
      window.addEventListener("resize", function () {
        resizeInput(true);
      });
    }

    /* ------------------------------------------------------------------ *
     * Boot
     * ------------------------------------------------------------------ */

    resizeInput(true);
    render({ animate: true, silent: true });
    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(function () {
        resizeInput(true);
      });
    }
  };
})();
