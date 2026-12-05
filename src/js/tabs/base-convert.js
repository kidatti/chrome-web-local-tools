// 基数変換タブ（入力しながら変換する）
document.addEventListener('DOMContentLoaded', function() {
  const input = document.getElementById('base-input');
  const from = document.getElementById('base-from');
  const custom = document.getElementById('base-custom');
  const uppercase = document.getElementById('base-uppercase');
  const group = document.getElementById('base-group');
  const results = document.getElementById('base-results');

  function update() {
    if (!input.value.trim()) {
      results.replaceChildren();
      showToolMessage(input, '');
      return;
    }
    try {
      const customBase = Number(custom.value);
      const base = from.value === 'auto' ? 'auto' : from.value === 'custom' ? customBase : Number(from.value);
      const { value, base: detected } = BaseTools.parse(input.value, base);
      const options = size => ({ uppercase: uppercase.checked, groupSize: group.checked ? size : 0 });
      const rows = [
        { label: '2進数', value: BaseTools.format(value, 2, options(4)), id: 'base-result-2' },
        { label: '8進数', value: BaseTools.format(value, 8, options(3)), id: 'base-result-8' },
        { label: '10進数', value: BaseTools.format(value, 10, options(3)), id: 'base-result-10' },
        { label: '16進数', value: BaseTools.format(value, 16, options(2)), id: 'base-result-16' }
      ];
      if (Number.isInteger(customBase) && customBase >= 2 && customBase <= 36 && ![2, 8, 10, 16].includes(customBase)) {
        rows.push({ label: `${customBase}進数`, value: BaseTools.format(value, customBase, options(0)), id: 'base-result-custom' });
      }
      if (value < 0n) {
        for (const bits of [8, 16, 32, 64]) {
          const complement = BaseTools.twosComplement(value, bits);
          if (complement !== null) {
            rows.push({ label: `2の補数（${bits}ビット・16進数）`, value: BaseTools.format(complement, 16, { uppercase: uppercase.checked }).padStart(bits / 4, '0') });
          }
        }
      }
      renderResultRows(results, rows);
      const digits = BaseTools.format(value < 0n ? -value : value, 2).length;
      showToolMessage(input, `${detected}進数として読み込みました（${value === 0n ? 0 : digits}ビット）`, 'info');
    } catch (error) {
      results.replaceChildren();
      showToolMessage(input, `エラー: ${error.message}`);
    }
  }

  onInputSettled([input, from, custom, uppercase, group], update, 150);
});
