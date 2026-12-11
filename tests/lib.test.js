"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const lib = require("../js/lib.js");

test("mulberry32 is deterministic and in [0, 1)", () => {
  const a = lib.mulberry32(42);
  const b = lib.mulberry32(42);
  const first = [a(), a(), a()];
  const second = [b(), b(), b()];
  assert.deepEqual(first, second);
  for (const x of first) {
    assert.ok(x >= 0 && x < 1, `out of range: ${x}`);
  }
  assert.notDeepEqual(first, [lib.mulberry32(43)(), lib.mulberry32(43)(), lib.mulberry32(43)()]);
});

test("softmax returns a normalized distribution", () => {
  const p = lib.softmax([1, 2, 3]);
  assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  assert.equal(p.length, 3);
  assert.ok(p[2] > p[1] && p[1] > p[0]);
});

test("temperature below 1 sharpens, above 1 flattens", () => {
  const logits = [2, 1, 0];
  const cold = lib.softmax(logits, 0.5);
  const warm = lib.softmax(logits, 2);
  assert.ok(cold[0] > warm[0], "cold should be more peaked on the leader");
  assert.ok(warm[2] > cold[2], "warm should give the tail more mass");
});

test("softmax rejects a non-positive temperature", () => {
  assert.throws(() => lib.softmax([1, 2], 0), /temperature/);
  assert.throws(() => lib.softmax([1, 2], -1), /temperature/);
});

