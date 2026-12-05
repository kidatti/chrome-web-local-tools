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

  // RFC 9562 §5.7: 先頭48ビットがUNIXミリ秒。同一ミリ秒内は rand_a を12ビットのカウンタとして使い、生成順に並ぶようにする。
  function createV7Generator() {
    let lastMillis = -1;
    let counter = 0;

    return function generateV7(milliseconds = Date.now()) {
      if (!Number.isSafeInteger(milliseconds) || milliseconds < 0 || milliseconds >= 2 ** 48) {
        throw new Error('日時がUUID v7の範囲外です');
      }
      const random = crypto.getRandomValues(new Uint8Array(10));
      if (milliseconds > lastMillis) {
        // カウンタの初期値は上位を0にして、同一ミリ秒で多く生成しても溢れにくくする。
        counter = ((random[0] & 0x07) << 8) | random[1];
        lastMillis = milliseconds;
      } else {
        // 時計が戻った場合も直前の時刻を使い、順序を保つ。
        counter++;
        if (counter > 0xfff) {
          lastMillis++;
          counter = 0;
        }
      }
      const time = hex(lastMillis, 12);
      const randB = Array.from(random.slice(2), byte => hex(byte, 2)).join('');
      const variant = hex((parseInt(randB.slice(0, 2), 16) & 0x3f) | 0x80, 2);
      return `${time.slice(0, 8)}-${time.slice(8)}-7${hex(counter, 3)}-${variant}${randB.slice(2, 4)}-${randB.slice(4, 16)}`;
    };
  }

  // UUIDから日時を取り出す（v1 / v7）。それ以外のバージョンはnull。
  function extractTime(uuid) {
    const clean = uuid.trim().replace(/[{}]/g, '').replace(/-/g, '').toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(clean)) throw new Error('UUIDの形式が正しくありません');
    const version = parseInt(clean[12], 16);
    if (version === 7) return { version, milliseconds: parseInt(clean.slice(0, 12), 16) };
    if (version === 1) {
      const timestamp = BigInt(`0x${clean.slice(13, 16)}${clean.slice(8, 12)}${clean.slice(0, 8)}`);
      return { version, milliseconds: Number((timestamp - 122192928000000000n) / 10000n) };
    }
    return { version, milliseconds: null };
  }

  function generateBatch(version, format, count, generateV1, generateV7 = createV7Generator()) {
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      throw new Error('生成数は1〜100の整数を入力してください');
    }
    if (!['v1', 'v4', 'v7'].includes(version)) throw new Error('未対応のUUIDバージョンです');
    if (!['standard', 'no-dash', 'braces'].includes(format)) throw new Error('未対応の形式です');
    return Array.from({ length: count }, () => {
      let uuid = version === 'v4' ? generateV4() : version === 'v7' ? generateV7() : generateV1();
      if (format === 'no-dash') uuid = uuid.replace(/-/g, '');
      if (format === 'braces') uuid = `{${uuid}}`;
      return uuid;
    });
  }

  return { generateV4, createV1Generator, createV7Generator, extractTime, generateBatch };
});
