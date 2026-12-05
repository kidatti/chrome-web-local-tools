// テキスト入力欄へのファイルのドラッグ＆ドロップ（UTF-8のテキストファイル）
document.addEventListener('DOMContentLoaded', function() {
  const targets = [
    'input-text', 'json-input', 'json-compare-left', 'json-compare-right', 'regex-text',
    'text-left', 'text-right', 'char-count-input', 'case-input', 'jwt-input', 'string-input'
  ];
  for (const id of targets) enableFileDrop(document.getElementById(id));

  // 文字コード変換は、任意の文字コードのファイルをバイト列（16進数）として読み込む。
  const charsetInput = document.getElementById('charset-input');
  const charsetMode = document.getElementById('charset-input-mode');
  enableFileDrop(charsetInput, {
    read: 'buffer',
    onLoad: bytes => {
      if (bytes.length > 1024 * 1024) throw new Error('文字コード変換で読み込めるファイルは1MBまでです');
      charsetMode.value = 'hex';
      charsetMode.dispatchEvent(new Event('change', { bubbles: true }));
      charsetInput.value = ByteTools.toHex(bytes, ' ');
      charsetInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });

  // Markdown/CSVの入力欄は画面を開いたときに作られるため、作られた後に設定する。
  const container = document.getElementById('markdown-csv-content');
  if (container) {
    const observer = new MutationObserver(() => {
      for (const id of ['csv-input', 'markdown-input']) {
        const element = document.getElementById(id);
        if (element && !element.dataset.fileDrop) {
          element.dataset.fileDrop = 'true';
          enableFileDrop(element);
        }
      }
    });
    observer.observe(container, { childList: true, subtree: true });
  }
});
