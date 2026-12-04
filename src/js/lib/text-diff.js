(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TextDiff = api;
})(globalThis, function() {
  const MAX_LINES = 100000;
  const MAX_CHARS = 5000000;

  // Myersの差分アルゴリズム（線形空間版）。a, b は整数の配列。
  // 計算量は O((N+M)D)、メモリは O(N+M)。D は追加・削除の行数。
  // 戻り値は [種類, aの位置, bの位置] の配列。種類は 0: 一致, -1: 削除, 1: 追加。
  function diffSequences(a, b) {
    const ops = [];
    const equal = (i, j) => ops.push([0, i, j]);
    const removed = i => ops.push([-1, i, -1]);
    const added = j => ops.push([1, -1, j]);

    function middleSnake(aLo, aHi, bLo, bHi) {
      const n = aHi - aLo;
      const m = bHi - bLo;
      const delta = n - m;
      const odd = (delta & 1) !== 0;
      const max = Math.ceil((n + m) / 2);
      const offset = max + 1;
      const forward = new Int32Array(2 * max + 3);
      const backward = new Int32Array(2 * max + 3);

      for (let d = 0; d <= max; d++) {
        for (let k = -d; k <= d; k += 2) {
          let x = k === -d || (k !== d && forward[offset + k - 1] < forward[offset + k + 1])
            ? forward[offset + k + 1]
            : forward[offset + k - 1] + 1;
          let y = x - k;
          const startX = x;
          const startY = y;
          while (x < n && y < m && a[aLo + x] === b[bLo + y]) {
            x++;
            y++;
          }
          forward[offset + k] = x;
          const reverseK = delta - k;
          if (odd && reverseK >= -(d - 1) && reverseK <= d - 1 && x + backward[offset + reverseK] >= n) {
            return [startX, startY, x, y];
          }
        }
        for (let k = -d; k <= d; k += 2) {
          // 末尾から数えた座標で進める。
          let x = k === -d || (k !== d && backward[offset + k - 1] < backward[offset + k + 1])
            ? backward[offset + k + 1]
            : backward[offset + k - 1] + 1;
          let y = x - k;
          const startX = x;
          const startY = y;
          while (x < n && y < m && a[aHi - 1 - x] === b[bHi - 1 - y]) {
            x++;
            y++;
          }
          backward[offset + k] = x;
          const forwardK = delta - k;
          if (!odd && forwardK >= -d && forwardK <= d && x + forward[offset + forwardK] >= n) {
            return [n - x, m - y, n - startX, m - startY];
          }
        }
      }
      throw new Error('差分の計算に失敗しました');
    }

    // 再帰の深さは O(log D) に収まるが、念のためスタックで処理する。
    const stack = [[0, a.length, 0, b.length, 'run']];
    while (stack.length > 0) {
      const task = stack.pop();
      if (task[4] === 'equal') {
        for (let i = 0; i < task[2]; i++) equal(task[0] + i, task[1] + i);
        continue;
      }
      let [aLo, aHi, bLo, bHi] = task;
      while (aLo < aHi && bLo < bHi && a[aLo] === b[bLo]) equal(aLo++, bLo++);
      let suffix = 0;
      while (aLo < aHi && bLo < bHi && a[aHi - 1] === b[bHi - 1]) {
        aHi--;
        bHi--;
        suffix++;
      }
      // スタックは後入れ先出しなので、出力したい順の逆に積む。
      if (suffix > 0) stack.push([aHi, bHi, suffix, 0, 'equal']);
      if (aLo === aHi) {
        for (let j = bLo; j < bHi; j++) added(j);
      } else if (bLo === bHi) {
        for (let i = aLo; i < aHi; i++) removed(i);
      } else {
        const [x, y, u, v] = middleSnake(aLo, aHi, bLo, bHi);
        stack.push([aLo + u, aHi, bLo + v, bHi, 'run']);
        stack.push([aLo + x, bLo + y, u - x, 0, 'equal']);
        stack.push([aLo, aLo + x, bLo, bLo + y, 'run']);
      }
    }
    return ops;
  }

  function splitLines(text) {
    return text === '' ? [] : text.split('\n');
  }

  function diffLines(leftText, rightText) {
    if (leftText.length > MAX_CHARS || rightText.length > MAX_CHARS) {
      throw new Error('テキストは片側5,000,000文字以内にしてください');
    }
    const leftLines = splitLines(leftText);
    const rightLines = splitLines(rightText);
    if (leftLines.length > MAX_LINES || rightLines.length > MAX_LINES) {
      throw new Error('テキストは片側100,000行以内にしてください');
    }
    // 行を整数IDに置き換えて比較を速くする。
    const ids = new Map();
    const toId = line => {
      let id = ids.get(line);
      if (id === undefined) {
        id = ids.size;
        ids.set(line, id);
      }
      return id;
    };
    const a = Int32Array.from(leftLines, toId);
    const b = Int32Array.from(rightLines, toId);

    const stats = { equal: 0, removed: 0, added: 0 };
    const lines = diffSequences(a, b).map(([type, i, j]) => {
      if (type === 0) {
        stats.equal++;
        return { type: 'equal', left: i + 1, right: j + 1, text: leftLines[i] };
      }
      if (type === -1) {
        stats.removed++;
        return { type: 'removed', left: i + 1, right: null, text: leftLines[i] };
      }
      stats.added++;
      return { type: 'added', left: null, right: j + 1, text: rightLines[j] };
    });
    return { lines, stats };
  }

  function toText(lines) {
    const prefix = { equal: '  ', removed: '- ', added: '+ ' };
    return lines.map(line => prefix[line.type] + line.text).join('\n');
  }

  return { diffSequences, diffLines, toText, MAX_LINES, MAX_CHARS };
});
