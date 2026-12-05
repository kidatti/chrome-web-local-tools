const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('../src/js/lib/jwt.js');
const bytes = require('../src/js/lib/bytes.js');

const pem = (label, buffer) =>
  `-----BEGIN ${label}-----\n${bytes.toBase64(new Uint8Array(buffer)).match(/.{1,64}/g).join('\n')}\n-----END ${label}-----`;

const JWT_IO = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

test('HMAC tokens match the well-known jwt.io example', async () => {
  const token = await jwt.sign({ alg: 'HS256', typ: 'JWT' }, { sub: '1234567890', name: 'John Doe', iat: 1516239022 }, 'your-256-bit-secret');
  assert.equal(token, JWT_IO);
  assert.deepEqual(await jwt.verify(JWT_IO, 'your-256-bit-secret'), { valid: true, alg: 'HS256' });
  assert.deepEqual(await jwt.verify(JWT_IO, 'wrong'), { valid: false, alg: 'HS256' });
  assert.equal(jwt.decode(JWT_IO).payload.name, 'John Doe');
});

const KEY_TYPES = {
  RS256: { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  PS512: { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-512' },
  ES256: { name: 'ECDSA', namedCurve: 'P-256' },
  ES384: { name: 'ECDSA', namedCurve: 'P-384' },
  ES512: { name: 'ECDSA', namedCurve: 'P-521' }
};

for (const [alg, params] of Object.entries(KEY_TYPES)) {
  test(`${alg} signs with PKCS#8 / JWK and verifies with SPKI / JWK / JWKS`, async () => {
    const pair = await crypto.subtle.generateKey(params, true, ['sign', 'verify']);
    const privatePem = pem('PRIVATE KEY', await crypto.subtle.exportKey('pkcs8', pair.privateKey));
    const publicPem = pem('PUBLIC KEY', await crypto.subtle.exportKey('spki', pair.publicKey));
    const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);

    const token = await jwt.sign({ alg, typ: 'JWT', kid: 'k1' }, { sub: 'x' }, privatePem);
    assert.equal((await jwt.verify(token, publicPem)).valid, true);
    assert.equal((await jwt.verify(token, JSON.stringify(publicJwk))).valid, true);
    assert.equal((await jwt.verify(token, JSON.stringify(privateJwk))).valid, true, 'private JWK uses only the public part');
    const jwks = JSON.stringify({ keys: [{ ...publicJwk, kid: 'other' }, { ...publicJwk, kid: 'k1' }] });
    assert.equal((await jwt.verify(token, jwks)).valid, true);

    const fromJwk = await jwt.sign({ alg }, { sub: 'y' }, JSON.stringify(privateJwk));
    assert.equal((await jwt.verify(fromJwk, publicPem)).valid, true);

    const [h, p, s] = token.split('.');
    const tampered = `${h}.${bytes.toBase64Url(bytes.utf8Encode('{"sub":"z"}'))}.${s}`;
    assert.equal((await jwt.verify(tampered, publicPem)).valid, false);
    await assert.rejects(jwt.verify(token, 'secret'), /公開鍵/);
    await assert.rejects(jwt.verify(token, privatePem), /公開鍵が必要/);
    await assert.rejects(jwt.sign({ alg }, {}, publicPem), /秘密鍵が必要/);
    void p;
  });
}

test('rejects algorithm confusion, unsupported formats and malformed tokens', async () => {
  const pair = await crypto.subtle.generateKey(KEY_TYPES.ES256, true, ['sign', 'verify']);
  const publicPem = pem('PUBLIC KEY', await crypto.subtle.exportKey('spki', pair.publicKey));
  // 公開鍵をHS256のシークレットとして使った偽造トークンを受け付けない。
  await assert.rejects(jwt.verify(JWT_IO, publicPem), /公開鍵・秘密鍵は使えません/);
  await assert.rejects(jwt.verify(JWT_IO, '-----BEGIN RSA PUBLIC KEY-----\nAA==\n-----END RSA PUBLIC KEY-----'), /PKCS#1/);
  await assert.rejects(jwt.verify(JWT_IO, '-----BEGIN CERTIFICATE-----\nAA==\n-----END CERTIFICATE-----'), /証明書/);
  await assert.rejects(jwt.verify('a.b', 'x'), /3つのパート/);
  await assert.rejects(jwt.verify(`${bytes.toBase64Url(bytes.utf8Encode('{"alg":"none"}'))}.e30.`, 'x'), /alg: none/);
  await assert.rejects(jwt.verify(`${bytes.toBase64Url(bytes.utf8Encode('{"alg":"XX1"}'))}.e30.sig`, 'x'), /未対応/);
  assert.equal(await jwt.sign({ alg: 'none' }, { a: 1 }, ''), 'eyJhbGciOiJub25lIn0.eyJhIjoxfQ.');
});

test('describes registered claims with remaining time', () => {
  const now = Date.UTC(2026, 0, 1);
  const text = jwt.describeClaims({ alg: 'RS256', kid: 'k' }, { iss: 'me', exp: now / 1000 + 3661, nbf: now / 1000 + 60 }, now, ms => String(ms));
  assert.match(text, /有効・残り1時間 1分 1秒/);
  assert.match(text, /まだ有効ではありません・あと1分 0秒/);
  assert.match(text, /鍵ID \(kid\): k/);
  assert.match(jwt.describeClaims({}, { exp: now / 1000 - 5 }, now, String), /期限切れ・5秒前/);
  assert.match(jwt.describeClaims({}, { exp: 'soon' }, now, String), /数値ではありません/);
});
