const { test } = require('node:test');
const assert = require('node:assert/strict');
const base = require('../src/js/lib/base-convert.js');

test('parses numbers with prefixes, separators and explicit bases', () => {
  assert.deepEqual(base.parse('0xff'), { value: 255n, base: 16 });
  assert.deepEqual(base.parse('0b1111_1111'), { value: 255n, base: 2 });
  assert.deepEqual(base.parse('0o777'), { value: 511n, base: 8 });
  assert.deepEqual(base.parse('-42'), { value: -42n, base: 10 });
  assert.deepEqual(base.parse('ff', 16), { value: 255n, base: 16 });
  assert.deepEqual(base.parse('0xff', 16), { value: 255n, base: 16 });
  assert.deepEqual(base.parse('ZZ', 36), { value: 1295n, base: 36 });
  assert.equal(base.parse('18446744073709551616').value, 2n ** 64n);
  assert.throws(() => base.parse('12', 2), /2進数の数字ではありません/);
  assert.throws(() => base.parse(''), /数値を入力/);
  assert.throws(() => base.parse('1', 37), /基数/);
});

test('formats with grouping, case and two\'s complement', () => {
  assert.equal(base.format(255n, 2, { groupSize: 4 }), '1111 1111');
  assert.equal(base.format(4096n, 16, { uppercase: true, groupSize: 2 }), '10 00');
  assert.equal(base.format(1234567n, 10, { groupSize: 3 }), '1 234 567');
  assert.equal(base.format(-255n, 16), '-ff');
  assert.equal(base.twosComplement(-1n, 8), 255n);
  assert.equal(base.twosComplement(-129n, 8), null);
  assert.equal(base.twosComplement(-42n, 64), 2n ** 64n - 42n);
});
