const { test } = require('node:test');
const assert = require('node:assert/strict');
const encode = require('../src/js/lib/encode.js');

test('Base64 and Base64URL handle UTF-8 text', () => {
  assert.equal(encode.base64Encode('あ😀'), '44GC8J+YgA==');
  assert.equal(encode.base64Decode('44GC8J+YgA=='), 'あ😀');
  assert.equal(encode.base64UrlEncode('??>'), 'Pz8-');
  assert.equal(encode.base64UrlDecode('Pz8-'), '??>');
  assert.throws(() => encode.base64Decode('44GC!'));
});

test('HTML and Unicode escapes', () => {
  assert.equal(encode.htmlEscape(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
  assert.equal(encode.unicodeEscape('aあ😀'), 'a\\u3042\\ud83d\\ude00');
  assert.equal(encode.unicodeEscape('a', { nonAsciiOnly: false }), '\\u0061');
  assert.equal(encode.unicodeUnescape('\\u3042\\ud83d\\ude00\\u{1F600}\\x41'), 'あ😀😀A');
  assert.equal(JSON.parse(`"${encode.unicodeEscape('日本語😀')}"`), '日本語😀');
  assert.throws(() => encode.unicodeUnescape('\\u{110000}'), /範囲外/);
});

test('Punycode matches RFC 3492 samples and IDNA domains', () => {
  assert.equal(encode.punycodeEncode('mañana'), 'maana-pta');
  assert.equal(encode.punycodeDecode('maana-pta'), 'mañana');
  // RFC 3492 7.1 (J) Japanese sample
  const sample = 'そのスピードで';
  assert.equal(encode.punycodeEncode(sample), 'd9juau41awczczp');
  assert.equal(encode.punycodeDecode('d9juau41awczczp'), sample);
  assert.equal(encode.domainToAscii('日本語.jp'), 'xn--wgv71a119e.jp');
  assert.equal(encode.domainToAscii('ÉXAMPLE.com'), 'xn--xample-9ua.com');
  assert.equal(encode.domainToUnicode('xn--wgv71a119e.jp'), '日本語.jp');
  assert.throws(() => encode.domainToAscii('https://example.com/'), /ドメイン名/);
  assert.throws(() => encode.punycodeDecode('a!'), /Punycode/);
});
