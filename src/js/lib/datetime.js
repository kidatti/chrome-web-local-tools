(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DateTools = api;
})(globalThis, function() {
  // タイムゾーンを指定した日時の表示・変換。Intl APIだけで処理する。
  const MAX_MS = 8.64e15;
  const formatters = new Map();

  function timeZones() {
    const zones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
    return zones.includes('UTC') ? zones : ['UTC', ...zones];
  }

  function localTimeZone() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  }

  function checkTimeZone(timeZone) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone });
    } catch {
      throw new Error(`タイムゾーンが正しくありません: ${timeZone}`);
    }
  }

  function checkRange(ms) {
    if (!Number.isFinite(ms) || Math.abs(ms) > MAX_MS) throw new Error('日時が表現できる範囲を超えています');
  }

  function partsInZone(ms, timeZone) {
    let formatter = formatters.get(timeZone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat('en-US', {
        timeZone, hourCycle: 'h23', era: 'short',
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short'
      });
      formatters.set(timeZone, formatter);
    }
    const parts = {};
    for (const { type, value } of formatter.formatToParts(new Date(ms))) parts[type] = value;
    let year = Number(parts.year);
    if (parts.era === 'BC' || parts.era === 'B') year = 1 - year;
    const millisecond = ((ms % 1000) + 1000) % 1000;
    return {
      year, month: Number(parts.month), day: Number(parts.day),
      hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second),
      millisecond, weekday: parts.weekday
    };
  }

  // 指定タイムゾーンのUTCからのずれ（分）。
  function offsetMinutes(ms, timeZone) {
    const p = partsInZone(ms, timeZone);
    const asUtc = utc(p.year, p.month, p.day, p.hour, p.minute, p.second, p.millisecond);
    return Math.round((asUtc - ms) / 60000);
  }

  function utc(year, month, day, hour, minute, second, millisecond) {
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    date.setUTCHours(hour, minute, second, millisecond);
    return date.getTime();
  }

  const pad = (value, length = 2) => String(Math.abs(value)).padStart(length, '0');

  function formatYear(year) {
    if (year >= 0 && year <= 9999) return pad(year, 4);
    return (year < 0 ? '-' : '+') + pad(year, 6);
  }

  function formatOffset(minutes, separator = ':') {
    const sign = minutes < 0 ? '-' : '+';
    return `${sign}${pad(Math.floor(Math.abs(minutes) / 60))}${separator}${pad(Math.abs(minutes) % 60)}`;
  }

  function format(ms, timeZone) {
    checkRange(ms);
    checkTimeZone(timeZone);
    const p = partsInZone(ms, timeZone);
    const offset = offsetMinutes(ms, timeZone);
    const date = `${formatYear(p.year)}-${pad(p.month)}-${pad(p.day)}`;
    const time = `${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
    const iso = `${date}T${time}.${pad(p.millisecond, 3)}${offset === 0 ? 'Z' : formatOffset(offset)}`;
    const monthName = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p.month - 1];
    const rfc2822 = `${p.weekday}, ${pad(p.day)} ${monthName} ${formatYear(p.year)} ${time} ${formatOffset(offset, '')}`;
    const weekdayJa = { Sun: '日', Mon: '月', Tue: '火', Wed: '水', Thu: '木', Fri: '金', Sat: '土' }[p.weekday];
    return {
      display: `${date} (${weekdayJa}) ${time}.${pad(p.millisecond, 3)} ${timeZone} (UTC${formatOffset(offset)})`,
      iso, rfc2822, offset: formatOffset(offset)
    };
  }

  // 入力: 整数・小数のタイムスタンプ。unit が auto のときは整数部の桁数で単位を推定する。
  function parseTimestamp(text, unit = 'auto') {
    const value = text.trim().replace(/[_,\s]/g, '');
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(value)) throw new Error('タイムスタンプは数値で入力してください');
    const digits = value.replace(/^[+-]/, '').split('.')[0].replace(/^0+/, '').length;
    let resolved = unit;
    if (unit === 'auto') {
      resolved = digits <= 11 ? 'seconds' : digits <= 14 ? 'milliseconds' : digits <= 17 ? 'microseconds' : 'nanoseconds';
    }
    const scale = { seconds: 1000, milliseconds: 1, microseconds: 0.001, nanoseconds: 0.000001 }[resolved];
    if (scale === undefined) throw new Error(`未対応の単位です: ${unit}`);
    const ms = Math.floor(Number(value) * scale);
    checkRange(ms);
    return { milliseconds: ms, unit: resolved };
  }

  // 指定タイムゾーンの壁時計の日時をUNIXミリ秒にする。夏時間の切り替え時も近い時刻に解決する。
  function zonedToEpoch(year, month, day, hour, minute, second, millisecond, timeZone) {
    checkTimeZone(timeZone);
    const wall = utc(year, month, day, hour, minute, second, millisecond);
    checkRange(wall);
    let guess = wall - offsetMinutes(wall, timeZone) * 60000;
    guess = wall - offsetMinutes(guess, timeZone) * 60000;
    return guess;
  }

  function parseDateTimeInput(dateText, timeText, timeZone) {
    const date = /^(-?\d{4,6})-(\d{2})-(\d{2})$/.exec(dateText);
    if (!date) throw new Error('日付を入力してください');
    const time = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(timeText || '00:00');
    if (!time) throw new Error('時刻の形式が正しくありません');
    const values = [Number(date[1]), Number(date[2]), Number(date[3]), Number(time[1]), Number(time[2]), Number(time[3] || 0), Number((time[4] || '0').padEnd(3, '0'))];
    if (values[1] < 1 || values[1] > 12 || values[2] < 1 || values[2] > 31 || values[3] > 23 || values[4] > 59 || values[5] > 59) {
      throw new Error('日時の値が範囲外です');
    }
    return zonedToEpoch(...values, timeZone);
  }

  // 「3分前」「2日後」のような相対表記。
  function relative(ms, now = Date.now(), locale = 'ja') {
    const diff = ms - now;
    const abs = Math.abs(diff);
    const units = [
      ['year', 365.2425 * 86400000], ['month', 30.436875 * 86400000], ['week', 7 * 86400000],
      ['day', 86400000], ['hour', 3600000], ['minute', 60000], ['second', 1000]
    ];
    const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    for (const [unit, size] of units) {
      if (abs >= size || unit === 'second') return formatter.format(Math.round(diff / size), unit);
    }
  }

  return { timeZones, localTimeZone, format, parseTimestamp, parseDateTimeInput, zonedToEpoch, offsetMinutes, relative };
});
