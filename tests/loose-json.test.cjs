const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parse, findNonFinite, LooseJsonError } = require('../src/js/lib/loose-json.js');

test('parses strict JSON identically to JSON.parse', () => {
  const samples = ['{"a":[1,2.5e3,-0.1,true,false,null],"b":{"c":"\\u3042\\n\\"x\\""}}', '"text"', '42', '[]', '{}'];
  for (const sample of samples) assert.deepEqual(parse(sample), JSON.parse(sample));
});

test('accepts JavaScript object notation without evaluating code', () => {
  const value = parse(`{
    // コメント
    name: 'Alice', /* 複数行
    コメント */ age: 0x1f,
    tags: ['a', "b",],
    $id: +.5,
    nothing: undefined,
    'quote\\'s': 'it\\'s',
  }`);
  assert.deepEqual(value, { name: 'Alice', age: 31, tags: ['a', 'b'], $id: 0.5, nothing: null, "quote's": "it's" });
  assert.deepEqual(parse('{日本語: 1}'), { 日本語: 1 });
});

test('__proto__ keys are kept as data and do not change the prototype', () => {
  const value = parse('{"__proto__": {"polluted": true}}');
  assert.equal(Object.getPrototypeOf(value), Object.prototype);
  assert.deepEqual(Object.keys(value), ['__proto__']);
  assert.equal({}.polluted, undefined);
});

test('reports errors with line and column', () => {
  assert.throws(() => parse('{\n  a: 1\n  b: 2\n}'), error => {
    assert.ok(error instanceof LooseJsonError);
    assert.equal(error.line, 3);
    assert.equal(error.column, 3);
    return true;
  });
  assert.throws(() => parse('{a: hello}'), /不明な値「hello」/);
  assert.throws(() => parse('[1, 2'), /配列が閉じられていません/);
  assert.throws(() => parse("'abc"), /文字列が閉じられていません/);
  assert.throws(() => parse('/* x'), /コメントが閉じられていません/);
  assert.throws(() => parse('1 2'), /余分な/);
  assert.throws(() => parse('['.repeat(1001) + ']'.repeat(1001)), /入れ子/);
});

test('findNonFinite locates values that JSON cannot represent', () => {
  assert.equal(findNonFinite(parse('{a: [1, Infinity]}')), '/a/1');
  assert.equal(findNonFinite(parse('{"x/y": NaN}')), '/x~1y');
  assert.equal(findNonFinite(parse('-Infinity')), '/');
  assert.equal(findNonFinite(parse('{a: 1}')), null);
});
