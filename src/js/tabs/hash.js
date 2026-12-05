/**
 * ハッシュ生成機能（SHA / HMAC / PBKDF2、テキスト・ファイル）
 */
function initHashTab() {
  const contentElement = document.getElementById('hash-content');
  if (!contentElement) return;
  contentElement.innerHTML = `
    <h2>ハッシュ生成</h2>

    <div class="inline-options">
      <div class="form-group">
        <label for="hash-mode">方式:</label>
        <select id="hash-mode">
          <option value="digest">ハッシュ（SHA）</option>
          <option value="hmac">HMAC</option>
          <option value="pbkdf2">PBKDF2（パスワードからの鍵導出）</option>
        </select>
      </div>
      <div class="form-group">
        <label for="hash-algorithm">アルゴリズム:</label>
        <select id="hash-algorithm">
          <option value="SHA-1">SHA-1</option>
          <option value="SHA-256" selected>SHA-256</option>
          <option value="SHA-384">SHA-384</option>
          <option value="SHA-512">SHA-512</option>
        </select>
      </div>
      <div class="form-group">
        <label for="hash-source">入力元:</label>
        <select id="hash-source">
          <option value="text">テキスト</option>
          <option value="file">ファイル</option>
        </select>
      </div>
    </div>

    <div class="form-group" id="hash-text-group">
      <label for="hash-input" id="hash-input-label">入力テキスト:</label>
      <textarea id="hash-input" rows="8" placeholder="ハッシュ化したいテキストを入力するか、ファイルをドロップしてください"></textarea>
      <div class="inline-options">
        <div class="form-group">
          <label for="hash-input-format">入力の形式:</label>
          <select id="hash-input-format">
            <option value="text">テキスト（UTF-8）</option>
            <option value="hex">16進数</option>
            <option value="base64">Base64</option>
          </select>
        </div>
      </div>
    </div>

    <div class="form-group" id="hash-file-group" hidden>
      <label for="hash-file">ファイル:</label>
      <input type="file" id="hash-file">
      <p class="tool-help" id="hash-file-info">ファイルを選択するか、ここにドロップしてください（200MBまで）。ファイルは送信されません。</p>
    </div>

    <div id="hash-hmac-group" hidden>
      <div class="inline-options">
        <div class="form-group">
          <label for="hash-key">HMACキー:</label>
          <input type="text" id="hash-key" placeholder="キーを入力してください" spellcheck="false" autocomplete="off">
        </div>
        <div class="form-group">
          <label for="hash-key-format">キーの形式:</label>
          <select id="hash-key-format">
            <option value="text">テキスト（UTF-8）</option>
            <option value="hex">16進数</option>
            <option value="base64">Base64</option>
          </select>
        </div>
      </div>
    </div>

    <div id="hash-pbkdf2-group" hidden>
      <div class="inline-options">
        <div class="form-group">
          <label for="hash-salt">ソルト:</label>
          <input type="text" id="hash-salt" placeholder="ソルトを入力してください" spellcheck="false" autocomplete="off">
        </div>
        <div class="form-group">
          <label for="hash-salt-format">ソルトの形式:</label>
          <select id="hash-salt-format">
            <option value="text">テキスト（UTF-8）</option>
            <option value="hex">16進数</option>
            <option value="base64">Base64</option>
          </select>
        </div>
        <div class="form-group">
          <label for="hash-iterations">反復回数:</label>
          <input type="number" id="hash-iterations" min="1" max="10000000" value="600000">
        </div>
        <div class="form-group">
          <label for="hash-bits">出力長（ビット）:</label>
          <input type="number" id="hash-bits" min="8" max="4096" step="8" value="256">
        </div>
      </div>
      <p class="tool-help">反復回数の目安（OWASP 2023）: SHA-256で600,000回、SHA-512で210,000回、SHA-1で1,300,000回。</p>
    </div>

    <button id="generate-hash" data-primary>ハッシュ生成</button>

    <div class="form-group">
      <label for="hash-result">結果（16進数）:</label>
      <textarea id="hash-result" rows="3" readonly></textarea>
      <button id="copy-hash" class="copy-button">16進数をコピー</button>
    </div>
    <div class="form-group">
      <label for="hash-result-base64">結果（Base64）:</label>
      <textarea id="hash-result-base64" rows="2" readonly></textarea>
      <button id="copy-hash-base64" class="copy-button">Base64をコピー</button>
    </div>
  `;

  const $ = id => document.getElementById(id);
  const mode = $('hash-mode');
  const algorithm = $('hash-algorithm');
  const source = $('hash-source');
  const input = $('hash-input');
  const inputFormat = $('hash-input-format');
  const fileInput = $('hash-file');
  const fileInfo = $('hash-file-info');
  const generateButton = $('generate-hash');
  const resultHex = $('hash-result');
  const resultBase64 = $('hash-result-base64');
  let fileBytes = null;
  let fileName = '';
  let runId = 0;

  function updateVisibility() {
    const isFile = source.value === 'file';
    $('hash-text-group').hidden = isFile;
    $('hash-file-group').hidden = !isFile;
    $('hash-hmac-group').hidden = mode.value !== 'hmac';
    $('hash-pbkdf2-group').hidden = mode.value !== 'pbkdf2';
    $('hash-input-label').textContent = mode.value === 'pbkdf2' ? 'パスワード:' : '入力テキスト:';
  }

  function clearResults() {
    resultHex.value = '';
    resultBase64.value = '';
  }

  async function generate({ quiet = false } = {}) {
    const id = ++runId;
    try {
      let data;
      if (source.value === 'file') {
        if (!fileBytes) {
          if (quiet) {
            clearResults();
            showToolMessage(generateButton, '');
            return;
          }
          throw new Error('ファイルを選択してください');
        }
        data = fileBytes;
      } else {
        if (!input.value) {
          if (quiet) {
            clearResults();
            showToolMessage(generateButton, '');
            return;
          }
          throw new Error(mode.value === 'pbkdf2' ? 'パスワードを入力してください' : '入力テキストを入力してください');
        }
        data = ByteTools.parseBytes(input.value, inputFormat.value);
      }
      const started = performance.now();
      let bytes;
      if (mode.value === 'hmac') {
        bytes = await HashTools.hmac(algorithm.value, ByteTools.parseBytes($('hash-key').value, $('hash-key-format').value), data);
      } else if (mode.value === 'pbkdf2') {
        const salt = ByteTools.parseBytes($('hash-salt').value, $('hash-salt-format').value);
        showToolMessage(generateButton, '計算中…', 'info');
        bytes = await HashTools.pbkdf2(algorithm.value, data, salt, Number($('hash-iterations').value), Number($('hash-bits').value));
      } else {
        bytes = await HashTools.digest(algorithm.value, data);
      }
      if (id !== runId) return;
      resultHex.value = ByteTools.toHex(bytes);
      resultBase64.value = ByteTools.toBase64(bytes);
      const target = source.value === 'file' ? `ファイル「${fileName}」（${data.length.toLocaleString()}バイト）` : `${data.length.toLocaleString()}バイト`;
      showToolMessage(generateButton, `${target}から計算しました（${Math.round(performance.now() - started)}ms）`, 'info');
    } catch (error) {
      if (id !== runId) return;
      clearResults();
      showToolMessage(generateButton, `エラー: ${error.message}`);
    }
  }

  function setFile(bytes, file) {
    fileBytes = bytes;
    fileName = file.name;
    fileInfo.textContent = `${file.name}（${bytes.length.toLocaleString()}バイト）`;
    source.value = 'file';
    updateVisibility();
    generate();
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    try {
      await loadFile(file, { read: 'buffer', onLoad: setFile });
    } catch (error) {
      showToolMessage(generateButton, `エラー: ${error.message}`);
    }
  });
  for (const target of [input, $('hash-file-group')]) {
    enableFileDrop(target, { read: 'buffer', onLoad: setFile, messageAnchor: generateButton });
  }

  generateButton.addEventListener('click', () => generate());
  [mode, source].forEach(element => element.addEventListener('change', updateVisibility));
  // PBKDF2は計算が重いため、ボタンを押したときだけ計算する。
  onInputSettled([input, inputFormat, algorithm, mode, source, $('hash-key'), $('hash-key-format')], () => {
    if (mode.value !== 'pbkdf2') generate({ quiet: true });
  });

  $('copy-hash').addEventListener('click', event => copyToClipboard(resultHex.value, event.currentTarget));
  $('copy-hash-base64').addEventListener('click', event => copyToClipboard(resultBase64.value, event.currentTarget));
  updateVisibility();
}

document.addEventListener('DOMContentLoaded', initHashTab);
