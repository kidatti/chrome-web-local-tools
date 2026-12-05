const { test } = require('node:test');
const assert = require('node:assert/strict');
const bytes = require('../src/js/lib/bytes.js');
const hash = require('../src/js/lib/hash.js');

test('byte conversions round-trip and validate input', () => {
  const data = bytes.utf8Encode('あ😀');
  assert.equal(bytes.toHex(data, ' '), 'e3 81 82 f0 9f 98 80');
  assert.deepEqual(bytes.fromHex('E3:81:82'), bytes.utf8Encode('あ'));
  assert.deepEqual(bytes.fromHex('0xe3 0x81 0x82'), bytes.utf8Encode('あ'));
  assert.equal(bytes.toBase64(bytes.utf8Encode('??>')), 'Pz8+');
  assert.equal(bytes.toBase64Url(bytes.utf8Encode('??>')), 'Pz8-');
  assert.deepEqual(bytes.fromBase64Url('Pz8-'), bytes.utf8Encode('??>'));
  assert.deepEqual(bytes.fromBase64('Pz8+\n'), bytes.utf8Encode('??>'));
  assert.equal(bytes.toBase64(new Uint8Array(100000)).length, 133336);
  assert.throws(() => bytes.fromHex('abc'), /奇数/);
  assert.throws(() => bytes.fromHex('zz'), /16進数以外/);
  assert.throws(() => bytes.fromBase64('a'), /Base64/);
  assert.throws(() => bytes.utf8Decode(new Uint8Array([0xff])), /UTF-8/);
});

test('digest, HMAC and PBKDF2 match published test vectors', async () => {
  const hex = async promise => bytes.toHex(await promise);
  assert.equal(await hex(hash.digest('SHA-256', bytes.utf8Encode('abc'))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(await hex(hash.digest('SHA-1', bytes.utf8Encode(''))), 'da39a3ee5e6b4b0d3255bfef95601890afd80709');
  // RFC 4231 test case 2
  assert.equal(await hex(hash.hmac('SHA-256', bytes.utf8Encode('Jefe'), bytes.utf8Encode('what do ya want for nothing?'))),
    '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
  // RFC 6070 test case 2
  assert.equal(await hex(hash.pbkdf2('SHA-1', bytes.utf8Encode('password'), bytes.utf8Encode('salt'), 2, 160)),
    'ea6c014dc72d6f8ccd1ed92ace1d41f0d8de8957');
  await assert.rejects(hash.hmac('SHA-256', new Uint8Array(), new Uint8Array()), /キー/);
  await assert.rejects(hash.pbkdf2('SHA-256', new Uint8Array(1), new Uint8Array(1), 0, 256), /反復回数/);
  await assert.rejects(hash.pbkdf2('SHA-256', new Uint8Array(1), new Uint8Array(1), 1, 12), /出力長/);
  await assert.rejects(hash.digest('MD5', new Uint8Array()), /未対応/);
});
