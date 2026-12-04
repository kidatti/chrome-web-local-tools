(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RandomTools = api;
})(globalThis, function() {
  const TWO_POW_32 = 0x100000000;
  const TWO_POW_53 = 2 ** 53;
  const MAX_LENGTH = 1024;

  // 0以上n未満の一様な整数。剰余による偏りを避けるため、端数の範囲に入った値は捨てて引き直す。
  function randomBelow(n, getRandomValues = values => crypto.getRandomValues(values)) {
    if (!Number.isSafeInteger(n) || n < 1 || n > TWO_POW_53) {
      throw new Error('範囲は1以上2^53以下の整数で指定してください');
    }
    if (n === 1) return 0;
    const buffer = new Uint32Array(2);
    if (n <= TWO_POW_32) {
      const limit = TWO_POW_32 - (TWO_POW_32 % n);
      for (;;) {
        getRandomValues(buffer);
        if (buffer[0] < limit) return buffer[0] % n;
      }
    }
    // 2^32を超える範囲は53ビットの値を組み立てて同じ方法で引く。
    const limit = TWO_POW_53 - (TWO_POW_53 % n);
    for (;;) {
      getRandomValues(buffer);
      const value = (buffer[0] & 0x1fffff) * TWO_POW_32 + buffer[1];
      if (value < limit) return value % n;
    }
  }

  function randomInt(min, max, getRandomValues) {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
      throw new Error(`最小値と最大値は±${Number.MAX_SAFE_INTEGER}以内の整数で指定してください`);
    }
    if (min > max) throw new Error('最小値は最大値以下である必要があります');
    const range = max - min + 1;
    if (!Number.isSafeInteger(range)) throw new Error('最小値と最大値の差が大きすぎます');
    return min + randomBelow(range, getRandomValues);
  }

  // sets: 文字種ごとの文字列。requireEach が true なら各文字種を最低1文字含める。
  function randomString(length, sets, { requireEach = false, getRandomValues } = {}) {
    if (!Number.isInteger(length) || length < 1 || length > MAX_LENGTH) {
      throw new Error(`長さは1〜${MAX_LENGTH}の整数で指定してください`);
    }
    const groups = sets.map(set => Array.from(set)).filter(group => group.length > 0);
    if (groups.length === 0) throw new Error('少なくとも1種類の文字を選択してください');
    if (requireEach && length < groups.length) {
      throw new Error(`全ての文字種を含めるには長さを${groups.length}以上にしてください`);
    }
    const all = groups.flat();
    const chars = [];
    if (requireEach) {
      for (const group of groups) chars.push(group[randomBelow(group.length, getRandomValues)]);
    }
    while (chars.length < length) chars.push(all[randomBelow(all.length, getRandomValues)]);
    // 必須文字の位置が先頭に偏らないよう、Fisher-Yatesで並べ替える。
    if (requireEach) {
      for (let i = chars.length - 1; i > 0; i--) {
        const j = randomBelow(i + 1, getRandomValues);
        [chars[i], chars[j]] = [chars[j], chars[i]];
      }
    }
    return chars.join('');
  }

  return { randomBelow, randomInt, randomString, MAX_LENGTH };
});
