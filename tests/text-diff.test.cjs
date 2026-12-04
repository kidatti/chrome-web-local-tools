const { test } = require('node:test');
const assert = require('node:assert/strict');
const diff = require('../src/js/lib/text-diff.js');

function lcsLength(a, b) {
  let previous = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const current = [0];
    for (let j = 1; j <= b.length; j++) {
      current[j] = a[i - 1] === b[j - 1] ? previous[j - 1] + 1 : Math.max(previous[j], current[j - 1]);
    }
    previous = current;
  }
  return previous[b.length];
}

test('diffSequences produces a valid, minimal edit script for random inputs', () => {
  let seed = 1;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let iteration = 0; iteration < 3000; iteration++) {
    const make = () => Array.from({ length: Math.floor(next() * 15) }, () => Math.floor(next() * 4));
    const a = make();
    const b = make();
    let i = 0;
    let j = 0;
    let equal = 0;
    for (const [type, ai, bj] of diff.diffSequences(a, b)) {
      if (type === 0) {
        assert.equal(ai, i);
        assert.equal(bj, j);
        assert.equal(a[ai], b[bj]);
        i++; j++; equal++;
      } else if (type === -1) {
        assert.equal(ai, i++);
      } else {
        assert.equal(bj, j++);
      }
    }
    assert.equal(i, a.length);
    assert.equal(j, b.length);
    assert.equal(equal, lcsLength(a, b), JSON.stringify({ a, b }));
  }
});

test('diffLines reports line numbers, stats and text output', () => {
  const result = diff.diffLines('a\nb\nc', 'a\nx\nc\nd');
  assert.deepEqual(result.stats, { equal: 2, removed: 1, added: 2 });
  assert.deepEqual(result.lines[0], { type: 'equal', left: 1, right: 1, text: 'a' });
  assert.equal(diff.toText(result.lines), '  a\n- b\n+ x\n  c\n+ d');
  assert.deepEqual(diff.diffLines('', 'a').lines, [{ type: 'added', left: null, right: 1, text: 'a' }]);
  assert.deepEqual(diff.diffLines('', '').lines, []);
});

test('large inputs with few changes finish quickly and limits are enforced', () => {
  const left = Array.from({ length: 100000 }, (_, i) => `line ${i}`).join('\n');
  const right = left.replace('line 50000', 'changed');
  const start = Date.now();
  const result = diff.diffLines(left, right);
  assert.ok(Date.now() - start < 2000);
  assert.deepEqual(result.stats, { equal: 99999, removed: 1, added: 1 });
  assert.throws(() => diff.diffLines(left + '\nextra', ''), /100,000行/);
});
