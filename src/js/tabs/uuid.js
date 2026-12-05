document.addEventListener('DOMContentLoaded', function() {
  const version = document.getElementById('uuid-version');
  const format = document.getElementById('uuid-format');
  const count = document.getElementById('uuid-count');
  const result = document.getElementById('uuid-result');
  const status = document.getElementById('uuid-status');
  const generateV1 = UuidTools.createV1Generator();
  const generateV7 = UuidTools.createV7Generator();

  document.getElementById('generate-uuid').addEventListener('click', () => {
    result.value = '';
    try {
      const uuids = UuidTools.generateBatch(version.value, format.value, Number(count.value), generateV1, generateV7);
      result.value = uuids.join('\n');
      status.textContent = `${uuids.length}件生成しました`;
    } catch (error) {
      status.textContent = `エラー: ${error.message}`;
    }
  });

  document.getElementById('copy-uuid').addEventListener('click', event => {
    copyToClipboard(result.value, event.currentTarget);
  });
});
