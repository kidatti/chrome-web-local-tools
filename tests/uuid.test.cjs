const { test } = require('node:test');
const assert = require('node:assert/strict');
const uuid = require('../src/js/lib/uuid.js');

function timestamp(value) {
  const [low, mid, high] = value.split('-');
  return BigInt(`0x${high.slice(1)}${mid}${low}`);
}

test('v4 generates correctly formed version and variant bits and distinct values', () => {
  const values = uuid.generateBatch('v4', 'standard', 100);
  assert.equal(new Set(values).size, 100);
  values.forEach(value => assert.match(value, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/));
});

test('v1 encodes Gregorian epoch and 100ns timestamps, with stable randomized node and sequence', () => {
  const generate = uuid.createV1Generator();
  const millis = 1725557742000;
  const first = generate(millis);
  const second = generate(millis);
  assert.match(first, /^[\da-f]{8}-[\da-f]{4}-1[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
  assert.equal(timestamp(first), BigInt(millis) * 10000n + 122192928000000000n);
  assert.equal(timestamp(second), timestamp(first) + 1n);
  assert.equal(first.split('-')[4], second.split('-')[4]);
  assert.equal(parseInt(first.split('-')[4].slice(0, 2), 16) & 1, 1);
  assert.equal(first.split('-')[3], second.split('-')[3]);
});

test('v1 prevents duplicates within one millisecond and changes sequence on clock rollback', () => {
  const generate = uuid.createV1Generator();
  const values = Array.from({ length: 1000 }, () => generate(1000));
  assert.equal(new Set(values).size, 1000);
  const rolledBack = generate(999);
  const oldSequence = parseInt(values[0].split('-')[3], 16) & 0x3fff;
  const newSequence = parseInt(rolledBack.split('-')[3], 16) & 0x3fff;
  assert.equal(newSequence, (oldSequence + 1) & 0x3fff);
  assert.equal(timestamp(rolledBack), 122192928009990000n);
});

test('UUID formats and bounds work for both versions', () => {
  const generate = uuid.createV1Generator();
  for (const version of ['v1', 'v4']) {
    assert.match(uuid.generateBatch(version, 'no-dash', 1, generate)[0], /^[\da-f]{32}$/);
    assert.match(uuid.generateBatch(version, 'braces', 1, generate)[0], /^\{[\da-f-]{36}\}$/);
  }
  for (const count of [0, -1, 101, 1.5, NaN, Infinity]) {
    assert.throws(() => uuid.generateBatch('v4', 'standard', count, generate));
  }
  assert.throws(() => uuid.generateBatch('v9', 'standard', 1, generate));
});

test('v7 embeds Unix milliseconds, keeps monotonic order and exposes its time', () => {
  const generate = uuid.createV7Generator();
  const values = Array.from({ length: 5000 }, () => generate(1700000000000));
  values.forEach(value => assert.match(value, /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/));
  assert.ok(values.every((value, index) => index === 0 || value > values[index - 1]));
  assert.equal(uuid.extractTime(values[0]).milliseconds, 1700000000000);
  // 時計が戻っても順序を保つ。
  const later = generate(1600000000000);
  assert.ok(later > values[values.length - 1]);
  assert.throws(() => generate(-1));
  assert.equal(uuid.generateBatch('v7', 'no-dash', 3).length, 3);
  assert.equal(uuid.extractTime('{6ba7b810-9dad-11d1-80b4-00c04fd430c8}').milliseconds, Date.UTC(1998, 1, 4, 22, 13, 53, 151));
  assert.equal(uuid.extractTime(crypto.randomUUID()).milliseconds, null);
});
