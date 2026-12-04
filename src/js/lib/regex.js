(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RegexTools = api;
})(globalThis, function() {
  function run({ pattern, flags, text, replacement }) {
    if (text.length > 100000) throw new Error('テスト文字列は100,000文字以内にしてください');
    if (pattern.length > 10000) throw new Error('正規表現は10,000文字以内にしてください');
    if (replacement.length > 1000) throw new Error('置換文字列は1,000文字以内にしてください');
    if (!/^[dgimsuy]*$/.test(flags)) throw new Error('フラグは d, g, i, m, s, u, y を指定してください');
    const regex = new RegExp(pattern, flags);
    const matches = [];
    let match;
    while ((match = regex.exec(text)) !== null) {
      if (matches.length >= 1000) throw new Error('マッチが1,000件を超えました。範囲を絞ってください');
      matches.push({
        index: match.index, text: match[0],
        captures: match.slice(1).map(value => value === undefined ? null : value),
        groups: match.groups ? { ...match.groups } : null,
        ...(match.indices ? { indices: Array.from(match.indices, value => value || null) } : {})
      });
      if (!regex.global) break;
      // ゼロ幅の一致でも進める。uフラグ時はサロゲートペアを分割しない。
      if (match[0] === '') {
        const width = regex.unicode && text.codePointAt(regex.lastIndex) > 0xffff ? 2 : 1;
        regex.lastIndex += width;
      }
    }
    const replaced = text.replace(new RegExp(pattern, flags), replacement);
    if (replaced.length > 1100000) throw new Error('置換結果が大きすぎます');
    return { matches, replaced };
  }
  return { run };
});
