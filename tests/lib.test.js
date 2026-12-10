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

test("formatCount abbreviates large counts", () => {
  assert.equal(lib.formatCount(999), "999");
  assert.equal(lib.formatCount(1500), "1.5k");
  assert.equal(lib.formatCount(2_500_000), "2.5M");
  assert.equal(lib.formatCount(3_000_000_000), "3.0B");
});
