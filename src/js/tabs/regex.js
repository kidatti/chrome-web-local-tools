document.addEventListener('DOMContentLoaded', function() {
  const pattern = document.getElementById('regex-pattern');
  const flags = document.getElementById('regex-flags');
  const text = document.getElementById('regex-text');
  const replacement = document.getElementById('regex-replacement');
  const status = document.getElementById('regex-status');
  const preview = document.getElementById('regex-preview');
  const matchesOutput = document.getElementById('regex-matches');
  const result = document.getElementById('regex-result');
  let worker;
  let timeout;

  function stopWorker() {
    if (worker) worker.terminate();
    worker = null;
    clearTimeout(timeout);
  }

  function clearResults() {
    stopWorker();
    preview.replaceChildren();
    matchesOutput.value = '';
    result.value = '';
    status.textContent = '';
  }

  [pattern, flags, text, replacement].forEach(input => input.addEventListener('input', clearResults));
  document.getElementById('regex-run').addEventListener('click', () => {
    clearResults();
    const source = text.value;
    status.textContent = '計算中…';
    try {
      worker = new Worker(chrome.runtime.getURL('js/workers/regex.js'));
      // バックトラックの多い式でも画面を止めず、中断できるようにする。
      timeout = setTimeout(() => {
        stopWorker();
        status.textContent = 'エラー: 処理が2秒を超えたため中断しました。正規表現や入力を絞ってください';
      }, 2000);
      worker.onerror = () => {
        stopWorker();
        status.textContent = 'エラー: 正規表現の処理を実行できませんでした';
      };
      worker.onmessage = event => {
        stopWorker();
        if (!event.data.success) {
          status.textContent = `エラー: ${event.data.error}`;
          return;
        }
        const { matches, replaced } = event.data.data;
        status.textContent = `${matches.length}件一致しました`;
        matchesOutput.value = JSON.stringify(matches, null, 2);
        result.value = replaced;
        const fragment = document.createDocumentFragment();
        let offset = 0;
        for (const match of matches) {
          fragment.append(document.createTextNode(source.slice(offset, match.index)));
          const mark = document.createElement('mark');
          mark.className = 'regex-match';
          mark.textContent = match.text || '∅';
          mark.title = `位置: ${match.index}`;
          fragment.append(mark);
          offset = match.index + match.text.length;
        }
        fragment.append(document.createTextNode(source.slice(offset)));
        preview.replaceChildren(fragment);
      };
      worker.postMessage({ pattern: pattern.value, flags: flags.value, text: source, replacement: replacement.value });
    } catch (error) {
      stopWorker();
      status.textContent = `エラー: ${error.message}`;
    }
  });

  document.getElementById('copy-regex-matches').addEventListener('click', event => {
    copyToClipboard(matchesOutput.value, event.currentTarget);
  });
  document.getElementById('copy-regex-result').addEventListener('click', event => {
    copyToClipboard(result.value, event.currentTarget);
  });
  window.addEventListener('pagehide', stopWorker);
});
