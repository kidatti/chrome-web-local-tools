const { test } = require('node:test');
const assert = require('node:assert/strict');
const regex = require('../src/js/lib/regex.js');
const run = options => regex.run({ pattern: '', flags: 'g', text: '', replacement: '', ...options });

test('matches report offsets, captures and named groups, and replacements use native JS semantics', () => {
  const result = run({ pattern: '(?<name>[a-z]+)=(\\d+)', text: 'foo=12 bar=34', replacement: '$<name>: $2' });
  assert.deepEqual(result.matches.map(match => match.index), [0, 7]);
  assert.deepEqual(result.matches[0].captures, ['foo', '12']);
  assert.deepEqual(result.matches[0].groups, { name: 'foo' });
  assert.equal(result.replaced, 'foo: 12 bar: 34');
  assert.equal(run({ pattern: 'a', flags: '', text: 'aaa', replacement: 'x' }).replaced, 'xaa');
});

test('flags and optional capture groups have expected behavior', () => {
  assert.equal(run({ pattern: '^a.b$', flags: 'gims', text: 'A\nB' }).matches.length, 1);
  assert.deepEqual(run({ pattern: '(a)?b', text: 'b' }).matches[0].captures, [null]);
  assert.deepEqual(run({ pattern: 'a', flags: 'dg', text: 'a' }).matches[0].indices, [[0, 1]]);
  assert.equal(run({ pattern: 'a', flags: 'gy', text: 'aa ba' }).matches.length, 2);
});

test('zero-width global matches terminate and advance by code point with Unicode flag', () => {
  assert.deepEqual(run({ pattern: '(?=)', flags: 'gu', text: '😀a' }).matches.map(match => match.index), [0, 2, 3]);
  assert.deepEqual(run({ pattern: '$', text: 'abc' }).matches.map(match => match.index), [3]);
  assert.equal(run({ pattern: 'z', text: 'abc', replacement: 'x' }).replaced, 'abc');
});

test('invalid patterns, flags and excessive matches produce errors', () => {
  assert.throws(() => run({ pattern: '[' }));
  assert.throws(() => run({ flags: 'gg' }));
  assert.throws(() => run({ flags: 'z' }));
  assert.throws(() => run({ text: 'a'.repeat(100001) }));
  assert.throws(() => run({ pattern: 'a', text: 'a'.repeat(1001) }));
});
