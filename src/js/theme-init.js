// 画面の描画前にテーマを決め、ダークモードで白く光るのを防ぐ。
(function() {
  let setting = 'auto';
  try {
    setting = localStorage.getItem('web-local-tools:theme') || 'auto';
  } catch {
    // 保存できない環境では自動にする。
  }
  const dark = setting === 'dark' || (setting !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
