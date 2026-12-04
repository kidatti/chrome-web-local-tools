const { test } = require('node:test');
const assert = require('node:assert/strict');
const charset = require('../src/js/lib/charset.js');

test('UTF-8 and UTF-16 preserve Japanese and supplementary characters with correct bytes', () => {
  const vectors = {
    'UTF-8': [0xe3, 0x81, 0x82, 0xf0, 0x9f, 0x98, 0x80],
    'UTF-16LE': [0x42, 0x30, 0x3d, 0xd8, 0x00, 0xde],
    'UTF-16BE': [0x30, 0x42, 0xd8, 0x3d, 0xde, 0x00],
    'UTF-16': [0xff, 0xfe, 0x42, 0x30, 0x3d, 0xd8, 0x00, 0xde]
  };
  for (const [toCharset, bytes] of Object.entries(vectors)) {
    assert.deepEqual(charset.convert({ text: 'あ😀', fromCharset: 'SJIS', toCharset }), { text: 'あ😀', bytes });
    const hex = bytes.map(byte => byte.toString(16).padStart(2, '0')).join(' ');
    const decoded = charset.convert({ text: hex, fromCharset: toCharset, toCharset: 'UTF-8', inputMode: 'hex' });
    assert.equal(decoded.text, 'あ😀');
    assert.deepEqual(decoded.bytes, vectors['UTF-8']);
  }
});

test('legacy Japanese encodings use real bytes and support conversion back from HEX', () => {
  const vectors = {
    SJIS: [0x82, 0xa0], EUCJP: [0xa4, 0xa2],
    JIS: [0x1b, 0x24, 0x42, 0x24, 0x22, 0x1b, 0x28, 0x42]
  };
  for (const [encoding, bytes] of Object.entries(vectors)) {
    const encoded = charset.convert({ text: 'あ', toCharset: encoding });
    assert.equal(encoded.text, 'あ');
    assert.deepEqual(encoded.bytes, bytes);
    const input = bytes.map(byte => byte.toString(16).padStart(2, '0')).join('\n');
    assert.deepEqual(charset.convert({ text: input, inputMode: 'hex', fromCharset: encoding, toCharset: 'UTF-16LE' }), {
      text: 'あ', bytes: [0x42, 0x30]
    });
  }
});

test('UTF-16 source detects both byte orders from BOM, with LE default without BOM', () => {
  for (const input of ['ff fe 42 30', 'fe ff 30 42', '42 30']) {
    assert.equal(charset.convert({ text: input, inputMode: 'hex', fromCharset: 'UTF-16', toCharset: 'UTF-8' }).text, 'あ');
  }
});

test('malformed bytes and unmappable characters fail instead of silently corrupting text', () => {
  for (const text of ['a', 'zz', '0x82', '82 a', '']) assert.throws(() => charset.parseHex(text));
  for (const [text, fromCharset] of [['e3 81', 'UTF-8'], ['42', 'UTF-16'], ['00 d8', 'UTF-16LE'], ['82', 'SJIS']]) {
    assert.throws(() => charset.convert({ text, fromCharset, toCharset: 'UTF-8', inputMode: 'hex' }));
  }
  for (const toCharset of ['SJIS', 'EUCJP', 'JIS']) {
    assert.throws(() => charset.convert({ text: '😀', toCharset }));
  }
  assert.throws(() => charset.convert({ text: '\ud800', toCharset: 'UTF-8' }));
  assert.throws(() => charset.convert({ text: 'abc', toCharset: 'unknown' }));
});
