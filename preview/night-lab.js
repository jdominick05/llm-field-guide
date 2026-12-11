/*
 * Night Lab prototype - scene 02, Tokens.
 *
 * Classic script, no modules, no dependencies. The tokenizer itself lives in
 * js/lib.js so the unit tests keep covering it; this file is only the scene.
 */
(function () {
  "use strict";

  var lib = window.LLMGuide && window.LLMGuide.lib;
  var scene = document.querySelector("[data-scene]");
  if (!scene) return;

  /* ------------------------------------------------------------------ *
   * Theme
   *
   * The page follows the system by default. The inline script in <head>
   * applies a saved choice before first paint; this keeps the toggle labels
   * and the saved preference in sync.
   * ------------------------------------------------------------------ */

  var themeButtons = document.querySelectorAll("[data-theme-toggle]");
  var darkQuery = window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

  function resolvedTheme() {
    var set = document.documentElement.getAttribute("data-theme");
    if (set === "light" || set === "dark") return set;
    return darkQuery && darkQuery.matches ? "dark" : "light";
  }

  function syncThemeButtons() {
    var next = resolvedTheme() === "dark" ? "light" : "dark";
    Array.prototype.forEach.call(themeButtons, function (button) {
      button.textContent = next === "dark" ? "Dark" : "Light";
      button.setAttribute("aria-label", "Switch to " + next + " theme");
      button.setAttribute("title", "Switch to " + next + " theme");
    });
  }

  function toggleTheme() {
    var next = resolvedTheme() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("llm-guide-theme", next);
    } catch (err) {}
    syncThemeButtons();
  }

  Array.prototype.forEach.call(themeButtons, function (button) {
    button.addEventListener("click", toggleTheme);
  });

  if (darkQuery) {
    if (typeof darkQuery.addEventListener === "function") {
      darkQuery.addEventListener("change", syncThemeButtons);
    } else if (typeof darkQuery.addListener === "function") {
      darkQuery.addListener(syncThemeButtons);
    }
  }

  syncThemeButtons();

  /* The mobile index reuses the desktop nav, so the two can never drift. */
  var sceneList = document.querySelector("[data-scene-list]");
  var indexList = document.querySelector("[data-index-list]");
  if (sceneList && indexList) indexList.innerHTML = sceneList.innerHTML;

  var input = scene.querySelector("#text-input");
  var tokensBox = scene.querySelector("[data-tokens]");
  var inspector = scene.querySelector("[data-inspector]");
  var status = scene.querySelector("[data-status]");
  var tokenReadout = scene.querySelector("[data-token-readout]");
  var vocabCount = document.querySelector("[data-vocab-count]");
  var statChars = scene.querySelector('[data-stat="chars"]');
  var statTokens = scene.querySelector('[data-stat="tokens"]');
  var statCpt = scene.querySelector('[data-stat="cpt"]');
  var statWords = scene.querySelector('[data-stat="words"]');

  var current = [];
  var activeIndex = -1;
  var freshTimer = null;
  var announceTimer = null;

  if (vocabCount && lib) vocabCount.textContent = String(lib.VOCAB.length);

  if (!lib) {
    tokensBox.textContent = "The shared library did not load, so the tokenizer is unavailable.";
    return;
  }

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
    activeIndex = -1;
    inspector.replaceChildren();
    var prompt = document.createElement("span");
    prompt.className = "inspector-prompt";
    prompt.textContent = "Hover or focus a piece to inspect its ID.";
    inspector.appendChild(prompt);
  }

  function announce(text) {
    if (!status) return;
    window.clearTimeout(announceTimer);
    announceTimer = window.setTimeout(function () {
      status.textContent = text;
    }, 420);
  }

  function makeChip(token, index) {
    var chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.setAttribute("data-index", String(index));
    chip.tabIndex = index === 0 ? 0 : -1;
    chip.style.setProperty("--i", String(index));

    var shown = pieceDisplay(token.text);
    chip.setAttribute(
      "aria-label",
      "Piece " + (index + 1) + ": " + shown + "#" + token.id +
        ". Token " + spoken(token.text) + ", id " + token.id + "."
    );

    var text = document.createElement("span");
    text.className = "chip-text";
    text.textContent = pieceDisplay(token.text);

    var id = document.createElement("span");
    id.className = "chip-id";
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
    removeFresh();
    resetInspector();
    tokensBox.replaceChildren();

    if (!text.length) {
      var empty = document.createElement("p");
      empty.className = "tokens-empty";
      empty.textContent = "Start typing, or pick an example below. Every piece is a vocabulary entry.";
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
      tokenReadout.textContent = tokens.length + (tokens.length === 1 ? " piece" : " pieces");
    }

    tokensBox.setAttribute(
      "aria-label",
      tokens.length
        ? "Your text as " + tokens.length + (tokens.length === 1 ? " token" : " tokens") + ". Use arrow keys to inspect."
        : "No text to tokenize yet."
    );

    announce(
      text.length
        ? chars + (chars === 1 ? " character" : " characters") + ", " +
          tokens.length + (tokens.length === 1 ? " token" : " tokens") + "."
        : "No text yet."
    );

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

    activeIndex = index;
    var chips = tokensBox.querySelectorAll(".chip");
    Array.prototype.forEach.call(chips, function (chip, i) {
      chip.classList.toggle("is-active", i === index);
    });

    inspector.replaceChildren();

    var id = document.createElement("span");
    id.className = "inspector-id";
    id.textContent = "#" + token.id;

    var piece = document.createElement("span");
    piece.className = "inspector-piece";
    piece.textContent = '"' + pieceDisplay(token.text) + '"';

    var sep = document.createElement("span");
    sep.className = "inspector-sep";
    sep.setAttribute("aria-hidden", "true");
    sep.textContent = "/";

    var note = document.createElement("span");
    note.className = "inspector-note";

    if (token.id >= 1000) {
      var cp = token.text.codePointAt(0);
      var hex = cp.toString(16).toUpperCase();
      while (hex.length < 4) hex = "0" + hex;
      note.textContent = "fallback character / U+" + hex + " / not in the toy vocabulary";
    } else {
      note.textContent = "from the toy vocabulary / " +
        countCodePoints(token.text) +
        (countCodePoints(token.text) === 1 ? " character" : " characters");
    }

    inspector.appendChild(id);
    inspector.appendChild(piece);
    inspector.appendChild(sep);
    inspector.appendChild(note);
  }

  function chipFromEvent(event) {
    var target = event.target;
    if (!target || !target.closest) return null;
    return target.closest(".chip");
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

  tokensBox.addEventListener("keydown", function (event) {
    var chip = chipFromEvent(event);
    if (!chip) return;

    var chips = Array.prototype.slice.call(tokensBox.querySelectorAll(".chip"));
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
   * Input and examples
   * ------------------------------------------------------------------ */

  function resizeInput() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 210) + "px";
  }

  input.addEventListener("input", function () {
    render();
    resizeInput();
  });

  window.addEventListener("resize", resizeInput);

  Array.prototype.forEach.call(
    scene.querySelectorAll("[data-example]"),
    function (button) {
      button.addEventListener("click", function (event) {
        input.value = button.getAttribute("data-example") || "";
        render({ animate: true });
        resizeInput();
        if (event.detail === 0) input.focus();
      });
    }
  );

  /* ------------------------------------------------------------------ *
   * Dialogs
   * ------------------------------------------------------------------ */

  var deepDialog = document.getElementById("deep-dialog");
  var indexDialog = document.getElementById("index-dialog");

  function syncLock() {
    document.body.classList.toggle(
      "is-locked",
      Boolean(document.querySelector("dialog[open]"))
    );
  }

  function openDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    syncLock();
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
      syncLock();
    }
  }

  [deepDialog, indexDialog].forEach(function (dialog) {
    if (!dialog) return;
    dialog.addEventListener("close", syncLock);
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) closeDialog(dialog);
    });
  });

  var openIndex = document.querySelector("[data-open-index]");
  var openDeep = scene.querySelector("[data-open-deep]");

  if (openIndex) {
    openIndex.addEventListener("click", function () {
      openDialog(indexDialog);
    });
  }

  if (openDeep) {
    openDeep.addEventListener("click", function () {
      openDialog(deepDialog);
    });
  }

  Array.prototype.forEach.call(
    document.querySelectorAll("[data-close]"),
    function (button) {
      button.addEventListener("click", function () {
        closeDialog(button.closest("dialog"));
      });
    }
  );

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  window.requestAnimationFrame(function () {
    resizeInput();
    render({ animate: true });
  });
})();
