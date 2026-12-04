/**
 * ランダム値生成機能
 */
function initRandomTab() {
  const contentElement = document.getElementById('random-content');
  if (!contentElement) {
    console.error('Random content element not found');
    return;
  }
  // タブのHTMLを設定
  contentElement.innerHTML = `
    <h2>ランダム値生成</h2>
    
    <div class="section">
      <h3>ランダム文字列</h3>
      <div class="form-group">
        <label for="random-length">長さ:</label>
        <input type="number" id="random-length" min="1" max="1024" value="16">
      </div>
      
      <div class="form-group">
        <label>使用する文字:</label>
        <div class="checkbox-group">
          <label><input type="checkbox" id="use-uppercase" checked> 大文字 (A-Z)</label>
          <label><input type="checkbox" id="use-lowercase" checked> 小文字 (a-z)</label>
          <label><input type="checkbox" id="use-numbers" checked> 数字 (0-9)</label>
          <label><input type="checkbox" id="use-symbols"> 記号 (!@#$%^&*)</label>
        </div>
        <div class="checkbox-group">
          <label><input type="checkbox" id="require-each-charset" checked> 選択した文字種をそれぞれ1文字以上含める</label>
        </div>
      </div>
      
      <button id="generate-random-string">文字列生成</button>
      
      <div class="form-group">
        <label for="random-string-result">生成結果:</label>
        <textarea id="random-string-result" rows="5" readonly></textarea>
      </div>
      
      <button id="copy-random-string" class="copy-button">結果をコピー</button>
    </div>
    
    <div class="section">
      <h3>ランダム数値</h3>
      <div class="form-group">
        <label for="random-min">最小値:</label>
        <input type="number" id="random-min" value="0">
      </div>
      
      <div class="form-group">
        <label for="random-max">最大値:</label>
        <input type="number" id="random-max" value="100">
      </div>
      
      <button id="generate-random-number">数値生成</button>
      
      <div class="form-group">
        <label for="random-number-result">生成結果:</label>
        <input type="text" id="random-number-result" readonly>
      </div>
      
      <button id="copy-random-number" class="copy-button">結果をコピー</button>
    </div>
  `;
  
  // 要素の取得
  const randomLength = document.getElementById('random-length');
  const useUppercase = document.getElementById('use-uppercase');
  const useLowercase = document.getElementById('use-lowercase');
  const useNumbers = document.getElementById('use-numbers');
  const useSymbols = document.getElementById('use-symbols');
  const generateRandomStringButton = document.getElementById('generate-random-string');
  const randomStringResult = document.getElementById('random-string-result');
  const copyRandomStringButton = document.getElementById('copy-random-string');
  
  const randomMin = document.getElementById('random-min');
  const randomMax = document.getElementById('random-max');
  const generateRandomNumberButton = document.getElementById('generate-random-number');
  const randomNumberResult = document.getElementById('random-number-result');
  const copyRandomNumberButton = document.getElementById('copy-random-number');
  
  const requireEachCharset = document.getElementById('require-each-charset');

  // ランダム文字列生成
  generateRandomStringButton.addEventListener('click', () => {
    const sets = [];
    if (useUppercase.checked) sets.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    if (useLowercase.checked) sets.push('abcdefghijklmnopqrstuvwxyz');
    if (useNumbers.checked) sets.push('0123456789');
    if (useSymbols.checked) sets.push('!@#$%^&*');

    try {
      const length = Number(randomLength.value);
      randomStringResult.value = RandomTools.randomString(length, sets, { requireEach: requireEachCharset.checked });
      showToolMessage(generateRandomStringButton, '');
    } catch (error) {
      randomStringResult.value = '';
      showToolMessage(generateRandomStringButton, error.message);
    }
  });

  // ランダム数値生成
  generateRandomNumberButton.addEventListener('click', () => {
    try {
      if (randomMin.value.trim() === '' || randomMax.value.trim() === '') {
        throw new Error('有効な最小値と最大値を入力してください');
      }
      const min = Number(randomMin.value);
      const max = Number(randomMax.value);
      randomNumberResult.value = RandomTools.randomInt(min, max);
      showToolMessage(generateRandomNumberButton, '');
    } catch (error) {
      randomNumberResult.value = '';
      showToolMessage(generateRandomNumberButton, error.message);
    }
  });

  // コピーボタンのイベント
  copyRandomStringButton.addEventListener('click', (e) => {
    copyToClipboard(randomStringResult.value, e.currentTarget);
  });

  copyRandomNumberButton.addEventListener('click', (e) => {
    copyToClipboard(randomNumberResult.value, e.currentTarget);
  });
}

// DOMContentLoaded時に初期化を実行
document.addEventListener('DOMContentLoaded', initRandomTab);
