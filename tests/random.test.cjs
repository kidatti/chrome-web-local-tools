const { test } = require('node:test');
const assert = require('node:assert/strict');
const random = require('../src/js/lib/random.js');

// 決まった値を順に返す乱数源。
const sequence = values => {
  let index = 0;
  return buffer => {
    for (let i = 0; i < buffer.length; i++) buffer[i] = values[index++ % values.length];
    return buffer;
  };
};

test('randomBelow rejects values in the biased tail instead of using a plain modulo', () => {
  // n=3 のとき 2^32 - (2^32 % 3) = 4294967295 以上は捨てる。1回の呼び出しで2要素を埋めるため、使うのは偶数番目の値。
  assert.equal(random.randomBelow(3, sequence([0xffffffff, 0, 4, 0])), 1);
  assert.equal(random.randomBelow(1), 0);
  assert.throws(() => random.randomBelow(0));
  assert.throws(() => random.randomBelow(2 ** 53 + 2));
});

test('randomBelow is uniform over a small range', () => {
  const counts = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 60000; i++) counts[random.randomBelow(6)]++;
  for (const count of counts) assert.ok(Math.abs(count - 10000) < 600, `count ${count}`);
});

test('randomInt covers inclusive bounds, large ranges and validates input', () => {
  const seen = new Set();
  for (let i = 0; i < 500; i++) seen.add(random.randomInt(-1, 1));
  assert.deepEqual([...seen].sort(), [-1, 0, 1]);
  const big = random.randomInt(0, 2 ** 40);
  assert.ok(Number.isInteger(big) && big >= 0 && big <= 2 ** 40);
  assert.equal(random.randomInt(5, 5), 5);
  assert.throws(() => random.randomInt(2, 1), /最小値は最大値以下/);
  assert.throws(() => random.randomInt(1.5, 3));
  assert.throws(() => random.randomInt(-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER), /差が大きすぎます/);
});

test('randomString honors length, character sets and the requireEach option', () => {
  const sets = ['ABC', '012', '!'];
  for (let i = 0; i < 200; i++) {
    const value = random.randomString(3, sets, { requireEach: true });
    assert.equal(value.length, 3);
    assert.match(value, /[ABC]/);
    assert.match(value, /[012]/);
    assert.match(value, /!/);
  }
  assert.match(random.randomString(64, ['ab']), /^[ab]{64}$/);
  assert.throws(() => random.randomString(2, sets, { requireEach: true }), /長さを3以上/);
  assert.throws(() => random.randomString(0, sets));
  assert.throws(() => random.randomString(1025, sets));
  assert.throws(() => random.randomString(8, ['', '']), /少なくとも1種類/);
});
