(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TextTools = api;
})(globalThis, function() {
  // 命名規則・全角半角・ひらがなカタカナの変換と、文字数の集計。

  // camelCase、snake_case、空白区切りなどを単語に分ける。大文字の連続（HTTPServer）も分ける。
  function splitWords(text) {
    return text.match(/\p{Lu}+(?=\p{Lu}\p{Ll})|\p{Lu}?\p{Ll}+|\p{Lu}+|\p{N}+|[\p{L}\p{M}]+/gu) || [];
  }

  const capitalize = word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

  function convertCase(text, style) {
    // 行ごとに変換し、改行の位置を保つ。
    return text.split('\n').map(line => {
      const words = splitWords(line);
      if (words.length === 0) return line;
      const lower = words.map(word => word.toLowerCase());
      switch (style) {
        case 'camel': return lower[0] + words.slice(1).map(capitalize).join('');
        case 'pascal': return words.map(capitalize).join('');
        case 'snake': return lower.join('_');
        case 'constant': return lower.join('_').toUpperCase();
        case 'kebab': return lower.join('-');
        case 'dot': return lower.join('.');
        case 'title': return words.map(capitalize).join(' ');
        case 'sentence': return capitalize(lower.join(' '));
        case 'lower': return line.toLowerCase();
        case 'upper': return line.toUpperCase();
        default: throw new Error(`未対応の形式です: ${style}`);
      }
    }).join('\n');
  }

  const CASE_STYLES = [
    ['camel', 'camelCase'], ['pascal', 'PascalCase'], ['snake', 'snake_case'], ['constant', 'CONSTANT_CASE'],
    ['kebab', 'kebab-case'], ['dot', 'dot.case'], ['title', 'Title Case'], ['sentence', 'Sentence case'],
    ['lower', 'lowercase'], ['upper', 'UPPERCASE']
  ];

  // 全角英数記号（U+FF01〜U+FF5E）と全角空白を半角にする。
  function toHalfWidthAscii(text) {
    return text.replace(/[！-～]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0)).replace(/　/g, ' ');
  }

  function toFullWidthAscii(text) {
    return text.replace(/[!-~]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 0xfee0)).replace(/ /g, '　');
  }

  // 半角カナ（U+FF61〜U+FF9F）を全角にする。濁点・半濁点はNFKCで前の文字と結合する。
  function toFullWidthKana(text) {
    return text.replace(/[｡-ﾟ]+/g, run => run.normalize('NFKC'));
  }

  let halfKanaMap;
  function buildHalfKanaMap() {
    const map = new Map();
    for (let code = 0xff61; code <= 0xff9f; code++) {
      const half = String.fromCharCode(code);
      const full = half.normalize('NFKC');
      if (full !== half && !map.has(full)) map.set(full, half);
    }
    // 濁点・半濁点付きの全角カナは、分解して基底文字＋半角の濁点にする。
    for (let code = 0x30a1; code <= 0x30fa; code++) {
      const full = String.fromCharCode(code);
      const decomposed = full.normalize('NFD');
      if (decomposed.length === 2 && map.has(decomposed[0])) {
        const mark = decomposed[1] === '゙' ? 'ﾞ' : decomposed[1] === '゚' ? 'ﾟ' : null;
        if (mark) map.set(full, map.get(decomposed[0]) + mark);
      }
    }
    map.set('ヴ', 'ｳﾞ');
    return map;
  }

  function toHalfWidthKana(text) {
    halfKanaMap ||= buildHalfKanaMap();
    return Array.from(text, ch => halfKanaMap.get(ch) ?? ch).join('');
  }

  function hiraganaToKatakana(text) {
    return text.replace(/[ぁ-ゖゝゞ]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 0x60));
  }

  function katakanaToHiragana(text) {
    return text.replace(/[ァ-ヶヽヾ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  }

  const WIDTH_CONVERSIONS = [
    ['half-ascii', '全角英数記号 → 半角', toHalfWidthAscii],
    ['full-ascii', '半角英数記号 → 全角', toFullWidthAscii],
    ['full-kana', '半角カナ → 全角カナ', toFullWidthKana],
    ['half-kana', '全角カナ → 半角カナ', toHalfWidthKana],
    ['katakana', 'ひらがな → カタカナ', hiraganaToKatakana],
    ['hiragana', 'カタカナ → ひらがな', katakanaToHiragana]
  ];

  function graphemes(text) {
    if (typeof Intl.Segmenter !== 'function') return Array.from(text);
    return Array.from(new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(text), s => s.segment);
  }

  // sjisBytes: Shift_JISのバイト数を返す関数（任意）。表せない文字があればnullを返す。
  function countText(text, { sjisBytes } = {}) {
    const codePoints = Array.from(text);
    const lines = text === '' ? 0 : text.split(/\r\n|\r|\n/).length;
    let words = 0;
    if (typeof Intl.Segmenter === 'function') {
      for (const segment of new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)) {
        if (segment.isWordLike) words++;
      }
    } else {
      words = (text.match(/\S+/g) || []).length;
    }
    // 空白の除外と全角・半角の判定は、見た目の1文字（書記素）単位で行う。
    const clusters = graphemes(text);
    const visible = clusters.filter(cluster => !/^\s+$/u.test(cluster));
    const isHalfWidth = cluster => /^[\x00-\x7f｡-ﾟ]+$/.test(cluster);
    return {
      graphemes: clusters.length,
      codePoints: codePoints.length,
      utf16Units: text.length,
      utf8Bytes: new TextEncoder().encode(text).length,
      sjisBytes: sjisBytes ? sjisBytes(text) : null,
      withoutWhitespace: visible.length,
      lines,
      words,
      surrogatePairs: codePoints.filter(ch => ch.length === 2).length,
      fullWidth: visible.filter(cluster => !isHalfWidth(cluster)).length,
      halfWidth: visible.filter(isHalfWidth).length
    };
  }

  return {
    splitWords, convertCase, CASE_STYLES, WIDTH_CONVERSIONS,
    toHalfWidthAscii, toFullWidthAscii, toFullWidthKana, toHalfWidthKana, hiraganaToKatakana, katakanaToHiragana,
    graphemes, countText
  };
});
