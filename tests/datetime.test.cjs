const { test } = require('node:test');
const assert = require('node:assert/strict');
const dt = require('../src/js/lib/datetime.js');

test('formats a timestamp in different time zones', () => {
  const ms = 1700000000123;
  const tokyo = dt.format(ms, 'Asia/Tokyo');
  assert.equal(tokyo.iso, '2023-11-15T07:13:20.123+09:00');
  assert.equal(tokyo.rfc2822, 'Wed, 15 Nov 2023 07:13:20 +0900');
  assert.match(tokyo.display, /^2023-11-15 \(水\) 07:13:20\.123 Asia\/Tokyo/);
  assert.equal(dt.format(ms, 'UTC').iso, '2023-11-14T22:13:20.123Z');
  assert.equal(dt.format(ms, 'America/New_York').iso, '2023-11-14T17:13:20.123-05:00');
  assert.equal(dt.format(ms, 'Asia/Kolkata').offset, '+05:30');
  assert.equal(dt.format(-1, 'UTC').iso, '1969-12-31T23:59:59.999Z');
  assert.throws(() => dt.format(ms, 'Mars/Base'), /タイムゾーン/);
  assert.throws(() => dt.format(9e15, 'UTC'), /範囲/);
});

test('parses timestamps with automatic unit detection', () => {
  assert.deepEqual(dt.parseTimestamp('1700000000'), { milliseconds: 1700000000000, unit: 'seconds' });
  assert.deepEqual(dt.parseTimestamp('1700000000123'), { milliseconds: 1700000000123, unit: 'milliseconds' });
  assert.deepEqual(dt.parseTimestamp('1700000000123456'), { milliseconds: 1700000000123, unit: 'microseconds' });
  assert.deepEqual(dt.parseTimestamp('1_700_000_000'), { milliseconds: 1700000000000, unit: 'seconds' });
  assert.equal(dt.parseTimestamp('1.5', 'seconds').milliseconds, 1500);
  assert.equal(dt.parseTimestamp('-1', 'seconds').milliseconds, -1000);
  assert.throws(() => dt.parseTimestamp('abc'), /数値/);
});

test('wall-clock dates in a time zone convert to epoch, including DST transitions', () => {
  assert.equal(dt.parseDateTimeInput('2026-12-05', '10:00', 'Asia/Tokyo'), Date.UTC(2026, 11, 5, 1));
  assert.equal(dt.parseDateTimeInput('2026-07-01', '12:00:00.5', 'America/New_York'), Date.UTC(2026, 6, 1, 16, 0, 0, 500));
  assert.equal(dt.parseDateTimeInput('2026-01-01', '00:00', 'UTC'), Date.UTC(2026, 0, 1));
  // 2026-11-01 01:30 はニューヨークで2回ある。どちらかに解決されればよい。
  const ambiguous = dt.parseDateTimeInput('2026-11-01', '01:30', 'America/New_York');
  assert.ok([Date.UTC(2026, 10, 1, 5, 30), Date.UTC(2026, 10, 1, 6, 30)].includes(ambiguous));
  assert.throws(() => dt.parseDateTimeInput('2026-13-01', '00:00', 'UTC'), /範囲外/);
  assert.throws(() => dt.parseDateTimeInput('', '00:00', 'UTC'), /日付/);
});

test('relative time uses Intl.RelativeTimeFormat', () => {
  const now = Date.UTC(2026, 0, 1);
  assert.equal(dt.relative(now - 3 * 60000, now), '3 分前');
  assert.equal(dt.relative(now + 2 * 3600000, now), '2 時間後');
  assert.equal(dt.relative(now, now), '今');
  assert.ok(dt.timeZones().includes('Asia/Tokyo'));
});
