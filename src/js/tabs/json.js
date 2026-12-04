// JSONパースタブの機能
document.addEventListener('DOMContentLoaded', function() {
  const jsonInput = document.getElementById('json-input');
  const jsonOutput = document.getElementById('json-output');
  const jsonAction = document.getElementById('json-action');
  const jsonProcessButton = document.getElementById('json-process');
  const copyJsonButton = document.getElementById('copy-json');

  // オブジェクト表記を読み込んでJSON文字列にする。evalは拡張機能のCSPで使えないため、自前のパーサーで読む。
  function stringify(text) {
    let value;
    try {
      value = LooseJson.parse(text);
    } catch (error) {
      const trimmed = text.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[') || !(error instanceof LooseJson.LooseJsonError)) {
        throw error;
      }
      // オブジェクトや配列として書かれていない入力は、全体を1つの文字列としてJSONにする。
      return { output: JSON.stringify(text), message: 'JSONの値として読み込めないため、入力全体を文字列として変換しました' };
    }
    const nonFinite = LooseJson.findNonFinite(value);
    if (nonFinite) {
      throw new Error(`JSONで表せない値（Infinity / NaN）が ${nonFinite} にあります`);
    }
    return { output: JSON.stringify(value), message: '' };
  }

  jsonProcessButton.addEventListener('click', () => {
    const text = jsonInput.value;
    const action = jsonAction.value;

    if (!text) {
      jsonOutput.value = '';
      showToolMessage(jsonProcessButton, '入力JSONを入力してください');
      return;
    }

    try {
      let message = '';
      switch (action) {
        case 'parse': {
          const parsedObj = JSON.parse(text);
          jsonOutput.value = typeof parsedObj === 'object' && parsedObj !== null ?
            JSON.stringify(parsedObj, null, 2) : String(parsedObj);
          message = `パース成功: ${describeType(parsedObj)}に変換しました`;
          break;
        }
        case 'stringify': {
          const result = stringify(text);
          jsonOutput.value = result.output;
          message = result.message;
          break;
        }
        case 'format':
          jsonOutput.value = JSON.stringify(JSON.parse(text), null, 2);
          break;
        case 'minify':
          jsonOutput.value = JSON.stringify(JSON.parse(text));
          break;
      }
      showToolMessage(jsonProcessButton, message, 'info');
    } catch (error) {
      jsonOutput.value = '';
      showToolMessage(jsonProcessButton, `エラー: ${error.message}`);
    }
  });

  function describeType(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) return '配列';
    return { object: 'オブジェクト', string: '文字列', number: '数値', boolean: '真偽値' }[typeof value];
  }

  copyJsonButton.addEventListener('click', (e) => {
    copyToClipboard(jsonOutput.value, e.currentTarget);
  });
});
