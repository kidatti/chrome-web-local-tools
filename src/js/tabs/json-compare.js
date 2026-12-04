document.addEventListener('DOMContentLoaded', function() {
  const left = document.getElementById('json-compare-left');
  const right = document.getElementById('json-compare-right');
  const result = document.getElementById('json-compare-result');
  const status = document.getElementById('json-compare-status');
  const copy = document.getElementById('copy-json-compare');
  const pointer = document.getElementById('json-pointer');
  const pointerSource = document.getElementById('json-pointer-source');
  const pointerResult = document.getElementById('json-pointer-result');
  const pointerStatus = document.getElementById('json-pointer-status');
  const pointerCopy = document.getElementById('copy-json-pointer');
  const labels = { added: '追加', removed: '削除', changed: '変更' };
  const format = value => value === undefined ? '（なし）' : JSON.stringify(value);
  let report = '';

  function parse(input, label) {
    if (!input.value.trim()) throw new Error(`${label}を入力してください`);
    if (input.value.length > 1000000) throw new Error(`${label}は1,000,000文字以内にしてください`);
    try {
      return JSON.parse(input.value);
    } catch (error) {
      throw new Error(`${label}: ${error.message}`);
    }
  }

  function clearExtraction() {
    pointerResult.value = '';
    pointerStatus.textContent = '';
    pointerCopy.disabled = true;
  }

  [left, right].forEach(input => input.addEventListener('input', () => {
    result.replaceChildren();
    status.textContent = '';
    copy.disabled = true;
    report = '';
    clearExtraction();
  }));

  document.getElementById('json-compare-run').addEventListener('click', () => {
    result.replaceChildren();
    copy.disabled = true;
    report = '';
    try {
      const differences = JsonCompareTools.compare(parse(left, '変更前のJSON'), parse(right, '変更後のJSON'));
      if (!differences.length) {
        report = '差分はありません（オブジェクトのキー順序は無視）';
        status.textContent = report;
      } else {
        const counts = { added: 0, removed: 0, changed: 0 };
        const table = document.createElement('table');
        table.className = 'comparison-table';
        const head = table.createTHead().insertRow();
        for (const label of ['種類', 'パス（JSON Pointer）', '変更前', '変更後']) {
          const cell = document.createElement('th');
          cell.scope = 'col';
          cell.textContent = label;
          head.append(cell);
        }
        const body = table.createTBody();
        const lines = [];
        for (const difference of differences) {
          counts[difference.type]++;
          const values = [labels[difference.type], difference.path || '（ルート）', format(difference.before), format(difference.after)];
          const row = body.insertRow();
          row.className = `comparison-${difference.type}`;
          values.forEach(value => { row.insertCell().textContent = value; });
          lines.push(`${values[0]} ${values[1]}: ${values[2]} → ${values[3]}`);
        }
        status.textContent = `差分 ${differences.length}件（追加 ${counts.added} / 削除 ${counts.removed} / 変更 ${counts.changed}）`;
        result.replaceChildren(table);
        report = [status.textContent, ...lines].join('\n');
      }
      copy.disabled = false;
    } catch (error) {
      status.textContent = `エラー: ${error.message}`;
    }
  });

  copy.addEventListener('click', event => copyToClipboard(report, event.currentTarget));
  pointer.addEventListener('input', clearExtraction);
  pointerSource.addEventListener('change', clearExtraction);
  document.getElementById('json-pointer-run').addEventListener('click', () => {
    clearExtraction();
    try {
      const source = pointerSource.value === 'left' ? left : right;
      const label = pointerSource.value === 'left' ? '変更前のJSON' : '変更後のJSON';
      const value = JsonCompareTools.extract(parse(source, label), pointer.value);
      pointerResult.value = JSON.stringify(value, null, 2);
      pointerStatus.textContent = '抽出しました';
      pointerCopy.disabled = false;
    } catch (error) {
      pointerStatus.textContent = `エラー: ${error.message}`;
    }
  });
  pointerCopy.addEventListener('click', event => copyToClipboard(pointerResult.value, event.currentTarget));
});
