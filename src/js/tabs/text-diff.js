// Text Diffタブの機能
document.addEventListener('DOMContentLoaded', function() {
  const textLeft = document.getElementById('text-left');
  const textRight = document.getElementById('text-right');
  const diffResult = document.getElementById('diff-result');
  const diffButton = document.getElementById('diff-execute');
  const copyDiffButton = document.getElementById('copy-diff');
  const TIMEOUT_MS = 5000;
  const MAX_RENDER_LINES = 20000;
  let worker;
  let timeout;
  let diffText = '';

  function stopWorker() {
    if (worker) worker.terminate();
    worker = null;
    clearTimeout(timeout);
  }

  function setMessage(text) {
    if (!text) {
      diffResult.replaceChildren();
      return;
    }
    const p = document.createElement('p');
    p.className = 'diff-message';
    p.textContent = text;
    diffResult.replaceChildren(p);
  }

  // 差分は別スレッドで計算し、大きな入力でも画面を止めない。
  function calculateDiff() {
    stopWorker();
    diffText = '';
    showToolMessage(diffButton, '');
    const leftText = textLeft.value;
    const rightText = textRight.value;

    if (!leftText && !rightText) {
      setMessage('テキストを入力してください');
      return;
    }

    setMessage('計算中…');
    try {
      worker = new Worker(chrome.runtime.getURL('js/workers/text-diff.js'));
      timeout = setTimeout(() => {
        stopWorker();
        setMessage('');
        showToolMessage(diffButton, `エラー: 差分の計算が${TIMEOUT_MS / 1000}秒を超えたため中断しました。違いの多い部分を分けて比較してください`);
      }, TIMEOUT_MS);
      worker.onerror = () => {
        stopWorker();
        setMessage('');
        showToolMessage(diffButton, 'エラー: 差分の計算を実行できませんでした');
      };
      worker.onmessage = event => {
        stopWorker();
        if (!event.data.success) {
          setMessage('');
          showToolMessage(diffButton, `エラー: ${event.data.error}`);
          return;
        }
        diffText = event.data.data.text;
        displayDiff(event.data.data);
      };
      worker.postMessage({ left: leftText, right: rightText });
    } catch (error) {
      stopWorker();
      setMessage('');
      showToolMessage(diffButton, `エラー: ${error.message}`);
    }
  }

  function displayDiff({ lines, stats }) {
    const container = document.createElement('div');
    container.className = 'diff-container';
    const marks = { equal: '', removed: '- ', added: '+ ' };
    for (const item of lines.slice(0, MAX_RENDER_LINES)) {
      const row = document.createElement('div');
      row.className = `diff-line diff-${item.type}`;
      const left = document.createElement('span');
      left.className = 'line-number left-line-num';
      left.textContent = item.left ?? '-';
      const right = document.createElement('span');
      right.className = 'line-number right-line-num';
      right.textContent = item.right ?? '-';
      const content = document.createElement('span');
      content.className = 'diff-content';
      content.textContent = marks[item.type] + item.text;
      row.append(left, right, content);
      container.append(row);
    }
    diffResult.replaceChildren(container);
    let summary = `一致 ${stats.equal}行 / 削除 ${stats.removed}行 / 追加 ${stats.added}行`;
    if (lines.length > MAX_RENDER_LINES) {
      summary += `\n表示は先頭${MAX_RENDER_LINES.toLocaleString()}行までです。全体は「結果をコピー」で取得できます`;
    }
    showToolMessage(diffButton, summary, 'info');
  }

  diffButton.addEventListener('click', calculateDiff);

  copyDiffButton.addEventListener('click', (event) => {
    if (!diffText) {
      showToolMessage(copyDiffButton, '差分結果がありません');
      return;
    }
    showToolMessage(copyDiffButton, '');
    copyToClipboard(diffText, event.currentTarget);
  });

  // 入力が止まってから自動で再計算する。
  let diffTimeout;
  function scheduleUpdate() {
    clearTimeout(diffTimeout);
    diffTimeout = setTimeout(calculateDiff, 500);
  }

  textLeft.addEventListener('input', scheduleUpdate);
  textRight.addEventListener('input', scheduleUpdate);
  window.addEventListener('pagehide', stopWorker);
});
