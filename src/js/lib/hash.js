(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HashTools = api;
})(globalThis, function() {
  // Web Crypto APIによるハッシュ・HMAC・PBKDF2。入出力は Uint8Array。
  const ALGORITHMS = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
  const MAX_ITERATIONS = 10000000;

  function checkAlgorithm(algorithm) {
    if (!ALGORITHMS.includes(algorithm)) throw new Error(`未対応のアルゴリズムです: ${algorithm}`);
  }

  async function digest(algorithm, data) {
    checkAlgorithm(algorithm);
    return new Uint8Array(await crypto.subtle.digest(algorithm, data));
  }

  async function hmac(algorithm, key, data) {
    checkAlgorithm(algorithm);
    if (key.length === 0) throw new Error('HMACのキーを入力してください');
    const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: algorithm }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, data));
  }

  async function pbkdf2(algorithm, password, salt, iterations, bits) {
    checkAlgorithm(algorithm);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > MAX_ITERATIONS) {
      throw new Error(`反復回数は1〜${MAX_ITERATIONS.toLocaleString()}の整数で指定してください`);
    }
    if (!Number.isInteger(bits) || bits < 8 || bits > 4096 || bits % 8 !== 0) {
      throw new Error('出力長は8〜4096の8の倍数（ビット）で指定してください');
    }
    const key = await crypto.subtle.importKey('raw', password, 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: algorithm, salt, iterations }, key, bits));
  }

  return { ALGORITHMS, digest, hmac, pbkdf2 };
});