test("topK keeps exactly k candidates and renormalizes", () => {
  const p = lib.softmax([3, 2, 1, 0]);
  const k = lib.topK(p, 2);
  assert.equal(k.filter((x) => x > 0).length, 2);
  assert.ok(Math.abs(k.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  assert.ok(k[0] > 0 && k[1] > 0 && k[2] === 0);
});

test("topK clamps k to the number of candidates", () => {
  const p = lib.softmax([1, 1, 1]);
  const k = lib.topK(p, 99);
  assert.equal(k.filter((x) => x > 0).length, 3);
});

test("topP keeps the smallest set reaching p", () => {
  // p = [0.6, 0.3, 0.1]
  const k = lib.topP([0.6, 0.3, 0.1], 0.85);
  assert.ok(k[0] > 0 && k[1] > 0 && k[2] === 0);
  assert.ok(Math.abs(k.reduce((a, b) => a + b, 0) - 1) < 1e-12);
});

test("topP with p = 1 keeps everything", () => {
  const k = lib.topP([0.5, 0.3, 0.2], 1);
  assert.ok(k.every((x) => x > 0));
});

test("sampleIndex respects the cumulative distribution", () => {
  const probs = [0.25, 0.25, 0.5];
  assert.equal(lib.sampleIndex(probs, () => 0), 0);
  assert.equal(lib.sampleIndex(probs, () => 0.3), 1);
  assert.equal(lib.sampleIndex(probs, () => 0.6), 2);
  assert.equal(lib.sampleIndex(probs, () => 0.999999), 2);
});

test("argmax returns the first maximum", () => {
  assert.equal(lib.argmax([1, 9, 9, 2]), 1);
  assert.equal(lib.argmax([-3, -2, -10]), 1);
});

test("cosine similarity: identical 1, orthogonal 0, opposite -1", () => {
  assert.ok(Math.abs(lib.cosine([1, 2, 3], [1, 2, 3]) - 1) < 1e-12);
  assert.ok(Math.abs(lib.cosine([1, 0], [0, 5])) < 1e-12);
  assert.ok(Math.abs(lib.cosine([1, 0], [-2, 0]) + 1) < 1e-12);
  assert.equal(lib.cosine([0, 0], [1, 1]), 0);
});

test("dot rejects mismatched lengths", () => {
  assert.throws(() => lib.dot([1, 2], [1]), /length/);
});

test("tokenize round-trips text exactly", () => {
  const samples = [
    "The model learns patterns from text.",
    "strawberry",
    "Hello, world! 123",
    "line one\nline two",
    "",
    "emoji \u{1F642} and unicode \u00e9"
  ];
  for (const s of samples) {
    const tokens = lib.tokenize(s);
    assert.equal(lib.detokenize(tokens), s, `round-trip failed for ${JSON.stringify(s)}`);
    assert.ok(tokens.length > 0 || s.length === 0);
  }
});

test("tokenize is deterministic and ids are stable", () => {
  const a = lib.tokenize("the model");
  const b = lib.tokenize("the model");
  assert.deepEqual(a, b);
  assert.ok(a.every((t) => Number.isInteger(t.id) && t.id >= 0));
});

test("tokenize keeps a sentence-initial common word whole", () => {
  const tokens = lib.tokenize("the model learns");
  assert.equal(tokens[0].text, "the");
  assert.equal(tokens[1].text, " model");
  assert.equal(tokens[2].text, " learn");
});

test("the toy vocabulary has no duplicate pieces", () => {
  assert.equal(new Set(lib.VOCAB).size, lib.VOCAB.length);
});

test("displayToken makes spaces visible", () => {
  assert.equal(lib.displayToken(" the"), "\u00b7the");
  assert.equal(lib.displayToken("a\nb"), "a\u21b5b");
});

test("kvCacheBytes grows linearly with sequence length", () => {
  const base = { layers: 32, heads: 32, headDim: 128, bytesPerParam: 2 };
  const one = lib.kvCacheBytes({ ...base, seqLen: 1000 });
  const two = lib.kvCacheBytes({ ...base, seqLen: 2000 });
  assert.equal(two, one * 2);
  // 2 (K and V) * 32 layers * 32 heads * 128 dim * seq * 2 bytes
  assert.equal(one, 2 * 32 * 32 * 128 * 1000 * 2);
});

test("kvCacheBytes honors grouped KV heads", () => {
  const full = lib.kvCacheBytes({ layers: 32, heads: 32, headDim: 128, seqLen: 1000 });
  const gqa = lib.kvCacheBytes({ layers: 32, heads: 32, kvHeads: 8, headDim: 128, seqLen: 1000 });
  assert.equal(gqa, full / 4);
});

test("kvCacheBytes rejects invalid dimensions", () => {
  assert.throws(() => lib.kvCacheBytes({ layers: 0, heads: 8, headDim: 64, seqLen: 10 }), /invalid/);
  assert.throws(() => lib.kvCacheBytes({ layers: 2, heads: 8, headDim: 64, seqLen: -1 }), /invalid/);
});

test("formatBytes uses binary units", () => {
  assert.equal(lib.formatBytes(512), "512 B");
  assert.equal(lib.formatBytes(1024), "1.0 KB");
  assert.equal(lib.formatBytes(1024 * 1024), "1.0 MB");
  assert.equal(lib.formatBytes(1024 * 1024 * 1024 * 4), "4.0 GB");
});

test("shuffle is a pure permutation and does not mutate its input", () => {
  const input = [1, 2, 3, 4, 5, 6, 7, 8];
  const out = lib.shuffle(input, lib.mulberry32(7));
  assert.deepEqual(input, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...out].sort((a, b) => a - b), input);
  assert.deepEqual(lib.shuffle(input, lib.mulberry32(7)), out, "same seed, same shuffle");
  assert.deepEqual(lib.shuffle([], lib.mulberry32(1)), []);
  assert.deepEqual(lib.shuffle(["only"], lib.mulberry32(1)), ["only"]);
});

test("normalizeQuestions remaps the answer when a leading option is empty", () => {
  const out = lib.normalizeQuestions([
    { q: "  Pick one? ", options: ["", " wrong ", "right", "other"], answer: 2, why: " because " }
  ]);
  assert.deepEqual(out, [
    { q: "Pick one?", options: ["wrong", "right", "other"], answer: 1, why: "because" }
  ]);
});

test("normalizeQuestions never re-keys to a different option text", () => {
  // Empty option after the key: key stays on the same text at index 0.
  const after = lib.normalizeQuestions([
    { q: "Q?", options: ["right", "", "wrong"], answer: 0, why: "" }
  ]);
  assert.equal(after[0].options[after[0].answer], "right");
  assert.deepEqual(after[0].options, ["right", "wrong"]);

  // Empty correct option: the question is dropped, not re-keyed.
  const dropped = lib.normalizeQuestions([
    { q: "Q?", options: ["wrong", "   ", "also wrong"], answer: 1, why: "" },
    { q: "Kept?", options: ["a", "b"], answer: 1, why: "" }
  ]);
  assert.deepEqual(dropped.map((q) => q.q), ["Kept?"]);

  // Out-of-range keys are validated against the original options.
  assert.equal(
    lib.normalizeQuestions([{ q: "Q?", options: ["", "a", "b"], answer: 3, why: "" }]),
    null
  );
  assert.equal(lib.normalizeQuestions("not an array"), null);
  assert.equal(lib.normalizeQuestions([]), null);
});

test("normalizeQuestions preserves a valid chapter slug only", () => {
  const out = lib.normalizeQuestions([
    { q: "Q?", options: ["a", "b"], answer: 0, why: "", chapter: " tokens ", chapterLabel: "Tokens" },
    { q: "Q2?", options: ["a", "b"], answer: 0, why: "", chapter: "not a slug!" }
  ]);
  assert.equal(out[0].chapter, "tokens");
  assert.equal(out[0].chapterLabel, "Tokens");
  assert.equal(out[1].chapter, undefined);
});

test("shuffleQuestionOptions remaps the key to the same option text", () => {
  const question = { q: "Q?", options: ["a", "b", "c", "d"], answer: 2, why: "why", chapter: "tokens" };
  for (const seed of [1, 2, 3, 42, 99]) {
    const out = lib.shuffleQuestionOptions(question, lib.mulberry32(seed));
    assert.equal(out.options[out.answer], "c");
    assert.deepEqual([...out.options].sort(), ["a", "b", "c", "d"]);
    assert.equal(out.chapter, "tokens");
  }
  assert.deepEqual(question.options, ["a", "b", "c", "d"], "input not mutated");
  assert.equal(question.answer, 2);
  assert.throws(
    () => lib.shuffleQuestionOptions({ q: "Q?", options: ["a"], answer: 0 }, lib.mulberry32(1)),
    /invalid/
  );
});

test("prepareQuizAttempt keeps no answer position above 40% (14 questions)", () => {
  // Mirror the authored bank's bias: every key starts at index 1.
  const bank = Array.from({ length: 14 }, (_q, i) => ({
    q: `Question ${i + 1}?`,
    options: [`correct ${i}`, `wrong ${i}a`, `wrong ${i}b`, `wrong ${i}c`],
    answer: 0,
    why: `why ${i}`
  }));
  const biased = bank.map((q) => ({ ...q, options: [q.options[1], q.options[0], q.options[2], q.options[3]], answer: 1 }));

  for (const seed of [1, 2, 3, 4, 5, 42, 1234, 987654]) {
    const attempt = lib.prepareQuizAttempt(biased, lib.mulberry32(seed));
    assert.equal(attempt.length, 14);
    const counts = [0, 0, 0, 0];
    for (const question of attempt) {
      counts[question.answer] += 1;
      const n = Number(question.q.match(/\d+/)[0]) - 1;
      assert.equal(question.options[question.answer], `correct ${n}`, "key text preserved");
      assert.deepEqual(
        [...question.options].sort(),
        [...biased[n].options].sort(),
        "options are a permutation of the originals"
      );
    }
    for (const count of counts) {
      assert.ok(count <= Math.floor(0.4 * 14), `position count ${count} exceeds 40% of 14 (seed ${seed})`);
    }
    assert.ok(Math.max(...counts) <= 4, `balanced placement caps at ceil(14/4)=4 (seed ${seed})`);
  }

  // Attempts are reshuffled: different seeds move at least some keys.
  const first = lib.prepareQuizAttempt(biased, lib.mulberry32(1));
  const second = lib.prepareQuizAttempt(biased, lib.mulberry32(2));
  assert.notDeepEqual(
    first.map((q) => q.answer),
    second.map((q) => q.answer),
    "answer positions differ between attempts"
  );
  assert.deepEqual(lib.prepareQuizAttempt(null, lib.mulberry32(1)), []);
  assert.deepEqual(lib.prepareQuizAttempt([], lib.mulberry32(1)), []);
});

test("the question bank in guide.html prepares to a balanced attempt", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "..", "guide.html"), "utf8");
  const match = html.match(/<script type="application\/json" class="quiz-data">([\s\S]*?)<\/script>/);
  assert.ok(match, "quiz-data block found");
  const bank = lib.normalizeQuestions(JSON.parse(match[1]));
  assert.equal(bank.length, 14);

  for (const seed of [1, 7, 42, 20261209]) {
    const attempt = lib.prepareQuizAttempt(bank, lib.mulberry32(seed));
    assert.equal(attempt.length, 14);
    const counts = [0, 0, 0, 0];
    const byText = new Map(bank.map((q) => [q.q, q]));
    for (const question of attempt) {
      counts[question.answer] += 1;
      const original = byText.get(question.q);
      assert.ok(original, `attempt question comes from the bank: ${question.q}`);
      assert.equal(
        question.options[question.answer],
        original.options[original.answer],
        "correct option text preserved after shuffling"
      );
    }
    assert.ok(
      Math.max(...counts) <= Math.floor(0.4 * 14),
      `no position exceeds 40% of 14 (seed ${seed}, counts ${counts})`
    );
  }
});

test("formatCount abbreviates large counts", () => {
  assert.equal(lib.formatCount(999), "999");
  assert.equal(lib.formatCount(1500), "1.5k");
  assert.equal(lib.formatCount(2_500_000), "2.5M");
  assert.equal(lib.formatCount(3_000_000_000), "3.0B");
});
