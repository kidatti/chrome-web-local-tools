// クリップボードにコピーする関数
function copyToClipboard(text, button) {
  navigator.clipboard.writeText(text).then(() => {
    // コピー成功時の処理
    if (button) {
      const originalText = button.textContent;
      button.textContent = 'コピーしました！';

      setTimeout(() => {
        button.textContent = originalText;
      }, 1500);
    }
  }).catch(err => {
    console.error('クリップボードへのコピーに失敗しました', err);
    if (button) {
      showToolMessage(button, 'クリップボードへのコピーに失敗しました');
    }
  });
}

// 操作の結果を、基準要素の直後のメッセージ欄に表示する。空文字で消去する。
// alert() と違い画面操作を止めず、スクリーンリーダーにも読み上げられる。
function showToolMessage(anchor, message, type = 'error') {
  if (!anchor) return;
  let element = anchor.nextElementSibling;
  if (!element || !element.classList.contains('tool-message')) {
    if (!message) return;
    element = document.createElement('p');
    element.className = 'tool-message';
    element.setAttribute('role', 'status');
    element.setAttribute('aria-live', 'polite');
    anchor.after(element);
  }
  element.textContent = message;
  element.dataset.type = type;
  element.hidden = !message;
}

// 開発者モード判定とバナー表示
function checkDevMode() {
  const devBanner = document.querySelector('.dev-banner');
  if (!devBanner) return;

  // chrome.runtime.getManifest()で拡張機能のマニフェストを取得
  // update_urlが存在しない場合は開発者モードと判定
  // Chrome Web Storeからインストールされた拡張機能にはupdate_urlが自動的に追加される
  const manifest = chrome.runtime.getManifest();
  const isDevelopment = !manifest.update_url;

  if (isDevelopment) {
    devBanner.style.display = 'block';
  } else {
    devBanner.style.display = 'none';
  }
}

// 入力が止まってから処理する（入力しながら変換するツール用）。
function onInputSettled(elements, handler, delay = 250) {
  let timer;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(handler, delay);
  };
  elements.forEach(element => {
    element.addEventListener('input', schedule);
    if (element.tagName === 'SELECT' || element.type === 'checkbox' || element.type === 'radio') {
      element.addEventListener('change', schedule);
    }
  });
}

// ファイルのドラッグ＆ドロップ。read が 'text' なら内容を要素に入れて input イベントを発生させる。
// 'buffer' なら onLoad(Uint8Array, file) を呼ぶ。
const FILE_DROP_LIMIT = { text: 10 * 1024 * 1024, buffer: 200 * 1024 * 1024 };

function enableFileDrop(target, { read = 'text', onLoad, messageAnchor } = {}) {
  if (!target) return;
  const anchor = messageAnchor || target;
  let depth = 0;
  target.addEventListener('dragenter', event => {
    if (!event.dataTransfer || !Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    depth++;
    target.classList.add('drop-active');
  });
  target.addEventListener('dragover', event => {
    if (!event.dataTransfer || !Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  target.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) target.classList.remove('drop-active');
  });
  target.addEventListener('drop', async event => {
    const file = event.dataTransfer && event.dataTransfer.files[0];
    if (!file) return;
    event.preventDefault();
    depth = 0;
    target.classList.remove('drop-active');
    try {
      await loadFile(file, { target, read, onLoad });
      showToolMessage(anchor, `ファイル「${file.name}」（${file.size.toLocaleString()}バイト）を読み込みました`, 'info');
    } catch (error) {
      showToolMessage(anchor, `エラー: ${error.message}`);
    }
  });
}

async function loadFile(file, { target, read = 'text', onLoad }) {
  if (file.size > FILE_DROP_LIMIT[read]) {
    throw new Error(`ファイルが大きすぎます（上限 ${(FILE_DROP_LIMIT[read] / 1024 / 1024).toLocaleString()}MB）`);
  }
  if (read === 'buffer') {
    onLoad(new Uint8Array(await file.arrayBuffer()), file);
    return;
  }
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new Error('UTF-8のテキストファイルではありません');
  }
  if (onLoad) {
    onLoad(text, file);
  } else {
    target.value = text;
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

// テーマ: auto（OSの設定に従う）/ light / dark。選択はlocalStorageに保存する（入力内容は保存しない）。
const THEME_KEY = 'web-local-tools:theme';
const LAST_TOOL_KEY = 'web-local-tools:last-tool';
const THEME_LABELS = { auto: '🖥 テーマ: 自動', light: '☀ テーマ: ライト', dark: '🌙 テーマ: ダーク' };

function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 保存できない環境では、その画面の間だけ有効にする。
  }
}

