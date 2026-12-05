// URL/Base64/HTML などのエンコード・デコードタブ
document.addEventListener('DOMContentLoaded', function() {
  const inputText = document.getElementById('input-text');
  const outputText = document.getElementById('output-text');
  const encodingType = document.getElementById('encoding-type');
  const encodeButton = document.getElementById('encode-button');
  const decodeButton = document.getElementById('decode-button');
  const help = document.getElementById('encoding-help');
  const buttonGroup = encodeButton.parentElement;

  const HELP = {
    url: 'クエリの値などに使う形式です。: / ? & = などもエスケープします。',
    'url-full': 'URL全体をエンコードします。: / ? & = # などURLの区切り文字は残します。',
    base64: 'UTF-8のバイト列をBase64にします。デコード時は空白・改行を無視します。',
    base64url: 'URLやJWTで使う形式です（+ / を - _ にし、= を付けません）。',
    html: '& < > " \' を文字参照にします。デコードは &copy; などの名前付き文字参照にも対応します。',
    unicode: 'ASCII以外の文字を \\uXXXX にします（JavaScript / JSONの形式）。デコードは \\u{1F600} と \\xXX にも対応します。',
    punycode: 'ドメイン名を xn-- 形式にします（例: 日本語.jp → xn--wgv71a119e.jp）。1行に1つずつ変換します。'
  };

  // HTMLの文字参照を元に戻す。DOMParserで作った文書はスクリプトの実行や画像の読み込みを行わない。
  function htmlUnescape(html) {
    return new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html').body.textContent;
  }

  const converters = {
    url: [encodeURIComponent, decodeURIComponent],
    'url-full': [encodeURI, decodeURI],
    base64: [EncodeTools.base64Encode, EncodeTools.base64Decode],
    base64url: [EncodeTools.base64UrlEncode, EncodeTools.base64UrlDecode],
    html: [EncodeTools.htmlEscape, htmlUnescape],
    unicode: [text => EncodeTools.unicodeEscape(text), EncodeTools.unicodeUnescape],
    punycode: [
      text => text.split('\n').map(EncodeTools.domainToAscii).join('\n'),
      text => text.split('\n').map(EncodeTools.domainToUnicode).join('\n')
    ]
  };

  function run(direction) {
    const text = inputText.value;
    if (!text) {
      outputText.value = '';
      showToolMessage(buttonGroup, '入力テキストを入力してください');
      return;
    }
    try {
      const [encode, decode] = converters[encodingType.value];
      outputText.value = direction === 'encode' ? encode(text) : decode(text);
      showToolMessage(buttonGroup, '');
    } catch (error) {
      outputText.value = '';
      const message = error instanceof URIError ? 'URLエンコードとして正しくない文字列です' : error.message;
      showToolMessage(buttonGroup, `エラー: ${message}`);
    }
  }

  function updateHelp() {
    help.textContent = HELP[encodingType.value];
  }

  encodeButton.addEventListener('click', () => run('encode'));
  decodeButton.addEventListener('click', () => run('decode'));
  encodingType.addEventListener('change', updateHelp);
  updateHelp();

  document.getElementById('copy-encoding').addEventListener('click', event => {
    copyToClipboard(outputText.value, event.currentTarget);
  });
});
