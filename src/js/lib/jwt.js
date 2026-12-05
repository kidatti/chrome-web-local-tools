(function(root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./bytes.js') : root.ByteTools);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.JwtTools = api;
})(globalThis, function(ByteTools) {
  // JWTのデコード・署名・検証（RFC 7515 / 7518）。鍵はPEM（SPKI / PKCS#8）・JWK・JWKS・HMACシークレットに対応。
  const ALGORITHMS = {
    HS256: { kind: 'hmac', hash: 'SHA-256' },
    HS384: { kind: 'hmac', hash: 'SHA-384' },
    HS512: { kind: 'hmac', hash: 'SHA-512' },
    RS256: { kind: 'rsa', params: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } },
    RS384: { kind: 'rsa', params: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-384' } },
    RS512: { kind: 'rsa', params: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' } },
    PS256: { kind: 'rsa', params: { name: 'RSA-PSS', hash: 'SHA-256' }, saltLength: 32 },
    PS384: { kind: 'rsa', params: { name: 'RSA-PSS', hash: 'SHA-384' }, saltLength: 48 },
    PS512: { kind: 'rsa', params: { name: 'RSA-PSS', hash: 'SHA-512' }, saltLength: 64 },
    ES256: { kind: 'ec', params: { name: 'ECDSA', namedCurve: 'P-256' }, hash: 'SHA-256' },
    ES384: { kind: 'ec', params: { name: 'ECDSA', namedCurve: 'P-384' }, hash: 'SHA-384' },
    ES512: { kind: 'ec', params: { name: 'ECDSA', namedCurve: 'P-521' }, hash: 'SHA-512' }
  };

  function decodeJson(part, label) {
    let text;
    try {
      text = ByteTools.utf8Decode(ByteTools.fromBase64Url(part));
    } catch {
      throw new Error(`${label}のBase64URLデコードに失敗しました`);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`${label}がJSONではありません`);
    }
  }

  function decode(token) {
    const parts = token.trim().split('.');
    if (parts.length !== 3) {
      throw new Error('JWTは3つのパート（header.payload.signature）で構成されている必要があります');
    }
    const header = decodeJson(parts[0], 'ヘッダー');
    const payload = decodeJson(parts[1], 'ペイロード');
    return { header, payload, signature: parts[2], signingInput: `${parts[0]}.${parts[1]}` };
  }

  function getAlgorithm(alg) {
    const algorithm = ALGORITHMS[alg];
    if (!algorithm) throw new Error(`未対応のアルゴリズムです: ${alg}`);
    return algorithm;
  }

  function pemBody(text, label) {
    const match = new RegExp(`-----BEGIN ${label}-----([\\s\\S]+?)-----END ${label}-----`).exec(text);
    return match ? ByteTools.fromBase64(match[1]) : null;
  }

  // 鍵の文字列を判別する。kid は JWKS から鍵を選ぶときに使う。
  function parseKey(text, kid) {
    const trimmed = text.trim();
    if (!trimmed) throw new Error('鍵を入力してください');
    if (trimmed.startsWith('-----BEGIN')) {
      const spki = pemBody(trimmed, 'PUBLIC KEY');
      if (spki) return { format: 'spki', data: spki };
      const pkcs8 = pemBody(trimmed, 'PRIVATE KEY');
      if (pkcs8) return { format: 'pkcs8', data: pkcs8 };
      if (/BEGIN (RSA|EC) (PUBLIC|PRIVATE) KEY/.test(trimmed)) {
        throw new Error('PKCS#1 / SEC1形式のPEMには対応していません。「openssl pkey -in key.pem」でPKCS#8 / SPKI形式に変換してください');
      }
      if (/BEGIN CERTIFICATE/.test(trimmed)) {
        throw new Error('証明書には対応していません。「openssl x509 -pubkey -noout -in cert.pem」で公開鍵を取り出してください');
      }
      throw new Error('PEMの種類を判別できません');
    }
    if (trimmed.startsWith('{')) {
      let json;
      try {
        json = JSON.parse(trimmed);
      } catch {
        throw new Error('JWKがJSONとして正しくありません');
      }
      if (Array.isArray(json.keys)) {
        const candidates = kid === undefined ? json.keys : json.keys.filter(key => key.kid === kid);
        if (candidates.length === 0) throw new Error(`JWKSに kid「${kid}」の鍵がありません`);
        if (candidates.length > 1) throw new Error('JWKSに鍵が複数あります。JWTのヘッダーに kid を指定するか、鍵を1つだけ入力してください');
        json = candidates[0];
      }
      if (!json.kty) throw new Error('JWKに kty がありません');
      return { format: 'jwk', data: json };
    }
    return { format: 'secret', data: ByteTools.utf8Encode(text) };
  }

  async function importKey(alg, keyText, usage, kid) {
    const algorithm = getAlgorithm(alg);
    const key = parseKey(keyText, kid);
    if (algorithm.kind === 'hmac') {
      let raw = key.data;
      if (key.format === 'jwk') {
        if (key.data.kty !== 'oct') throw new Error(`${alg}には共通鍵（kty: oct）が必要です`);
        raw = ByteTools.fromBase64Url(key.data.k || '');
      } else if (key.format !== 'secret') {
        // 公開鍵をHMACのシークレットとして使わせない（アルゴリズム混同攻撃の防止）。
        throw new Error(`${alg}はシークレットキーで検証します。公開鍵・秘密鍵は使えません`);
      }
      if (raw.length === 0) throw new Error('シークレットキーを入力してください');
      return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: algorithm.hash }, false, [usage]);
    }
    if (key.format === 'secret') {
      throw new Error(`${alg}には${usage === 'sign' ? '秘密鍵' : '公開鍵'}（PEM または JWK）が必要です`);
    }
    if (usage === 'sign' && key.format === 'spki') throw new Error('署名には秘密鍵が必要です。公開鍵が入力されています');
    const params = algorithm.kind === 'rsa' ? algorithm.params : { name: 'ECDSA', namedCurve: algorithm.params.namedCurve };
    let data = key.data;
    if (key.format === 'jwk') {
      const expected = algorithm.kind === 'rsa' ? 'RSA' : 'EC';
      if (data.kty !== expected) throw new Error(`${alg}には kty: ${expected} の鍵が必要です`);
      if (data.alg && data.alg !== alg) throw new Error(`鍵の alg（${data.alg}）とJWTの alg（${alg}）が一致しません`);
      // 検証時は秘密鍵のJWKからも公開部分だけを使う。
      if (usage === 'verify' && data.d) {
        const { d, p, q, dp, dq, qi, key_ops, ...publicPart } = data;
        data = publicPart;
      }
      if (usage === 'sign' && !data.d) throw new Error('署名には秘密鍵（d を含むJWK）が必要です');
      data = { ...data, ext: true };
      delete data.key_ops;
      delete data.use;
    }
    if (key.format === 'pkcs8' && usage === 'verify') {
      throw new Error('検証には公開鍵が必要です。秘密鍵が入力されています');
    }
    try {
      return await crypto.subtle.importKey(key.format, data, params, false, [usage]);
    } catch (error) {
      throw new Error(`鍵を読み込めませんでした。${alg}に合う鍵か確認してください（${error.message}）`);
    }
  }

  function signParams(algorithm) {
    if (algorithm.kind === 'hmac') return 'HMAC';
    if (algorithm.kind === 'ec') return { name: 'ECDSA', hash: algorithm.hash };
    if (algorithm.params.name === 'RSA-PSS') return { name: 'RSA-PSS', saltLength: algorithm.saltLength };
    return 'RSASSA-PKCS1-v1_5';
  }

  async function sign(header, payload, keyText) {
    const encode = value => ByteTools.toBase64Url(ByteTools.utf8Encode(JSON.stringify(value)));
    const signingInput = `${encode(header)}.${encode(payload)}`;
    if (header.alg === 'none') return `${signingInput}.`;
    const algorithm = getAlgorithm(header.alg);
    const key = await importKey(header.alg, keyText, 'sign');
    const signature = await crypto.subtle.sign(signParams(algorithm), key, ByteTools.utf8Encode(signingInput));
    return `${signingInput}.${ByteTools.toBase64Url(new Uint8Array(signature))}`;
  }

  async function verify(token, keyText) {
    const { header, signature, signingInput } = decode(token);
    if (header.alg === 'none') throw new Error('署名なし（alg: none）のトークンです');
    const algorithm = getAlgorithm(header.alg);
    const key = await importKey(header.alg, keyText, 'verify', header.kid);
    let signatureBytes;
    try {
      signatureBytes = ByteTools.fromBase64Url(signature);
    } catch {
      return { valid: false, alg: header.alg };
    }
    const valid = await crypto.subtle.verify(signParams(algorithm), key, signatureBytes, ByteTools.utf8Encode(signingInput));
    return { valid, alg: header.alg };
  }

  function formatDuration(ms) {
    let rest = Math.floor(Math.abs(ms) / 1000);
    const days = Math.floor(rest / 86400);
    rest %= 86400;
    const hours = Math.floor(rest / 3600);
    rest %= 3600;
    const minutes = Math.floor(rest / 60);
    const seconds = rest % 60;
    return [[days, '日'], [hours, '時間'], [minutes, '分'], [seconds, '秒']]
      .filter(([value], index, all) => value > 0 || index === all.length - 1)
      .map(([value, unit]) => `${value}${unit}`).join(' ');
  }

  // 登録済みクレームの説明。nowはミリ秒。
  function describeClaims(header, payload, now = Date.now(), formatDate = ms => new Date(ms).toLocaleString('ja-JP')) {
    const lines = [];
    const text = value => typeof value === 'string' ? value : JSON.stringify(value);
    if (payload.iss !== undefined) lines.push(`発行者 (iss): ${text(payload.iss)}`);
    if (payload.sub !== undefined) lines.push(`サブジェクト (sub): ${text(payload.sub)}`);
    if (payload.aud !== undefined) lines.push(`オーディエンス (aud): ${text(payload.aud)}`);
    const time = (name, label, describe) => {
      const value = payload[name];
      if (value === undefined) return;
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        lines.push(`${label} (${name}): ${text(value)}【数値ではありません】`);
        return;
      }
      const ms = value * 1000;
      lines.push(`${label} (${name}): ${formatDate(ms)} (${value})${describe ? ' ' + describe(ms) : ''}`);
    };
    time('iat', '発行時刻', ms => ms > now ? `【未来の時刻・${formatDuration(ms - now)}後】` : `【${formatDuration(now - ms)}前】`);
    time('nbf', '有効開始', ms => ms > now ? `【まだ有効ではありません・あと${formatDuration(ms - now)}】` : '【開始済み】');
    time('exp', '有効期限', ms => ms <= now ? `【期限切れ・${formatDuration(now - ms)}前】` : `【有効・残り${formatDuration(ms - now)}】`);
    if (payload.jti !== undefined) lines.push(`JWT ID (jti): ${text(payload.jti)}`);
    lines.push('');
    if (header.alg !== undefined) lines.push(`アルゴリズム (alg): ${text(header.alg)}`);
    if (header.typ !== undefined) lines.push(`タイプ (typ): ${text(header.typ)}`);
    if (header.kid !== undefined) lines.push(`鍵ID (kid): ${text(header.kid)}`);
    return lines.join('\n').trim();
  }

  return { ALGORITHMS, decode, parseKey, sign, verify, describeClaims, formatDuration };
});
