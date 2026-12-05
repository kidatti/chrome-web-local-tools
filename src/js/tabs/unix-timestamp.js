/**
 * UNIXタイムスタンプ変換機能（タイムゾーン指定・ISO 8601・RFC 2822・相対時間）
 */
function initUnixTimestampTab() {
  const contentElement = document.getElementById('datetime-content');
  if (!contentElement) return;
  contentElement.innerHTML = `
    <h2>UNIXタイムスタンプ</h2>

    <div class="form-group">
      <label for="timestamp-zone">タイムゾーン（表示と入力に使います）:</label>
      <select id="timestamp-zone"></select>
    </div>

    <div class="section">
      <h3>現在のタイムスタンプ</h3>
      <div id="current-timestamp-results" class="result-grid"></div>
      <button id="refresh-timestamp">更新</button>
    </div>

    <div class="section">
      <h3>タイムスタンプ → 日時</h3>
      <div class="inline-options">
        <div class="form-group">
          <label for="timestamp-input">UNIXタイムスタンプ:</label>
          <input type="text" id="timestamp-input" placeholder="例: 1700000000、1700000000123" spellcheck="false" autocomplete="off">
        </div>
        <div class="form-group">
          <label for="timestamp-unit">単位:</label>
          <select id="timestamp-unit">
            <option value="auto">自動判定（桁数から）</option>
            <option value="seconds">秒</option>
            <option value="milliseconds">ミリ秒</option>
            <option value="microseconds">マイクロ秒</option>
            <option value="nanoseconds">ナノ秒</option>
          </select>
        </div>
      </div>
      <button id="convert-timestamp">変換</button>
      <div id="timestamp-results" class="result-grid"></div>
    </div>

    <div class="section">
      <h3>日時 → タイムスタンプ</h3>
      <div class="inline-options">
        <div class="form-group">
          <label for="date-input">日付:</label>
          <input type="date" id="date-input">
        </div>
        <div class="form-group">
          <label for="time-input">時刻:</label>
          <input type="time" id="time-input" step="1">
        </div>
      </div>
      <button id="convert-date">変換</button>
      <div id="date-results" class="result-grid"></div>
    </div>

    <div class="section">
      <h3>日時文字列 → タイムスタンプ</h3>
      <div class="form-group">
        <label for="datetime-string-input">日時文字列（ISO 8601 / RFC 2822）:</label>
        <input type="text" id="datetime-string-input" placeholder="例: 2026-12-05T10:00:00+09:00、Sat, 05 Dec 2026 01:00:00 GMT" spellcheck="false" autocomplete="off">
        <p class="tool-help">タイムゾーンの指定がない日時は、上で選んだタイムゾーンの日時として扱います。</p>
      </div>
      <button id="convert-datetime-string">変換</button>
      <div id="datetime-string-results" class="result-grid"></div>
    </div>
  `;

  const $ = id => document.getElementById(id);
  const zone = $('timestamp-zone');
  const timestampInput = $('timestamp-input');
  const timestampUnit = $('timestamp-unit');
  const convertTimestampButton = $('convert-timestamp');
  const dateInput = $('date-input');
  const timeInput = $('time-input');
  const convertDateButton = $('convert-date');
  const stringInput = $('datetime-string-input');
  const convertStringButton = $('convert-datetime-string');
  const unitNames = { seconds: '秒', milliseconds: 'ミリ秒', microseconds: 'マイクロ秒', nanoseconds: 'ナノ秒' };

  const localZone = DateTools.localTimeZone();
  const fragment = document.createDocumentFragment();
  for (const name of DateTools.timeZones()) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name === localZone ? `${name}（この端末）` : name;
    fragment.append(option);
  }
  zone.append(fragment);
  zone.value = localZone;
  if (zone.value !== localZone) zone.value = 'UTC';

  // 日時の表示行。ms はUNIXミリ秒。
  function dateRows(ms, prefix) {
    const formatted = DateTools.format(ms, zone.value);
    const utc = DateTools.format(ms, 'UTC');
    return [
      { label: '日時', value: formatted.display, id: `${prefix}-display` },
      { label: 'ISO 8601', value: formatted.iso, id: `${prefix}-iso` },
      { label: 'ISO 8601（UTC）', value: utc.iso, id: `${prefix}-iso-utc` },
      { label: 'RFC 2822', value: formatted.rfc2822, id: `${prefix}-rfc2822` },
      { label: '相対時間', value: DateTools.relative(ms), id: `${prefix}-relative` }
    ];
  }

  function timestampRows(ms, prefix) {
    return [
      { label: 'UNIXタイムスタンプ（秒）', value: String(Math.floor(ms / 1000)), id: `${prefix}-seconds` },
      { label: 'UNIXタイムスタンプ（ミリ秒）', value: String(ms), id: `${prefix}-milliseconds` },
      { label: 'ISO 8601（UTC）', value: DateTools.format(ms, 'UTC').iso, id: `${prefix}-iso-utc` }
    ];
  }

  function updateCurrent() {
    const now = Date.now();
    renderResultRows($('current-timestamp-results'), [
      { label: '秒', value: String(Math.floor(now / 1000)), id: 'current-timestamp-seconds' },
      { label: 'ミリ秒', value: String(now), id: 'current-timestamp-milliseconds' },
      { label: '日時', value: DateTools.format(now, zone.value).display, id: 'current-timestamp-display' }
    ]);
  }

  function convertTimestamp({ quiet = false } = {}) {
    const results = $('timestamp-results');
    if (!timestampInput.value.trim()) {
      results.replaceChildren();
      showToolMessage(convertTimestampButton, quiet ? '' : 'タイムスタンプを入力してください');
      return;
    }
    try {
      const { milliseconds, unit } = DateTools.parseTimestamp(timestampInput.value, timestampUnit.value);
      renderResultRows(results, dateRows(milliseconds, 'timestamp'));
      showToolMessage(convertTimestampButton, timestampUnit.value === 'auto' ? `${unitNames[unit]}として変換しました` : '', 'info');
    } catch (error) {
      results.replaceChildren();
      showToolMessage(convertTimestampButton, `エラー: ${error.message}`);
    }
  }

  function convertDate({ quiet = false } = {}) {
    const results = $('date-results');
    if (!dateInput.value) {
      results.replaceChildren();
      showToolMessage(convertDateButton, quiet ? '' : '日付を入力してください');
      return;
    }
    try {
      const ms = DateTools.parseDateTimeInput(dateInput.value, timeInput.value, zone.value);
      renderResultRows(results, timestampRows(ms, 'date-timestamp'));
      showToolMessage(convertDateButton, `${zone.value} の日時として変換しました`, 'info');
    } catch (error) {
      results.replaceChildren();
      showToolMessage(convertDateButton, `エラー: ${error.message}`);
    }
  }

  function convertString({ quiet = false } = {}) {
    const results = $('datetime-string-results');
    const text = stringInput.value.trim();
    if (!text) {
      results.replaceChildren();
      showToolMessage(convertStringButton, quiet ? '' : '日時文字列を入力してください');
      return;
    }
    try {
      // タイムゾーンのないISO形式は、選択したタイムゾーンの壁時計として解釈する。
      const local = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?))?$/.exec(text);
      const ms = local ? DateTools.parseDateTimeInput(local[1], local[2] || '00:00', zone.value) : Date.parse(text);
      if (Number.isNaN(ms)) throw new Error('日時文字列として読み込めません');
      renderResultRows(results, [...timestampRows(ms, 'datetime-string'), ...dateRows(ms, 'datetime-string').slice(0, 1)]);
      showToolMessage(convertStringButton, '');
    } catch (error) {
      results.replaceChildren();
      showToolMessage(convertStringButton, `エラー: ${error.message}`);
    }
  }

  $('refresh-timestamp').addEventListener('click', updateCurrent);
  convertTimestampButton.addEventListener('click', () => convertTimestamp());
  convertDateButton.addEventListener('click', () => convertDate());
  convertStringButton.addEventListener('click', () => convertString());
  onInputSettled([timestampInput, timestampUnit], () => convertTimestamp({ quiet: true }));
  onInputSettled([dateInput, timeInput], () => convertDate({ quiet: true }));
  onInputSettled([stringInput], () => convertString({ quiet: true }));
  zone.addEventListener('change', () => {
    updateCurrent();
    convertTimestamp({ quiet: true });
    convertDate({ quiet: true });
    convertString({ quiet: true });
  });

  // 初期値は現在の日時（選択中のタイムゾーン）
  const now = DateTools.format(Date.now(), zone.value).iso;
  dateInput.value = now.slice(0, 10);
  timeInput.value = now.slice(11, 19);
  updateCurrent();
}

document.addEventListener('DOMContentLoaded', initUnixTimestampTab);