function applyTheme(setting) {
  const dark = setting === 'dark' || (setting !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.themeSetting = setting;
  const button = document.getElementById('theme-toggle');
  if (button) button.textContent = THEME_LABELS[setting] || THEME_LABELS.auto;
}

function initTheme() {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const current = () => storageGet(THEME_KEY) || 'auto';
  applyTheme(current());
  media.addEventListener('change', () => applyTheme(current()));
  const button = document.getElementById('theme-toggle');
  if (button) {
    button.addEventListener('click', () => {
      const order = ['auto', 'light', 'dark'];
      const next = order[(order.indexOf(current()) + 1) % order.length];
      storageSet(THEME_KEY, next);
      applyTheme(next);
    });
  }
}

// ツールの切り替え。URLのハッシュ（index.html#jwt）で直接開けるようにし、最後に使ったツールを覚える。
const toolInitializers = {
  'markdown-csv': () => initMarkdownCsv()
};

function menuItems() {
  return Array.from(document.querySelectorAll('.menu-item'));
}

function activateTool(name, { focus = false, updateHash = true } = {}) {
  const item = menuItems().find(element => element.dataset.content === name);
  const content = document.getElementById(`${name}-content`);
  if (!item || !content) return false;
  menuItems().forEach(element => {
    const active = element === item;
    element.classList.toggle('active', active);
    element.setAttribute('aria-selected', String(active));
    element.tabIndex = active ? 0 : -1;
  });
  document.querySelectorAll('.content').forEach(element => element.classList.toggle('active', element === content));
  if (toolInitializers[name]) toolInitializers[name]();
  storageSet(LAST_TOOL_KEY, name);
  if (updateHash && location.hash !== `#${name}`) history.replaceState(null, '', `#${name}`);
  document.title = `${item.dataset.label} - Web開発ツール`;
  if (focus) item.focus();
  return true;
}

function initNavigation() {
  const items = menuItems();
  const list = document.querySelector('.menu ul');
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-orientation', 'vertical');
  items.forEach(item => {
    item.setAttribute('role', 'tab');
    item.setAttribute('aria-controls', `${item.dataset.content}-content`);
    item.addEventListener('click', () => activateTool(item.dataset.content));
    item.addEventListener('keydown', event => {
      const visible = menuItems().filter(element => !element.hidden);
      const index = visible.indexOf(item);
      let next;
      if (event.key === 'ArrowDown') next = visible[(index + 1) % visible.length];
      else if (event.key === 'ArrowUp') next = visible[(index - 1 + visible.length) % visible.length];
      else if (event.key === 'Home') next = visible[0];
      else if (event.key === 'End') next = visible[visible.length - 1];
      else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activateTool(item.dataset.content);
        return;
      } else if (event.key.toLowerCase() === 'f' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        toggleFavorite(item.dataset.content);
        item.focus();
        return;
      }
      if (next) {
        event.preventDefault();
        activateTool(next.dataset.content, { focus: true });
      }
    });
  });
  document.querySelectorAll('.content').forEach(content => content.setAttribute('role', 'tabpanel'));

  const initial = location.hash.slice(1) || storageGet(LAST_TOOL_KEY) || items[0].dataset.content;
  if (!activateTool(initial, { updateHash: Boolean(location.hash) })) activateTool(items[0].dataset.content, { updateHash: false });
  window.addEventListener('hashchange', () => activateTool(location.hash.slice(1), { updateHash: false }));
}

// お気に入り。ツール名の配列をlocalStorageに保存し、お気に入りをメニューの上にまとめて表示する。
const FAVORITES_KEY = 'web-local-tools:favorites';

