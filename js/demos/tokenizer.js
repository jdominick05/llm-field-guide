(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.demos = window.LLMGuide.demos || {};

  var DEFAULT_TEXT =
    "The model learns patterns from text and predicts the next token.";

  var EXAMPLES = [
    "strawberry",
    "unbelievable tokenization",
    "LLMs are autocomplete with extra steps",
    "Hello, world! 42 is 100% sure?"
  ];

  /* lib.tokenize advances by code point, so an emoji is a single token and
     passes through untouched. safeDisplay only rewrites genuinely lone
     surrogates (say, from broken pasted text) as U+FFFD so they never
     reach the DOM. */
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

  window.LLMGuide.demos.tokenizer = function (root) {
    var lib = window.LLMGuide.lib;
    if (!lib) {
      root.textContent = "This demo needs the shared library, which did not load.";
      return;
    }

    root.innerHTML =
      '<div class="demo-head">' +
        '<span class="demo-title">Try it &middot; Tokenizer</span>' +
        '<span class="demo-tag">Tokens, not words</span>' +
      "</div>" +
      '<div class="demo-body tok-body">' +
        '<p class="tok-intro">A model never sees your sentence as words, or as letters. ' +
          "First, a <strong>tokenizer</strong> chops the text into chunks called <strong>tokens</strong>, " +
          "and each chunk is swapped for a number called its <strong>id</strong>. " +
          "Notice the middle dot <strong>&middot;</strong> where a space belongs: that space is glued to the token that follows it, so <strong>&middot;model</strong> is one token.</p>" +

        '<label class="tok-label" for="tok-input">Type something to chop into tokens ' +
          '<span class="tok-label-hint">(280 characters max)</span></label>' +
        '<textarea class="tok-input" id="tok-input" rows="2" maxlength="280" ' +
          'aria-describedby="tok-hint"></textarea>' +
        '<p class="tok-hint" id="tok-hint">Try a long word, some numbers, or an emoji &mdash; nothing you type can break it.</p>' +

        '<div class="tok-controls">' +
          '<div class="tok-examples">' +
            '<span class="tok-controls-label" id="tok-examples-label">Or tap an example</span>' +
            '<div class="btn-row tok-example-row" role="group" aria-labelledby="tok-examples-label">' +
              '<button type="button" class="btn tok-example" data-example="0">strawberry</button>' +
              '<button type="button" class="btn tok-example" data-example="1">unbelievable tokenization</button>' +
              '<button type="button" class="btn tok-example" data-example="2">LLMs are autocomplete with extra steps</button>' +
              '<button type="button" class="btn tok-example" data-example="3" title="Hello, world! 42 is 100% sure?">Punctuation + numbers</button>' +
              '<button type="button" class="btn btn--ghost tok-example" data-example="reset">Reset sentence</button>' +
            "</div>" +
          "</div>" +
          '<div class="tok-toggle">' +
            '<span class="tok-controls-label" id="tok-toggle-label">Token ids</span>' +
            '<div class="seg" role="group" aria-labelledby="tok-toggle-label">' +
              '<button type="button" class="tok-ids-btn" data-show-ids="false" aria-pressed="false">Hide ids</button>' +
              '<button type="button" class="tok-ids-btn" data-show-ids="true" aria-pressed="true">Show ids</button>' +
            "</div>" +
          "</div>" +
        "</div>" +

        '<div class="tok-chips tok-show-ids" role="group" aria-label="Your text chopped into tokens"></div>' +

        '<p class="tok-rebuilt"><span class="tok-rebuilt-label">Pieces back together:</span> ' +
          '<span class="tok-rebuilt-text"></span></p>' +

        '<div class="tok-stats">' +
          '<div class="stat"><div class="stat-value tok-stat-chars">0</div><div class="stat-label">Characters</div></div>' +
          '<div class="stat"><div class="stat-value tok-stat-tokens">0</div><div class="stat-label">Tokens</div></div>' +
          '<div class="stat"><div class="stat-value tok-stat-cpt">&mdash;</div><div class="stat-label">Chars per token</div></div>' +
          '<div class="stat"><div class="stat-value tok-stat-words">0</div><div class="stat-label">Words (for comparison)</div></div>' +
        "</div>" +

        '<p class="demo-note tok-vocab-note">Vocabulary note: the ids above come from a <strong>toy vocabulary</strong> of ' +
          '<span class="tok-vocab-count"></span> pieces built for this page, so real models will chop the same text differently. ' +
          "This toy does not run BPE: it greedily takes the <strong>longest matching</strong> piece from that little list, " +
          "whereas real BPE uses <strong>learned merges</strong> &mdash; pairs of pieces glued together in the order learned from frequent text. " +
          "Anything not in that list &mdash; capitals, most emoji, an unusual letter &mdash; falls back to a single character with a big id (1000 plus its code point), so an emoji becomes one chip here, not two. " +
          "That fallback is the giveaway that a piece was not common enough to earn its own token.</p>" +

        '<div class="tok-explain">' +
          '<p class="tok-explain-title">Why do common words stay whole, but &ldquo;strawberry&rdquo; falls apart?</p>' +
          "<p>Real tokenizers such as <strong>BPE</strong> (byte-pair encoding) learn their pieces by looking for pairs that occur often together. " +
            "A &ldquo;byte&rdquo; is one of the computer&rsquo;s smallest chunks of text &mdash; roughly one character. " +
            "Whenever the same pair keeps turning up, BPE glues it into a single token, then glues pairs of tokens, and so on. " +
            "Frequent chunks like <strong>&middot;the</strong> or <strong>&middot;model</strong> end up as one token; rare combinations never earn a glue step, so they stay in small pieces.</p>" +
          "<p>That is also why models can be strangely bad at counting the letters in a word like &ldquo;strawberry&rdquo;: " +
            "the model may only see a few chunks, and counting the letter &ldquo;r&rdquo; means counting <em>inside</em> those chunks. " +
            "In this toy version &ldquo;strawberry&rdquo; breaks into 9 little pieces &mdash; try it above, then try &ldquo;unbelievable&rdquo;.</p>" +
        "</div>" +
      "</div>";

    var input = root.querySelector(".tok-input");
    var chipsBox = root.querySelector(".tok-chips");
    var rebuiltText = root.querySelector(".tok-rebuilt-text");
    var statChars = root.querySelector(".tok-stat-chars");
    var statTokens = root.querySelector(".tok-stat-tokens");
    var statCpt = root.querySelector(".tok-stat-cpt");
    var statWords = root.querySelector(".tok-stat-words");
    var vocabCount = root.querySelector(".tok-vocab-count");
    var exampleBtns = root.querySelectorAll(".tok-example");
    var idsBtns = root.querySelectorAll(".tok-ids-btn");

    var showIds = true;

    vocabCount.textContent = String(lib.VOCAB.length);

    function setShowIds(value) {
      showIds = value;
      chipsBox.classList.toggle("tok-show-ids", showIds);
      Array.prototype.forEach.call(idsBtns, function (btn) {
        var pressed = btn.getAttribute("data-show-ids") === String(showIds);
        btn.setAttribute("aria-pressed", pressed ? "true" : "false");
      });
    }

    function render() {
      var text = input.value;
      var tokens = [];
      try {
        tokens = text.length ? lib.tokenize(text) : [];
      } catch (err) {
        tokens = [];
      }

      chipsBox.replaceChildren();

      if (!text.length) {
        var empty = document.createElement("p");
        empty.className = "tok-empty";
        empty.textContent =
          "Nothing here yet — type a sentence above, or tap an example, and watch it fall into pieces.";
        chipsBox.appendChild(empty);
      } else {
        tokens.forEach(function (token, i) {
          var display = safeDisplay(lib.displayToken(token.text));

          var chip = document.createElement("span");
          chip.className = "tok-chip tok-chip--" + (i % 3);
          chip.title = "id " + token.id + "  ·  \"" + display + "\"";

          var piece = document.createElement("span");
          piece.className = "tok-text";
          piece.textContent = display;

          var id = document.createElement("span");
          id.className = "tok-id";
          id.textContent = "#" + token.id;

          chip.appendChild(piece);
          chip.appendChild(id);
          chipsBox.appendChild(chip);
        });
      }

      var chars = Array.from(text).length;
      var words = text.trim() ? text.trim().split(/\s+/).length : 0;

      statChars.textContent = String(chars);
      statTokens.textContent = String(tokens.length);
      statCpt.textContent =
        tokens.length ? (chars / tokens.length).toFixed(2) : "—";
      statWords.textContent = String(words);
      rebuiltText.textContent = text.length ? safeDisplay(text) : "—";
      chipsBox.setAttribute(
        "aria-label",
        tokens.length
          ? text.length + " characters become " + tokens.length + " tokens"
          : "No text yet"
      );
    }

    input.addEventListener("input", render);

    Array.prototype.forEach.call(exampleBtns, function (btn) {
      var pointerActivated = false;
      btn.addEventListener("pointerdown", function () {
        pointerActivated = true;
      });
      btn.addEventListener("pointercancel", function () {
        pointerActivated = false;
      });
      btn.addEventListener("click", function (event) {
        var key = btn.getAttribute("data-example");
        input.value = key === "reset" ? DEFAULT_TEXT : EXAMPLES[Number(key)];
        render();
        /* Pointer/touch activation leaves focus on the button, so tapping
           an example does not summon the on-screen keyboard; keyboard
           activation (no pointer, click detail 0) moves to the textarea. */
        if (!pointerActivated && event.detail === 0) {
          input.focus();
        }
        pointerActivated = false;
      });
    });

    Array.prototype.forEach.call(idsBtns, function (btn) {
      btn.addEventListener("click", function () {
        setShowIds(btn.getAttribute("data-show-ids") === "true");
      });
    });

    input.value = DEFAULT_TEXT;
    setShowIds(true);
    render();
  };
})();
