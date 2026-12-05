(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BaseTools = api;
})(globalThis, function() {
  // BigIntによる任意桁数の基数変換（2〜36進数）。
  const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
  const PREFIXES = { '0x': 16, '0o': 8, '0b': 2 };
  const MAX_DIGITS = 10000;

  function checkBase(base) {
    if (!Number.isInteger(base) || base < 2 || base > 36) throw new Error('基数は2〜36の整数で指定してください');
  }

  // base が 'auto' のときは 0x / 0o / 0b の接頭辞から判断し、なければ10進数とする。
  function parse(text, base = 'auto') {
    let value = text.trim().replace(/[\s_,]/g, '').toLowerCase();
    let negative = false;
    if (value.startsWith('-') || value.startsWith('+')) {
      negative = value[0] === '-';
      value = value.slice(1);
    }
    let resolved = base;
    const prefix = PREFIXES[value.slice(0, 2)];
    if (prefix && (base === 'auto' || base === prefix)) {
      resolved = prefix;
      value = value.slice(2);
    } else if (base === 'auto') {
      resolved = 10;
    }
    checkBase(resolved);
    if (value === '') throw new Error('数値を入力してください');
    if (value.length > MAX_DIGITS) throw new Error(`桁数は${MAX_DIGITS.toLocaleString()}桁以内にしてください`);
    const bigBase = BigInt(resolved);
    let result = 0n;
    for (const ch of value) {
      const digit = DIGITS.indexOf(ch);
      if (digit < 0 || digit >= resolved) throw new Error(`「${ch}」は${resolved}進数の数字ではありません`);
      result = result * bigBase + BigInt(digit);
    }
    return { value: negative ? -result : result, base: resolved };
  }

  function format(value, base, { uppercase = false, groupSize = 0 } = {}) {
    checkBase(base);
    const negative = value < 0n;
    let digits = (negative ? -value : value).toString(base);
    if (uppercase) digits = digits.toUpperCase();
    if (groupSize > 0) {
      const head = digits.length % groupSize;
      const groups = head ? [digits.slice(0, head)] : [];
      for (let i = head; i < digits.length; i += groupSize) groups.push(digits.slice(i, i + groupSize));
      digits = groups.join(' ');
    }
    return (negative ? '-' : '') + digits;
  }

  // 2の補数表現（bitsビット）。負の数をビット列で確認するときに使う。
  function twosComplement(value, bits) {
    if (!Number.isInteger(bits) || bits < 1 || bits > 4096) throw new Error('ビット数が正しくありません');
    const min = -(1n << BigInt(bits - 1));
    const max = (1n << BigInt(bits)) - 1n;
    if (value < min || value > max) return null;
    return BigInt.asUintN(bits, value);
  }

  return { parse, format, twosComplement };
});
