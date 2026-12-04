(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.JsonCompareTools = api;
})(globalThis, function() {
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const kind = value => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  const pointerToken = key => key.replace(/~/g, '~0').replace(/\//g, '~1');

  function compare(before, after) {
    const differences = [];
    const stack = [{ before, after, path: '' }];
    let visited = 0;
    while (stack.length) {
      if (++visited > 100000) throw new Error('比較する要素が多すぎます（上限100,000要素）');
      const current = stack.pop();
      if (current.type) {
        differences.push(current);
      } else {
        const { before: left, after: right, path } = current;
        if (left === right) continue;
        const leftKind = kind(left);
        if (leftKind !== kind(right) || !['array', 'object'].includes(leftKind)) {
          differences.push({ type: 'changed', path, before: left, after: right });
        } else {
          // オブジェクトのキー順は無視し、配列はインデックスで比較する。
          const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])];
          for (let i = keys.length - 1; i >= 0; i--) {
            const key = keys[i];
            const child = { path: `${path}/${pointerToken(key)}` };
            if (!own(left, key)) stack.push({ ...child, type: 'added', after: right[key] });
            else if (!own(right, key)) stack.push({ ...child, type: 'removed', before: left[key] });
            else stack.push({ ...child, before: left[key], after: right[key] });
          }
        }
      }
      if (differences.length > 10000) throw new Error('差分が多すぎます（上限10,000件）');
    }
    return differences;
  }

  function extract(value, pointer) {
    if (pointer === '') return value;
    if (!pointer.startsWith('/')) throw new Error('JSON Pointerは / から始めてください');
    for (const token of pointer.slice(1).split('/')) {
      if (/~(?:[^01]|$)/.test(token)) throw new Error('JSON Pointerのエスケープが不正です');
      const key = token.replace(/~1/g, '/').replace(/~0/g, '~');
      if (value === null || typeof value !== 'object' || !own(value, key)) {
        throw new Error('指定したパスは存在しません');
      }
      if (Array.isArray(value) && !/^(0|[1-9]\d*)$/.test(key)) {
        throw new Error('配列のインデックスは0以上の整数を指定してください');
      }
      value = value[key];
    }
    return value;
  }

  return { compare, extract };
});
