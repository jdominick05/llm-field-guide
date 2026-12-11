/*
 * The LLM Field Guide - shared, dependency-free helpers.
 *
 * This file is deliberately a UMD-style module: the browser gets it as a
 * classic script (window.LLMGuide.lib) and Node gets it via require() for the
 * unit tests. No build step, no network, no imports.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.LLMGuide = root.LLMGuide || {};
    root.LLMGuide.lib = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ------------------------------------------------------------------ *
   * Deterministic randomness (demos and tests must be repeatable)
   * ------------------------------------------------------------------ */

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ------------------------------------------------------------------ *
   * Softmax, filtering and sampling
   * ------------------------------------------------------------------ */

  function softmax(logits, temperature) {
    var t = temperature === undefined ? 1 : temperature;
    if (!(t > 0)) throw new Error("temperature must be > 0");
    var max = -Infinity;
    for (var i = 0; i < logits.length; i++) {
      if (logits[i] > max) max = logits[i];
    }
    var exps = logits.map(function (z) {
      return Math.exp((z - max) / t);
    });
    var sum = exps.reduce(function (a, b) {
      return a + b;
    }, 0);
    return exps.map(function (e) {
      return e / sum;
    });
  }

  function topK(probs, k) {
    var n = probs.length;
    var kk = Math.max(1, Math.min(n, Math.floor(k)));
    var order = probs
      .map(function (p, i) {
        return { p: p, i: i };
      })
      .sort(function (a, b) {
        return b.p - a.p || a.i - b.i;
      })
      .slice(0, kk);
    var keep = new Array(n).fill(0);
    var sum = 0;
    order.forEach(function (o) {
      keep[o.i] = o.p;
      sum += o.p;
    });
    if (sum <= 0) throw new Error("probabilities must sum to > 0");
    return keep.map(function (p) {
      return p / sum;
    });
  }

  function topP(probs, p) {
    var n = probs.length;
    var pp = Math.max(0, Math.min(1, p));
    var order = probs
      .map(function (q, i) {
        return { p: q, i: i };
      })
      .sort(function (a, b) {
        return b.p - a.p || a.i - b.i;
      });
    var keep = new Array(n).fill(0);
    var cum = 0;
    for (var j = 0; j < order.length; j++) {
      keep[order[j].i] = order[j].p;
      cum += order[j].p;
      if (cum >= pp) break;
    }
    var sum = keep.reduce(function (a, b) {
      return a + b;
    }, 0);
    if (sum <= 0) throw new Error("probabilities must sum to > 0");
    return keep.map(function (q) {
      return q / sum;
    });
  }

  function sampleIndex(probs, rng) {
    var r = (rng || Math.random)();
    var acc = 0;
    for (var i = 0; i < probs.length; i++) {
      acc += probs[i];
      if (r < acc) return i;
    }
    return probs.length - 1;
  }

  function argmax(arr) {
    var best = 0;
    for (var i = 1; i < arr.length; i++) {
      if (arr[i] > arr[best]) best = i;
    }
    return best;
  }

  /* ------------------------------------------------------------------ *
   * Vectors
   * ------------------------------------------------------------------ */

  function dot(a, b) {
    if (a.length !== b.length) throw new Error("dot: length mismatch");
    var s = 0;
    for (var i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }

  function norm(a) {
    return Math.sqrt(dot(a, a));
  }

  function cosine(a, b) {
    var d = norm(a) * norm(b);
    if (d === 0) return 0;
    return dot(a, b) / d;
  }

  /* ------------------------------------------------------------------ *
   * A small, deterministic, BPE-flavoured tokenizer.
   *
   * It is not any real model's tokenizer; it demonstrates the idea:
   * a fixed vocabulary of pieces, longest-match first, falling back to
   * single characters. Concatenating the tokens always gives the input
   * text back.
   * ------------------------------------------------------------------ */

  var VOCAB = [
    " the", " and", " of", " to", " in", " is", " that", " it", " for",
    " you", " was", " with", " as", " on", " are", " this", " be", " by",
    " not", " or", " from", " at", " an", " they", " which", " can", " we",
    " language", " model", " token", " text", " word", " learn", " pattern",
    " predict", " next", " prob", " ability", " attention", " layer", " train",
    " data", " human", " machine", " system", " context", " memory", " compute",
    " a", " s", " t", "ing", "ed", "er", "ly", "ion", "tion", "re", "in",
    "e", "r", "n", "o", "i", "l", "c", "d", "m", "p", "u", "g", "h", "y",
    "f", "b", "w", "k", "v", "x", "z", "j", "q",
    "0", "1", "2", "3", "4", "5", "6", "7", "8", "9",
    ".", ",", "!", "?", ":", ";", "'", "\"", "(", ")", "-", "\n",
    /* Bare forms of the common words above. Real vocabularies usually carry
       both " the" and "the"; the toy should too, so a sentence can start with
       a common word instead of shattering into single letters. */
    "the", "and", "of", "to", "is", "that", "it", "for", "you",
    "was", "with", "as", "on", "are", "this", "be", "by", "not", "or",
    "from", "at", "an", "they", "which", "can", "we", "language", "model",
    "token", "text", "word", "learn", "pattern", "predict", "next", "prob",
    "ability", "attention", "layer", "train", "data", "human", "machine",
    "system", "context", "memory", "compute", "a", "s", "t"
  ];

  var VOCAB_INDEX = (function () {
    var map = Object.create(null);
    for (var i = 0; i < VOCAB.length; i++) {
      if (!(VOCAB[i] in map)) map[VOCAB[i]] = i;
    }
    return map;
  })();

  var MAX_PIECE = VOCAB.reduce(function (m, p) {
    return Math.max(m, p.length);
  }, 1);

  function tokenize(text) {
    var out = [];
    var i = 0;
    while (i < text.length) {
      var matched = null;
      var limit = Math.min(MAX_PIECE, text.length - i);
      for (var len = limit; len >= 1; len--) {
        var piece = text.slice(i, i + len);
        if (piece in VOCAB_INDEX) {
          matched = piece;
          break;
        }
      }
      if (matched === null) {
        // Advance by code point, not UTF-16 unit, so an emoji stays whole
        // instead of becoming two lone surrogates.
        var cp = text.codePointAt(i);
        matched = String.fromCodePoint(cp);
        out.push({ text: matched, id: 1000 + cp });
      } else {
        out.push({ text: matched, id: VOCAB_INDEX[matched] });
      }
      i += matched.length;
    }
    return out;
  }

  function detokenize(tokens) {
    return tokens
      .map(function (t) {
        return t.text;
      })
      .join("");
  }

  /* Human-readable token: spaces become a middle dot. */
  function displayToken(text) {
    return text.replace(/ /g, "\u00b7").replace(/\n/g, "\u21b5");
  }

  /* ------------------------------------------------------------------ *
   * KV cache arithmetic
   * ------------------------------------------------------------------ */

  function kvCacheBytes(opts) {
    var layers = opts.layers;
    var heads = opts.heads;
    var headDim = opts.headDim;
    var seqLen = opts.seqLen;
    var bytes = opts.bytesPerParam === undefined ? 2 : opts.bytesPerParam;
    var kvHeads = opts.kvHeads === undefined ? heads : opts.kvHeads;
    if (layers <= 0 || kvHeads <= 0 || headDim <= 0 || seqLen < 0) {
      throw new Error("kvCacheBytes: invalid dimensions");
    }
    return 2 * layers * kvHeads * headDim * seqLen * bytes;
  }

  function formatBytes(n) {
    var units = ["B", "KB", "MB", "GB", "TB"];
    var u = 0;
    var v = n;
    while (v >= 1024 && u < units.length - 1) {
      v /= 1024;
      u += 1;
    }
    return (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + " " + units[u];
  }

  function formatCount(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(1) + "B";
    if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "k";
    return String(n);
  }

  /* ------------------------------------------------------------------ *
   * Quiz helpers: shuffle, normalise and prepare an attempt.
   *
   * Questions have the shape
   *   { q, options: [...], answer: <index into options>, why, chapter? }
   * `chapter` is an optional anchor id (without "#") used for re-read
   * links; it is preserved when it looks like a plain slug.
   * ------------------------------------------------------------------ */

  function shuffle(items, rng) {
    var rand = typeof rng === "function" ? rng : Math.random;
    var copy = items.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function isChapterSlug(value) {
    return typeof value === "string" && /^[A-Za-z][A-Za-z0-9_-]*$/.test(value.trim());
  }

  /*
   * Keep only well-formed questions. Returns null if nothing usable
   * remains. Empty options are dropped while tracking the original
   * indices, so the answer key is remapped to the same option text -
   * never silently re-keyed to a different option. A question whose
   * correct option is itself empty (or out of range) is dropped.
   */
  function normalizeQuestions(raw) {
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
      if (isChapterSlug(item.chapter)) question.chapter = item.chapter.trim();
      if (typeof item.chapterLabel === "string" && item.chapterLabel.trim()) {
        question.chapterLabel = item.chapterLabel.trim();
      }
      out.push(question);
    }
    return out.length ? out : null;
  }

  function copyQuestion(question) {
    var copy = {};
    for (var key in question) {
      if (Object.prototype.hasOwnProperty.call(question, key)) copy[key] = question[key];
    }
    copy.options = question.options.slice();
    return copy;
  }

  /*
   * Shuffle one question's options, remapping `answer` so it still
   * points at the same option text. The input is not mutated.
   */
  function shuffleQuestionOptions(question, rng) {
    if (
      !question ||
      !Array.isArray(question.options) ||
      question.options.length < 2 ||
      typeof question.answer !== "number" ||
      !isFinite(question.answer) ||
      Math.floor(question.answer) !== question.answer ||
      question.answer < 0 ||
      question.answer >= question.options.length
    ) {
      throw new Error("shuffleQuestionOptions: invalid question");
    }
    var order = shuffle(
      question.options.map(function (_opt, idx) {
        return idx;
      }),
      rng
    );
    var copy = copyQuestion(question);
    copy.options = order.map(function (idx) {
      return question.options[idx];
    });
    copy.answer = order.indexOf(question.answer);
    return copy;
  }

  /*
   * Prepare one quiz attempt from (raw or normalised) questions:
   * question order is shuffled, distractors are shuffled, and the
   * correct answer is placed at a balanced target position. Targets
   * cycle through all positions in a shuffled order, so for a bank
   * where every question has the same number of options no position
   * holds the key for more than ceil(n / positions) questions - for
   * the 14 four-option questions in index.html that is 4 of 14
   * (about 29%), safely under 40%, on every attempt.
   */
  function prepareQuizAttempt(questions, rng) {
    var rand = typeof rng === "function" ? rng : Math.random;
    var normalized = normalizeQuestions(questions);
    if (!normalized) return [];

    var positions = normalized.reduce(function (max, question) {
      return Math.max(max, question.options.length);
    }, 2);
    var slots = normalized.map(function (_question, idx) {
      return idx % positions;
    });
    slots = shuffle(slots, rand);

    return shuffle(normalized, rand).map(function (question, idx) {
      var correct = question.options[question.answer];
      var distractors = shuffle(
        question.options.filter(function (_opt, optIdx) {
          return optIdx !== question.answer;
        }),
        rand
      );
      var target = slots[idx] % question.options.length;
      var options = distractors.slice();
      options.splice(target, 0, correct);
      var copy = copyQuestion(question);
      copy.options = options;
      copy.answer = target;
      return copy;
    });
  }

  return {
    mulberry32: mulberry32,
    shuffle: shuffle,
    normalizeQuestions: normalizeQuestions,
    shuffleQuestionOptions: shuffleQuestionOptions,
    prepareQuizAttempt: prepareQuizAttempt,
    softmax: softmax,
    topK: topK,
    topP: topP,
    sampleIndex: sampleIndex,
    argmax: argmax,
    dot: dot,
    norm: norm,
    cosine: cosine,
    tokenize: tokenize,
    detokenize: detokenize,
    displayToken: displayToken,
    VOCAB: VOCAB,
    kvCacheBytes: kvCacheBytes,
    formatBytes: formatBytes,
    formatCount: formatCount
  };
});
