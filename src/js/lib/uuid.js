(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.UuidTools = api;
})(globalThis, function() {
  const hex = (value, length) => value.toString(16).padStart(length, '0');

  function generateV4() {
    return crypto.randomUUID();
  }

  // RFC 9562 §5.1: Gregorian epoch、100ns単位、60bit timestamp。
  function createV1Generator() {
    const random = crypto.getRandomValues(new Uint8Array(8));
    random[0] |= 1; // MACアドレスの代わりにランダムなmulticast node IDを使う。
    const node = Array.from(random.slice(0, 6), byte => hex(byte, 2)).join('');
    let clockSequence = ((random[6] << 8) | random[7]) & 0x3fff;
    let lastMillis = null;
    let ticks = 0;

    return function generateV1(milliseconds = Date.now()) {
      if (!Number.isSafeInteger(milliseconds)) throw new Error('日時が不正です');
      if (lastMillis !== null && milliseconds < lastMillis) {
        clockSequence = (clockSequence + 1) & 0x3fff;
      }
      ticks = milliseconds === lastMillis ? ticks + 1 : 0;
      if (ticks >= 10000) throw new Error('同一ミリ秒の生成上限を超えました。再度生成してください');
      const timestamp = BigInt(milliseconds) * 10000n + 122192928000000000n + BigInt(ticks);
      if (timestamp < 0n || timestamp >= (1n << 60n)) throw new Error('日時がUUID v1の範囲外です');
      lastMillis = milliseconds;
      const low = hex(timestamp & 0xffffffffn, 8);
      const mid = hex((timestamp >> 32n) & 0xffffn, 4);
      const high = hex(((timestamp >> 48n) & 0xfffn) | 0x1000n, 4);
      return `${low}-${mid}-${high}-${hex(clockSequence | 0x8000, 4)}-${node}`;
    };
  }

  function generateBatch(version, format, count, generateV1) {
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      throw new Error('生成数は1〜100の整数を入力してください');
    }
    if (!['v1', 'v4'].includes(version)) throw new Error('未対応のUUIDバージョンです');
    if (!['standard', 'no-dash', 'braces'].includes(format)) throw new Error('未対応の形式です');
    return Array.from({ length: count }, () => {
      let uuid = version === 'v4' ? generateV4() : generateV1();
      if (format === 'no-dash') uuid = uuid.replace(/-/g, '');
      if (format === 'braces') uuid = `{${uuid}}`;
      return uuid;
    });
  }

  return { generateV4, createV1Generator, generateBatch };
});
