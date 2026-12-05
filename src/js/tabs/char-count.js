// 文字数カウントタブ（入力しながら集計する）
document.addEventListener('DOMContentLoaded', function() {
  const input = document.getElementById('char-count-input');
  const results = document.getElementById('char-count-results');
  const MAX_SJIS_LENGTH = 1000000;

  // Shift_JISのバイト数。表せない文字が1つでもあればnull。
  function sjisBytes(text) {
    if (typeof Encoding === 'undefined' || text.length > MAX_SJIS_LENGTH) return null;
    const codes = Encoding.stringToCode(text);
    const converted = Encoding.convert(codes, { to: 'SJIS', from: 'UNICODE' });
    const back = Encoding.codeToString(Encoding.convert(converted, { to: 'UNICODE', from: 'SJIS' }));
    return back === text ? converted.length : null;
  }

  function render() {
    const stats = TextTools.countText(input.value, { sjisBytes });
    const items = [
      ['文字数', stats.graphemes, 'main'],
      ['空白・改行を除く', stats.withoutWhitespace],
      ['行数', stats.lines],
      ['単語数', stats.words],
      ['UTF-8 バイト数', stats.utf8Bytes],
      ['Shift_JIS バイト数', stats.sjisBytes ?? '—'],
      ['UTF-16 コードユニット数（JavaScriptの length）', stats.utf16Units],
      ['コードポイント数', stats.codePoints],
      ['サロゲートペア', stats.surrogatePairs],
      ['全角相当（空白を除く）', stats.fullWidth],
      ['半角相当（空白を除く）', stats.halfWidth]
    ];
    const fragment = document.createDocumentFragment();
    for (const [label, value, kind] of items) {
      const item = document.createElement('div');
      item.className = `stat-item${kind ? ` stat-${kind}` : ''}`;
      const number = document.createElement('div');
      number.className = 'stat-value';
      number.textContent = typeof value === 'number' ? value.toLocaleString() : value;
      const name = document.createElement('div');
      name.className = 'stat-label';
      name.textContent = label;
      item.append(number, name);
      fragment.append(item);
    }
    results.replaceChildren(fragment);
  }

  onInputSettled([input], render, 150);
  render();
});
