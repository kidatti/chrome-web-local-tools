(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../encoding/encoding.js'));
  } else {
    root.CharsetTools = factory(root.Encoding);
  }
})(globalThis, function(Encoding) {
  const labels = {
    'UTF-8': 'utf-8', 'UTF-16': 'utf-16le',
    'UTF-16BE': 'utf-16be', 'UTF-16LE': 'utf-16le',
    SJIS: 'shift_jis', EUCJP: 'euc-jp', JIS: 'iso-2022-jp'
  };

  function parseHex(text) {
    const hex = text.replace(/\s/g, '');
    if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
      throw new Error('16進数は2桁ずつ入力してください（例: 82 a0）');
    }
    return Uint8Array.from(hex.match(/.{2}/g), byte => parseInt(byte, 16));
  }

  function decode(bytes, charset) {
    let label = labels[charset];
    if (!label) throw new Error('未対応の文字コードです');
    if (charset.startsWith('UTF-16')) {
      if (bytes.length % 2 !== 0) throw new Error('UTF-16のバイト数は偶数である必要があります');
      if (charset === 'UTF-16' && bytes[0] === 0xfe && bytes[1] === 0xff) {
        label = 'utf-16be';
      }
    }
    return new TextDecoder(label, { fatal: true }).decode(bytes);
  }

  function encode(text, charset) {
    if (!labels[charset]) throw new Error('未対応の文字コードです');
    // サロゲートの欠落を置換文字に変えてしまう前に検出する。
    if (!text.isWellFormed()) throw new Error('不正なUnicode文字列です');
    if (charset === 'UTF-8') return Array.from(new TextEncoder().encode(text));
    if (charset.startsWith('UTF-16')) {
      const littleEndian = charset !== 'UTF-16BE';
      // UTF-16はLEのBOM付き。明示的なBE/LEはBOMなし。
      const bytes = charset === 'UTF-16' ? [0xff, 0xfe] : [];
      for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        bytes.push(...(littleEndian ? [code & 0xff, code >>> 8] : [code >>> 8, code & 0xff]));
      }
      return bytes;
    }
    return Encoding.convert(Encoding.stringToCode(text), {
      from: 'UNICODE', to: charset, fallback: 'error'
    });
  }

  function convert({ text, fromCharset, toCharset, inputMode = 'text' }) {
    if (typeof text !== 'string') throw new Error('入力が不正です');
    if (!['text', 'hex'].includes(inputMode)) throw new Error('入力形式が不正です');
    const unicodeText = inputMode === 'hex' ? decode(parseHex(text), fromCharset) : text;
    const bytes = encode(unicodeText, toCharset);
    // バイト列を文字列に詰め込まず、変換先で読んだテキストを表示する。
    return { text: decode(Uint8Array.from(bytes), toCharset), bytes };
  }

  return { convert, parseHex, encode, decode };
});
