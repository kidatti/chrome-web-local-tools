(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ByteTools = api;
})(globalThis, function() {
  // バイト列と文字列表現（UTF-8 / 16進数 / Base64 / Base64URL）の相互変換。
  const encoder = new TextEncoder();

  function utf8Encode(text) {
    return encoder.encode(text);
  }

  function utf8Decode(bytes) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new Error('UTF-8として正しくないバイト列です');
    }
  }

  function toHex(bytes, separator = '') {
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(separator);
  }

  function fromHex(text) {
    const clean = text.replace(/0x/gi, '').replace(/[\s:,-]/g, '');
    if (!/^[0-9a-fA-F]*$/.test(clean)) throw new Error('16進数以外の文字が含まれています');
    if (clean.length % 2 !== 0) throw new Error('16進数の桁数が奇数です');
    const bytes = new Uint8Array(clean.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.substr(i * 2, 2), 16);
    return bytes;
  }

  function toBase64(bytes) {
    let binary = '';
    // 引数の数の上限を避けるため分割して変換する。
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }

  function fromBase64(text) {
    const clean = text.replace(/\s/g, '');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.replace(/=+$/, '').length % 4 === 1) {
      throw new Error('Base64として正しくない文字列です');
    }
    const padded = clean.replace(/=+$/, '');
    const binary = atob(padded + '='.repeat((4 - padded.length % 4) % 4));
    return Uint8Array.from(binary, ch => ch.charCodeAt(0));
  }

  function toBase64Url(bytes) {
    return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromBase64Url(text) {
    const clean = text.replace(/\s/g, '');
    if (!/^[A-Za-z0-9_-]*={0,2}$/.test(clean)) throw new Error('Base64URLとして正しくない文字列です');
    return fromBase64(clean.replace(/-/g, '+').replace(/_/g, '/'));
  }

  // 入力欄の文字列を、指定された形式のバイト列として読み込む。
  function parseBytes(text, format) {
    switch (format) {
      case 'text': return utf8Encode(text);
      case 'hex': return fromHex(text);
      case 'base64': return fromBase64(text);
      default: throw new Error(`未対応の形式です: ${format}`);
    }
  }

  return { utf8Encode, utf8Decode, toHex, fromHex, toBase64, fromBase64, toBase64Url, fromBase64Url, parseBytes };
});