function loadFavorites() {
  try {
    const value = JSON.parse(storageGet(FAVORITES_KEY) || '[]');
    return Array.isArray(value) ? value.filter(name => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

function isFavorite(name) {
  return loadFavorites().includes(name);
}

function toggleFavorite(name) {
  const favorites = loadFavorites();
  const next = favorites.includes(name) ? favorites.filter(item => item !== name) : [...favorites, name];
  storageSet(FAVORITES_KEY, JSON.stringify(next));
  renderFavorites();
  const item = menuItems().find(element => element.dataset.content === name);
  const status = document.getElementById('favorite-status');
  if (item && status) status.textContent = `${item.dataset.label}を${next.includes(name) ? 'お気に入りに追加しました' : 'お気に入りから外しました'}`;
}

// メニューを「お気に入り」「すべてのツール」の順に並べ替える。それぞれの中は元のメニューの順。
function renderFavorites() {
  const list = document.querySelector('.menu ul');
  const favorites = new Set(loadFavorites());
  const items = menuItems().sort((a, b) => Number(a.dataset.order) - Number(b.dataset.order));
  const favoriteItems = items.filter(item => favorites.has(item.dataset.content));
  const otherItems = items.filter(item => !favorites.has(item.dataset.content));
  const favoriteLabel = document.getElementById('menu-group-favorites');
  const otherLabel = document.getElementById('menu-group-all');
  const searching = Boolean(document.getElementById('tool-search')?.value.trim());
  favoriteLabel.dataset.empty = String(favoriteItems.length === 0);
  otherLabel.dataset.empty = String(favoriteItems.length === 0);
  favoriteLabel.hidden = searching || favoriteItems.length === 0;
  otherLabel.hidden = searching || favoriteItems.length === 0;
  list.append(favoriteLabel, ...favoriteItems, otherLabel, ...otherItems);
  items.forEach(item => {
    const active = favorites.has(item.dataset.content);
    item.classList.toggle('favorite', active);
    const button = item.querySelector('.favorite-toggle');
    button.textContent = active ? '★' : '☆';
    button.setAttribute('aria-pressed', String(active));
    const action = active ? 'お気に入りから外す' : 'お気に入りに追加';
    button.setAttribute('aria-label', `${item.dataset.label}を${action}`);
    button.title = `${action}（メニューで F キー）`;
  });
}

function initFavorites() {
  const list = document.querySelector('.menu ul');
  menuItems().forEach((item, index) => {
    item.dataset.order = String(index);
    item.dataset.label = item.textContent.trim();
    const label = document.createElement('span');
    label.className = 'menu-label';
    label.textContent = item.dataset.label;
    // メニュー項目（タブ）の中のボタンはTabキーで移動させず、マウスとFキーで操作する。
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'favorite-toggle';
    button.tabIndex = -1;
    button.addEventListener('click', event => {
      event.stopPropagation();
      toggleFavorite(item.dataset.content);
    });
    item.replaceChildren(label, button);
  });
  for (const [id, text] of [['menu-group-favorites', 'お気に入り'], ['menu-group-all', 'すべてのツール']]) {
    const label = document.createElement('li');
    label.id = id;
    label.className = 'menu-group-label';
    label.setAttribute('role', 'presentation');
    label.textContent = text;
    list.append(label);
  }
  renderFavorites();
  // 他のタブでお気に入りを変えたときも反映する。
  window.addEventListener('storage', event => {
    if (event.key === FAVORITES_KEY) renderFavorites();
  });
}

// メニューの絞り込み。表示名と data-keywords（別名・英語名）で検索する。
function normalizeSearch(text) {
  return TextTools.katakanaToHiragana(TextTools.toHalfWidthAscii(TextTools.toFullWidthKana(text.normalize('NFKC')))).toLowerCase();
}

function initToolSearch() {
  const search = document.getElementById('tool-search');
  const empty = document.getElementById('tool-search-empty');
  if (!search) return;
  const filter = () => {
    const terms = normalizeSearch(search.value).split(/\s+/).filter(Boolean);
    let count = 0;
    menuItems().forEach(item => {
      const haystack = normalizeSearch(`${item.dataset.label} ${item.dataset.content} ${item.dataset.keywords || ''}`);
      const match = terms.every(term => haystack.includes(term));
      item.hidden = !match;
      if (match) count++;
    });
    empty.hidden = count > 0;
    // 絞り込み中は「お気に入り」などの見出しを隠す。
    document.querySelectorAll('.menu-group-label').forEach(label => {
      label.hidden = terms.length > 0 || label.dataset.empty === 'true';
    });
  };
  search.addEventListener('input', filter);
  search.addEventListener('keydown', event => {
    const first = menuItems().find(item => !item.hidden);
    if (event.key === 'Enter' && first) {
      event.preventDefault();
      activateTool(first.dataset.content);
      search.value = '';
      filter();
      focusFirstField();
    } else if (event.key === 'ArrowDown' && first) {
      event.preventDefault();
      first.focus();
    } else if (event.key === 'Escape') {
      search.value = '';
      filter();
      search.blur();
    }
  });
}

function activeContent() {
  return document.querySelector('.content.active');
}

function focusFirstField() {
  const field = activeContent()?.querySelector('textarea:not([readonly]), input:not([readonly]):not([type="checkbox"]):not([type="radio"]):not([type="file"]), select');
  if (field && field.offsetParent !== null) field.focus();
}

// Ctrl/Cmd+Enter で実行するボタン。data-primary があればそれ、なければ表示中の最初の実行ボタン。
function primaryButton(content) {
  const visible = button => button.offsetParent !== null && !button.disabled;
  const marked = Array.from(content.querySelectorAll('[data-primary]')).find(visible);
  if (marked) return marked;
  return Array.from(content.querySelectorAll('button')).find(button =>
    visible(button) && !button.matches('.copy-button, .copy-btn, .tab-button, .jwt-tab-button, #theme-toggle'));
}

function initShortcuts() {
  document.addEventListener('keydown', event => {
    const modifier = event.metaKey || event.ctrlKey;
    if (modifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      const search = document.getElementById('tool-search');
      search.focus();
      search.select();
    } else if (modifier && event.key === 'Enter') {
      const content = activeContent();
      if (!content) return;
      // フォーカスのある欄の近くにある実行ボタンを優先する（同じセクション内）。
      const section = document.activeElement?.closest('.section, .tab-content, #csv-to-markdown-section, #markdown-to-csv-section');
      const button = (section && content.contains(section) && primaryButton(section)) || primaryButton(content);
      if (button) {
        event.preventDefault();
        button.click();
      }
    }
  });
}

document.addEventListener('DOMContentLoaded', function() {
  checkDevMode();
  initTheme();
  initFavorites();
  initNavigation();
  initToolSearch();
  initShortcuts();
});

// 「ラベル・読み取り専用の値・コピー」の行を並べて表示する。rows: [{ label, value, id }]
function renderResultRows(container, rows) {
  const fragment = document.createDocumentFragment();
  for (const { label, value, id } of rows) {
    const row = document.createElement('div');
    row.className = 'result-row';
    const field = document.createElement(String(value).includes('\n') ? 'textarea' : 'input');
    field.readOnly = true;
    field.value = value;
    field.spellcheck = false;
    if (field.tagName === 'TEXTAREA') field.rows = Math.min(8, String(value).split('\n').length);
    else field.type = 'text';
    if (id) field.id = id;
    const name = document.createElement('label');
    name.textContent = label;
    field.id ||= `result-${container.id}-${fragment.childNodes.length}`;
    name.htmlFor = field.id;
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'copy-button result-copy';
    copy.textContent = 'コピー';
    copy.disabled = value === '';
    copy.setAttribute('aria-label', `${label}をコピー`);
    copy.addEventListener('click', () => copyToClipboard(field.value, copy));
    const line = document.createElement('div');
    line.className = 'result-line';
    line.append(field, copy);
    row.append(name, line);
    fragment.append(row);
  }
  container.replaceChildren(fragment);
}
