// 命名規則・全角半角タブ（入力しながら変換する）
document.addEventListener('DOMContentLoaded', function() {
  const input = document.getElementById('case-input');
  const caseResults = document.getElementById('case-results');
  const widthResults = document.getElementById('width-results');

  function render() {
    const text = input.value;
    renderResultRows(caseResults, TextTools.CASE_STYLES.map(([style, label]) => ({
      label, value: text ? TextTools.convertCase(text, style) : '', id: `case-result-${style}`
    })));
    renderResultRows(widthResults, TextTools.WIDTH_CONVERSIONS.map(([key, label, convert]) => ({
      label, value: text ? convert(text) : '', id: `width-result-${key}`
    })));
  }

  onInputSettled([input], render, 150);
  render();
});
