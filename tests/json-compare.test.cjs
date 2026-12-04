const { test } = require('node:test');
const assert = require('node:assert/strict');
const json = require('../src/js/lib/json-compare.js');

test('object key order is ignored recursively, array order remains significant', () => {
  assert.deepEqual(json.compare({ a: { x: 1, y: 2 }, b: 3 }, { b: 3, a: { y: 2, x: 1 } }), []);
  assert.deepEqual(json.compare([1, 2], [2, 1]), [
    { type: 'changed', path: '/0', before: 1, after: 2 },
    { type: 'changed', path: '/1', before: 2, after: 1 }
  ]);
});

test('nested changes, additions, removals and missing versus null are reported', () => {
  assert.deepEqual(json.compare({ a: null, b: [1, 2], c: true }, { b: [1, 3, 4], d: null }), [
    { path: '/a', type: 'removed', before: null },
    { type: 'changed', path: '/b/1', before: 2, after: 3 },
    { path: '/b/2', type: 'added', after: 4 },
    { path: '/c', type: 'removed', before: true },
    { path: '/d', type: 'added', after: null }
  ]);
  assert.deepEqual(json.compare(null, {}), [{ type: 'changed', path: '', before: null, after: {} }]);
  assert.deepEqual(json.compare({}, []), [{ type: 'changed', path: '', before: {}, after: [] }]);
});

test('JSON Pointer escaping, empty keys and own properties are preserved', () => {
  const value = JSON.parse('{"a/b":{"~key":[false,null]},"":42,"__proto__":{"safe":true}}');
  assert.equal(json.extract(value, '/a~1b/~0key/0'), false);
  assert.equal(json.extract(value, '/a~1b/~0key/1'), null);
  assert.equal(json.extract(value, '/'), 42);
  assert.equal(json.extract(value, '/__proto__/safe'), true);
  assert.equal(json.extract(value, ''), value);
  assert.equal(json.compare({ 'a/b': 1 }, { 'a/b': 2 })[0].path, '/a~1b');
  for (const pointer of ['a', '/a~2b', '/a~', '/constructor', '/a~1b/~0key/01', '/missing']) {
    assert.throws(() => json.extract(value, pointer));
  }
});

test('deep nesting is compared without overflowing the call stack', () => {
  let left = 1;
  let right = 2;
  for (let i = 0; i < 3000; i++) { left = { child: left }; right = { child: right }; }
  const differences = json.compare(left, right);
  assert.equal(differences.length, 1);
  assert.equal(differences[0].before, 1);
  assert.equal(differences[0].after, 2);
});
