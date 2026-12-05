(function(root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./bytes.js') : root.ByteTools);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EncodeTools = api;
})(globalThis, function(ByteTools) {
  // URL / Base64 / Base64URL / HTML / Unicodeエスケープ / Punycode の変換。

  function base64Encode(text) {
    return ByteTools.toBase64(ByteTools.utf8Encode(text));
  }

  function base64Decode(text) {
    return ByteTools.utf8Decode(ByteTools.fromBase64(text));
  }

  function base64UrlEncode(text) {
    return ByteTools.toBase64Url(ByteTools.utf8Encode(text));
  }

  function base64UrlDecode(text) {
    return ByteTools.utf8Decode(ByteTools.fromBase64Url(text));
  }

  const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  function htmlEscape(text) {
    return text.replace(/[&<>"']/g, ch => HTML_ESCAPES[ch]);
  }

  // JavaScript / JSON で使える \uXXXX 形式。BMP外の文字はサロゲートペアで表す。
  function unicodeEscape(text, { nonAsciiOnly = true } = {}) {
    let result = '';
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      result += nonAsciiOnly && code < 0x80 ? text[i] : `\\u${code.toString(16).padStart(4, '0')}`;
    }
    return result;
  }

  function unicodeUnescape(text) {
    return text.replace(/\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})/g, (match, braced, four, two) => {
      if (braced !== undefined) {
        const code = parseInt(braced, 16);
        if (code > 0x10ffff) throw new Error(`Unicodeの範囲外です: ${match}`);
        return String.fromCodePoint(code);
      }
      return String.fromCharCode(parseInt(four ?? two, 16));
    });
  }

  // RFC 3492 Punycode
  const BASE = 36;
  const T_MIN = 1;
  const T_MAX = 26;
  const SKEW = 38;
  const DAMP = 700;
  const INITIAL_BIAS = 72;
  const INITIAL_N = 128;

  function adapt(delta, points, first) {
    delta = first ? Math.floor(delta / DAMP) : delta >> 1;
    delta += Math.floor(delta / points);
    let k = 0;
    while (delta > ((BASE - T_MIN) * T_MAX) >> 1) {
      delta = Math.floor(delta / (BASE - T_MIN));
      k += BASE;
    }
    return k + Math.floor((BASE - T_MIN + 1) * delta / (delta + SKEW));
  }

  const threshold = (k, bias) => k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
  const encodeDigit = d => String.fromCharCode(d < 26 ? 97 + d : 22 + d);

  function decodeDigit(ch) {
    const code = ch.charCodeAt(0);
    if (code >= 48 && code <= 57) return code - 22;
    if (code >= 65 && code <= 90) return code - 65;
    if (code >= 97 && code <= 122) return code - 97;
    throw new Error(`Punycodeとして正しくない文字です: ${ch}`);
  }

  function punycodeEncode(input) {
    const codes = Array.from(input, ch => ch.codePointAt(0));
    let output = codes.filter(code => code < 0x80).map(code => String.fromCharCode(code)).join('');
    const basicLength = output.length;
    let handled = basicLength;
    if (basicLength > 0) output += '-';
    let n = INITIAL_N;
    let delta = 0;
    let bias = INITIAL_BIAS;
    while (handled < codes.length) {
      const m = Math.min(...codes.filter(code => code >= n));
      delta += (m - n) * (handled + 1);
      n = m;
      for (const code of codes) {
        if (code < n) delta++;
        if (code !== n) continue;
        let q = delta;
        for (let k = BASE; ; k += BASE) {
          const t = threshold(k, bias);
          if (q < t) break;
          output += encodeDigit(t + (q - t) % (BASE - t));
          q = Math.floor((q - t) / (BASE - t));
        }
        output += encodeDigit(q);
        bias = adapt(delta, handled + 1, handled === basicLength);
        delta = 0;
        handled++;
      }
      delta++;
      n++;
    }
    return output;
  }

  function punycodeDecode(input) {
    const output = [];
    const basic = Math.max(input.lastIndexOf('-'), 0);
    for (let j = 0; j < basic; j++) {
      if (input.charCodeAt(j) >= 0x80) throw new Error('Punycodeに非ASCII文字が含まれています');
      output.push(input.charCodeAt(j));
    }
    let n = INITIAL_N;
    let bias = INITIAL_BIAS;
    let i = 0;
    for (let index = basic > 0 ? basic + 1 : 0; index < input.length;) {
      const oldI = i;
      let w = 1;
      for (let k = BASE; ; k += BASE) {
        if (index >= input.length) throw new Error('Punycodeが途中で終わっています');
        const digit = decodeDigit(input[index++]);
        i += digit * w;
        const t = threshold(k, bias);
        if (digit < t) break;
        w *= BASE - t;
        if (!Number.isSafeInteger(i) || !Number.isSafeInteger(w)) throw new Error('Punycodeの値が大きすぎます');
      }
      const length = output.length + 1;
      bias = adapt(i - oldI, length, oldI === 0);
      n += Math.floor(i / length);
      i %= length;
      if (n > 0x10ffff) throw new Error('Punycodeの値がUnicodeの範囲外です');
      output.splice(i, 0, n);
      i++;
    }
    return String.fromCodePoint(...output);
  }

  // 国際化ドメイン名をASCII（xn--）にする。正規化はURL APIのUTS #46処理に任せる。
  function domainToAscii(domain) {
    const trimmed = domain.trim();
    if (!trimmed) return '';
    if (/[/?#@:\s]/.test(trimmed)) throw new Error('ドメイン名だけを入力してください');
    try {
      return new URL(`http://${trimmed}`).hostname;
    } catch {
      throw new Error('ドメイン名として正しくありません');
    }
  }

  function domainToUnicode(domain) {
    return domain.trim().split('.').map(label =>
      /^xn--/i.test(label) ? punycodeDecode(label.slice(4).toLowerCase()) : label
    ).join('.');
  }

  return {
    base64Encode, base64Decode, base64UrlEncode, base64UrlDecode, htmlEscape,
    unicodeEscape, unicodeUnescape, punycodeEncode, punycodeDecode, domainToAscii, domainToUnicode
  };
});
