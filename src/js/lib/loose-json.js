(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LooseJson = api;
})(globalThis, function() {
  // JavaScriptのオブジェクト表記に近い入力を、evalを使わずに読み込む（JSON5のサブセット）。
  // 対応: コメント、末尾カンマ、クォートなしのキー、シングルクォート文字列、
  //       16進数、先頭の+、先頭・末尾の小数点、Infinity / NaN、undefined（nullとして扱う）。
  const MAX_INPUT = 1000000;
  const MAX_DEPTH = 1000;
  const ESCAPES = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', 0: '\0', '\\': '\\', '/': '/', "'": "'", '"': '"' };

  class LooseJsonError extends Error {
    constructor(message, text, index) {
      const before = text.slice(0, index).split('\n');
      const line = before.length;
      const column = before[before.length - 1].length + 1;
      super(`${message}（${line}行${column}列目）`);
      this.name = 'LooseJsonError';
      this.line = line;
      this.column = column;
      this.index = index;
    }
  }

  function parse(text) {
    if (typeof text !== 'string') throw new TypeError('入力は文字列で指定してください');
    if (text.length > MAX_INPUT) throw new Error('入力は1,000,000文字以内にしてください');
    let pos = 0;
    let depth = 0;

    const fail = (message, at = pos) => { throw new LooseJsonError(message, text, at); };
    const describe = () => pos >= text.length ? '入力の終わり' : `「${String.fromCodePoint(text.codePointAt(pos))}」`;

    function skipSpace() {
      while (pos < text.length) {
        const ch = text[pos];
        if (ch === '/' && text[pos + 1] === '/') {
          while (pos < text.length && text[pos] !== '\n' && text[pos] !== '\r') pos++;
        } else if (ch === '/' && text[pos + 1] === '*') {
          const end = text.indexOf('*/', pos + 2);
          if (end < 0) fail('コメントが閉じられていません');
          pos = end + 2;
        } else if (/\s/.test(ch) || ch === '﻿') {
          pos++;
        } else {
          break;
        }
      }
    }

    function value() {
      skipSpace();
      const ch = text[pos];
      if (ch === '{') return object();
      if (ch === '[') return array();
      if (ch === '"' || ch === "'") return string();
      if (ch === '-' || ch === '+' || ch === '.' || (ch >= '0' && ch <= '9')) return number();
      if (ch !== undefined && isIdentifierStart(ch)) {
        const start = pos;
        const word = identifier();
        if (word === 'true') return true;
        if (word === 'false') return false;
        if (word === 'null' || word === 'undefined') return null;
        if (word === 'Infinity') return Infinity;
        if (word === 'NaN') return NaN;
        fail(`不明な値「${word}」です。文字列はクォートで囲んでください`, start);
      }
      fail(`${describe()}は値として読み込めません`);
    }

    function enter() {
      if (++depth > MAX_DEPTH) fail(`入れ子は${MAX_DEPTH}段以内にしてください`);
    }

    function object() {
      enter();
      pos++;
      const result = {};
      skipSpace();
      while (text[pos] !== '}') {
        if (pos >= text.length) fail('オブジェクトが閉じられていません');
        skipSpace();
        let key;
        const ch = text[pos];
        if (ch === '"' || ch === "'") key = string();
        else if (ch !== undefined && isIdentifierStart(ch)) key = identifier();
        else if (ch >= '0' && ch <= '9') key = String(number());
        else fail(`${describe()}はキーとして読み込めません`);
        skipSpace();
        if (text[pos] !== ':') fail(`キー「${key}」の後に「:」が必要です`);
        pos++;
        // __proto__ も通常のキーとして扱い、プロトタイプを書き換えない。
        Object.defineProperty(result, key, { value: value(), enumerable: true, writable: true, configurable: true });
        skipSpace();
        if (text[pos] === ',') {
          pos++;
          skipSpace();
        } else if (text[pos] !== '}') {
          fail(pos >= text.length ? 'オブジェクトが閉じられていません' : `${describe()}の前に「,」か「}」が必要です`);
        }
      }
      pos++;
      depth--;
      return result;
    }

    function array() {
      enter();
      pos++;
      const result = [];
      skipSpace();
      while (text[pos] !== ']') {
        if (pos >= text.length) fail('配列が閉じられていません');
        result.push(value());
        skipSpace();
        if (text[pos] === ',') {
          pos++;
          skipSpace();
        } else if (text[pos] !== ']') {
          fail(pos >= text.length ? '配列が閉じられていません' : `${describe()}の前に「,」か「]」が必要です`);
        }
      }
      pos++;
      depth--;
      return result;
    }

    function string() {
      const quote = text[pos];
      const start = pos;
      pos++;
      let result = '';
      while (pos < text.length) {
        const ch = text[pos];
        if (ch === quote) {
          pos++;
          return result;
        }
        if (ch === '\n' || ch === '\r') fail('文字列が行末で閉じられていません', start);
        if (ch !== '\\') {
          result += ch;
          pos++;
          continue;
        }
        const next = text[pos + 1];
        if (next === undefined) break;
        if (next === 'u') {
          const hex = text.slice(pos + 2, pos + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('\\u の後には16進数4桁が必要です');
          result += String.fromCharCode(parseInt(hex, 16));
          pos += 6;
        } else if (next === 'x') {
          const hex = text.slice(pos + 2, pos + 4);
          if (!/^[0-9a-fA-F]{2}$/.test(hex)) fail('\\x の後には16進数2桁が必要です');
          result += String.fromCharCode(parseInt(hex, 16));
          pos += 4;
        } else if (next === '\n' || next === '\r') {
          // 行末の \ は行の継続として扱う。
          pos += next === '\r' && text[pos + 2] === '\n' ? 3 : 2;
        } else {
          result += Object.prototype.hasOwnProperty.call(ESCAPES, next) ? ESCAPES[next] : next;
          pos += 2;
        }
      }
      fail('文字列が閉じられていません', start);
    }

    function number() {
      const start = pos;
      let sign = 1;
      if (text[pos] === '+' || text[pos] === '-') {
        if (text[pos] === '-') sign = -1;
        pos++;
      }
      if (text.startsWith('Infinity', pos)) {
        pos += 8;
        return sign * Infinity;
      }
      if (text.startsWith('NaN', pos)) {
        pos += 3;
        return NaN;
      }
      const hex = /^0[xX][0-9a-fA-F]+/.exec(text.slice(pos, pos + 64));
      if (hex) {
        pos += hex[0].length;
        return sign * parseInt(hex[0].slice(2), 16);
      }
      const match = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(text.slice(pos, pos + 400));
      if (!match) fail('数値の形式が正しくありません', start);
      pos += match[0].length;
      return sign * Number(match[0]);
    }

    function identifier() {
      const start = pos;
      while (pos < text.length && isIdentifierPart(text[pos])) pos++;
      return text.slice(start, pos);
    }

    const result = value();
    skipSpace();
    if (pos < text.length) fail(`値の後に余分な${describe()}があります`);
    return result;
  }

  function isIdentifierStart(ch) {
    return /[$_\p{ID_Start}]/u.test(ch);
  }

  function isIdentifierPart(ch) {
    return /[$_‌‍\p{ID_Continue}]/u.test(ch);
  }

  // JSONで表せない値（Infinity / NaN）が含まれていればそのパスを返す。
  function findNonFinite(value, path = '') {
    if (typeof value === 'number') return Number.isFinite(value) ? null : (path || '/');
    if (value && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        const found = findNonFinite(value[key], `${path}/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`);
        if (found) return found;
      }
    }
    return null;
  }

  return { parse, findNonFinite, LooseJsonError };
});
