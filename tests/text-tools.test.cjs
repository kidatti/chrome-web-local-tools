const { test } = require('node:test');
const assert = require('node:assert/strict');
const text = require('../src/js/lib/text-tools.js');

test('naming conventions convert from any style', () => {
  const source = 'HTTPServerError userId';
  const expected = {
    camel: 'httpServerErrorUserId', pascal: 'HttpServerErrorUserId', snake: 'http_server_error_user_id',
    constant: 'HTTP_SERVER_ERROR_USER_ID', kebab: 'http-server-error-user-id', dot: 'http.server.error.user.id',
    title: 'Http Server Error User Id', sentence: 'Http server error user id'
  };
  for (const [style, value] of Object.entries(expected)) assert.equal(text.convertCase(source, style), value, style);
  assert.equal(text.convertCase('user_account_id', 'camel'), 'userAccountId');
  assert.equal(text.convertCase('user-account-id', 'pascal'), 'UserAccountId');
  assert.equal(text.convertCase('userAccountID2', 'snake'), 'user_account_id_2');
  assert.equal(text.convertCase('one two\nthree four', 'kebab'), 'one-two\nthree-four');
  assert.throws(() => text.convertCase('a', 'unknown'));
});

test('full-width, half-width and kana conversions', () => {
  assert.equal(text.toHalfWidthAscii('ＡＢＣ　１２３！'), 'ABC 123!');
  assert.equal(text.toFullWidthAscii('ABC 123!'), 'ＡＢＣ　１２３！');
  assert.equal(text.toFullWidthKana('ｶﾞｷﾞﾊﾟｱｲｳｰ｡ abc'), 'ガギパアイウー。 abc');
  assert.equal(text.toHalfWidthKana('ガギグパピプヴァー。'), 'ｶﾞｷﾞｸﾞﾊﾟﾋﾟﾌﾟｳﾞｧｰ｡');
  assert.equal(text.toFullWidthKana(text.toHalfWidthKana('ヴァイオリン・パン')), 'ヴァイオリン・パン');
  assert.equal(text.hiraganaToKatakana('ひらがなゞ'), 'ヒラガナヾ');
  assert.equal(text.katakanaToHiragana('カタカナヴ'), 'かたかなゔ');
});

test('counts graphemes, code points, bytes, lines and words', () => {
  const stats = text.countText('👨‍👩‍👧 がぎ\nabc def', { sjisBytes: () => 42 });
  assert.equal(stats.graphemes, 12);
  assert.equal(stats.codePoints, 16);
  assert.equal(stats.utf16Units, 19);
  assert.equal(stats.utf8Bytes, 33);
  assert.equal(stats.sjisBytes, 42);
  assert.equal(stats.lines, 2);
  assert.equal(stats.words, 4);
  assert.equal(stats.surrogatePairs, 3);
  assert.equal(stats.withoutWhitespace, 9);
  assert.equal(stats.fullWidth, 3);
  assert.equal(stats.halfWidth, 6);
  assert.ok(stats.withoutWhitespace <= stats.graphemes);
  // 半角カナの濁点付き（ｶﾞ）は半角1文字、結合絵文字は全角1文字として数える。
  const widths = text.countText('ｶﾞ👨‍👩‍👧');
  assert.deepEqual([widths.halfWidth, widths.fullWidth], [1, 1]);
  const empty = text.countText('');
  assert.equal(empty.lines, 0);
  assert.equal(empty.sjisBytes, null);
  assert.equal(text.countText('a\r\nb\rc').lines, 3);
});
