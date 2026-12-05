// Optional integration check: requires Playwright and an installed Google Chrome.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const moduleFlag = process.argv.indexOf('--playwright');
const { chromium } = require(moduleFlag === -1 ? 'playwright' : process.argv[moduleFlag + 1]);

(async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'web-local-tools-smoke-'));
  let context;
  const errors = [];
  try {
    context = await chromium.launchPersistentContext(profile, {
      channel: 'chrome', headless: true,
      args: ['--enable-unsafe-extension-debugging'],
      ignoreDefaultArgs: ['--disable-extensions'],
      viewport: { width: 1280, height: 900 }
    });
    const session = await context.browser().newBrowserCDPSession();
    const { id } = await session.send('Extensions.loadUnpacked', { path: path.resolve(__dirname, '../src') });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', async dialog => {
      errors.push(`Unexpected dialog: ${dialog.message()}`);
      await dialog.dismiss();
    });
    // Check copy-button payloads without changing the user's system clipboard.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async text => { window.copiedText = text; } }
      });
    });
    await page.goto(`chrome-extension://${id}/index.html`);
    const menu = name => page.locator(`.menu-item[data-content="${name}"]`).click();
    const value = selector => page.locator(selector).inputValue();
    const waitText = (selector, text) => page.waitForFunction(
      ({ selector, text }) => document.querySelector(selector)?.textContent.includes(text), { selector, text }
    );

    await menu('charset');
    assert.equal(await page.locator('#charset-from').isDisabled(), true);
    await page.locator('#charset-input').fill('あ😀');
    await page.locator('#charset-to').selectOption('UTF-16LE');
    await page.locator('#convert-charset').click();
    await page.waitForFunction(() => document.querySelector('#charset-output').value === 'あ😀');
    assert.equal((await value('#charset-hex')).trim(), '42 30 3d d8 00 de');
    await page.locator('#copy-charset-hex').click();
    assert.equal(await page.evaluate(() => window.copiedText), await value('#charset-hex'));
    await page.locator('#charset-input-mode').selectOption('hex');
    assert.equal(await page.locator('#charset-from').isDisabled(), false);
    await page.locator('#charset-from').selectOption('SJIS');
    await page.locator('#charset-to').selectOption('UTF-8');
    await page.locator('#charset-input').fill('82 a0');
    await page.locator('#convert-charset').click();
    await page.waitForFunction(() => document.querySelector('#charset-output').value === 'あ');
    assert.equal((await value('#charset-hex')).trim(), 'e3 81 82');
    await page.locator('#charset-input').fill('82');
    await page.locator('#convert-charset').click();
    await page.waitForFunction(() => document.querySelector('#charset-output').value.includes('エラー'));
    assert.equal(await value('#charset-hex'), '');
    console.log('PASS charset conversion through the real extension service worker');

    await menu('generator');
    for (const version of ['v1', 'v4']) {
      await page.locator('#uuid-version').selectOption(version);
      await page.locator('#uuid-count').fill('100');
      await page.locator('#generate-uuid').click();
      const values = (await value('#uuid-result')).split('\n');
      assert.equal(values.length, 100);
      assert.equal(new Set(values).size, 100);
      const format = new RegExp(`^[\\da-f]{8}-[\\da-f]{4}-${version.slice(1)}[\\da-f]{3}-[89ab][\\da-f]{3}-[\\da-f]{12}$`);
      values.forEach(uuid => assert.match(uuid, format));
    }
    await page.locator('#uuid-count').fill('101');
    await page.locator('#generate-uuid').click();
    await waitText('#uuid-status', 'エラー');
    assert.equal(await value('#uuid-result'), '');
    console.log('PASS UUID v1/v4 batch generation and input validation');

    await menu('markdown-csv');
    await page.locator('#csv-input').fill('name,value\nAlice,1');
    await page.locator('#convert-csv-to-markdown').click();
    const markdown = await value('#markdown-output');
    assert.match(markdown, /Alice/);
    await page.locator('#auto-detect-delimiter').uncheck();
    await page.locator('#delimiter-select').selectOption(';');
    await page.locator('[name="conversion-type"][value="markdown-to-csv"]').check();
    await page.locator('#markdown-input').fill('| a | b |\n|---|---|\n| x | y |');
    await page.locator('#convert-markdown-to-csv').click();
    const csv = await value('#csv-output');
    for (let i = 0; i < 3; i++) { await menu('json'); await menu('markdown-csv'); }
    assert.equal(await value('#csv-input'), 'name,value\nAlice,1');
    assert.equal(await value('#markdown-output'), markdown);
    assert.equal(await value('#csv-output'), csv);
    assert.equal(await value('#delimiter-select'), ';');
    assert.equal(await page.locator('#auto-detect-delimiter').isChecked(), false);
    assert.equal(await page.locator('[name="conversion-type"][value="markdown-to-csv"]').isChecked(), true);
    console.log('PASS input, settings, direction and results survive repeated tool switches');

    await menu('regex');
    await page.locator('#regex-pattern').fill('(?<name>[a-z]+)=(\\d+)');
    await page.locator('#regex-flags').fill('g');
    await page.locator('#regex-text').fill('<img src=x onerror=alert(1)> foo=12 bar=34');
    await page.locator('#regex-replacement').fill('$<name>: $2');
    await page.locator('#regex-run').click();
    await waitText('#regex-status', '2件');
    const matches = JSON.parse(await value('#regex-matches'));
    assert.deepEqual(matches[0].captures, ['foo', '12']);
    assert.deepEqual(matches[0].groups, { name: 'foo' });
    assert.equal(await page.locator('#regex-preview mark').count(), 2);
    assert.equal(await page.locator('#regex-preview img').count(), 0);
    assert.match(await value('#regex-result'), /foo: 12 bar: 34$/);
    await page.locator('#copy-regex-result').click();
    assert.equal(await page.evaluate(() => window.copiedText), await value('#regex-result'));
    await page.locator('#regex-pattern').fill('(?=)');
    await page.locator('#regex-flags').fill('gu');
    await page.locator('#regex-text').fill('😀a');
    await page.locator('#regex-run').click();
    await waitText('#regex-status', '3件');
    assert.deepEqual(JSON.parse(await value('#regex-matches')).map(match => match.index), [0, 2, 3]);
    await page.locator('#regex-pattern').fill('[');
    await page.locator('#regex-run').click();
    await waitText('#regex-status', 'エラー');
    assert.equal(await value('#regex-result'), '');
    await page.locator('#regex-pattern').fill('(a+)+$');
    await page.locator('#regex-flags').fill('g');
    await page.locator('#regex-text').fill('a'.repeat(40) + '!');
    await page.locator('#regex-run').click();
    await menu('json'); // The page must remain responsive while the worker is running.
    await menu('regex');
    await waitText('#regex-status', '2秒');
    await page.locator('#regex-pattern').fill('a');
    await page.locator('#regex-text').fill('aaa');
    await page.locator('#regex-run').click();
    await waitText('#regex-status', '3件');
    await page.screenshot({ path: path.join(os.tmpdir(), 'web-local-tools-regex.png'), fullPage: true, animations: 'disabled' });
    console.log('PASS regex worker, captures, replacements, HTML escaping, zero-width matches and timeout recovery');

    await menu('json-compare');
    await page.locator('#json-compare-left').fill('{"a":1,"b":2}');
    await page.locator('#json-compare-right').fill('{"b":2,"a":1}');
    await page.locator('#json-compare-run').click();
    await waitText('#json-compare-status', '差分はありません');
    await page.locator('#json-compare-left').fill('{"a":null,"nested":{"x":1},"list":[1,2]}');
    await page.locator('#json-compare-right').fill('{"nested":{"x":2},"list":[1,3,4],"added":"<img>"}');
    await page.locator('#json-compare-run').click();
    await waitText('#json-compare-status', '差分 5件');
    assert.equal(await page.locator('#json-compare-result tbody tr').count(), 5);
    assert.equal(await page.locator('#json-compare-result img').count(), 0);
    await page.locator('#copy-json-compare').click();
    assert.match(await page.evaluate(() => window.copiedText), /変更 \/list\/1: 2 → 3/);
    await page.locator('#json-pointer-source').selectOption('right');
    await page.locator('#json-pointer').fill('/list/2');
    await page.locator('#json-pointer-run').click();
    assert.equal(await value('#json-pointer-result'), '4');
    await page.locator('#copy-json-pointer').click();
    assert.equal(await page.evaluate(() => window.copiedText), '4');
    await page.locator('#json-pointer-source').selectOption('left');
    await page.locator('#json-pointer').fill('/a');
    await page.locator('#json-pointer-run').click();
    assert.equal(await value('#json-pointer-result'), 'null');
    await menu('regex');
    await menu('json-compare');
    assert.equal(await page.locator('#json-compare-result tbody tr').count(), 5);
    await page.screenshot({ path: path.join(os.tmpdir(), 'web-local-tools-json-compare.png'), fullPage: true, animations: 'disabled' });
    await page.setViewportSize({ width: 560, height: 900 });
    const columns = await page.locator('.tool-columns .form-group').evaluateAll(elements => elements.map(element => element.getBoundingClientRect().x));
    assert.equal(columns[0], columns[1]);
    await page.screenshot({ path: path.join(os.tmpdir(), 'web-local-tools-json-compare-mobile.png'), fullPage: true, animations: 'disabled' });
    await page.locator('#json-compare-right').fill('{bad');
    assert.equal(await page.locator('#copy-json-compare').isDisabled(), true);
    assert.equal(await value('#json-pointer-result'), '');
    await page.locator('#json-compare-run').click();
    await waitText('#json-compare-status', 'エラー: 変更後のJSON');
    assert.equal(await page.locator('#json-compare-result tbody tr').count(), 0);
    console.log('PASS JSON comparison, JSON Pointer extraction, copies, responsive layout and error reset');

    await menu('json');
    await page.locator('#json-action').selectOption('stringify');
    await page.locator('#json-input').fill("{name: 'Alice', tags: ['a',], // comment\n}");
    await page.locator('#json-process').click();
    assert.equal(await value('#json-output'), '{"name":"Alice","tags":["a"]}');
    await page.locator('#json-input').fill('{a: 1\n b: 2}');
    await page.locator('#json-process').click();
    await waitText('#json-process + .tool-message', '2行2列目');
    assert.equal(await value('#json-output'), '');
    await page.locator('#json-input').fill('hello world');
    await page.locator('#json-process').click();
    assert.equal(await value('#json-output'), '"hello world"');
    await waitText('#json-process + .tool-message', '文字列として変換しました');
    console.log('PASS JSON stringify reads object notation without eval and reports error positions');

    await menu('random');
    await page.locator('#random-length').fill('4');
    await page.locator('#use-symbols').check();
    await page.locator('#generate-random-string').click();
    const generated = await value('#random-string-result');
    assert.equal(generated.length, 4);
    for (const pattern of [/[A-Z]/, /[a-z]/, /[0-9]/, /[!@#$%^&*]/]) assert.match(generated, pattern);
    await page.locator('#random-length').fill('3');
    await page.locator('#generate-random-string').click();
    await waitText('#generate-random-string + .tool-message', '長さを4以上');
    await page.locator('#random-min').fill('10');
    await page.locator('#random-max').fill('1');
    await page.locator('#generate-random-number').click();
    await waitText('#generate-random-number + .tool-message', '最小値は最大値以下');
    await page.locator('#random-max').fill('10');
    await page.locator('#generate-random-number').click();
    assert.equal(await value('#random-number-result'), '10');
    console.log('PASS random values include each charset and show inline errors');

    await menu('text-diff');
    await page.locator('#text-left').fill('a\nb\nc');
    await page.locator('#text-right').fill('a\nx\nc');
    await page.locator('#diff-execute').click();
    await waitText('#diff-execute + .tool-message', '一致 2行 / 削除 1行 / 追加 1行');
    assert.equal(await page.locator('#diff-result .diff-removed').count(), 1);
    assert.equal(await page.locator('#diff-result .diff-added').count(), 1);
    await page.locator('#copy-diff').click();
    assert.equal(await page.evaluate(() => window.copiedText), '  a\n- b\n+ x\n  c');
    const bigLeft = Array.from({ length: 30000 }, (_, i) => `line ${i}`).join('\n');
    // 大きな入力はfill()だと入力操作の再現に時間がかかるため、値を直接設定する。
    await page.evaluate(({ left, right }) => {
      for (const [id, text] of [['text-left', left], ['text-right', right]]) {
        const element = document.getElementById(id);
        element.value = text;
        element.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }, { left: bigLeft, right: bigLeft.replace('line 15000', 'changed') });
    const diffStarted = Date.now();
    await page.locator('#diff-execute').click();
    await waitText('#diff-execute + .tool-message', '削除 1行 / 追加 1行');
    await waitText('#diff-execute + .tool-message', '先頭20,000行まで');
    // 計算・描画中もメインスレッドが応答することを確認する。
    assert.ok(await page.evaluate(() => new Promise(resolve => setTimeout(() => resolve(true), 0))));
    console.log(`  large diff rendered in ${Date.now() - diffStarted}ms`);
    console.log('PASS text diff runs in a worker, copies the full result and handles large input');

    await menu('hash');
    await page.locator('#generate-hash').click();
    await waitText('#generate-hash + .tool-message', '入力テキストを入力してください');
    console.log('PASS errors are shown inline instead of dialogs');

    // ---- 0.8.0 ----
    // URLハッシュ・最後に使ったツール・検索・ショートカット
    assert.match(page.url(), /#hash$/);
    await page.goto(`chrome-extension://${id}/index.html#base-convert`);
    assert.equal(await page.locator('#base-convert-content').isVisible(), true);
    await page.goto(`chrome-extension://${id}/index.html`);
    assert.equal(await page.locator('#base-convert-content').isVisible(), true, 'last tool is restored');
    await page.keyboard.press('ControlOrMeta+k');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'tool-search');
    await page.keyboard.type('jwt');
    assert.deepEqual(await page.locator('.menu-item:not([hidden])').evaluateAll(items => items.map(item => item.dataset.content)), ['jwt']);
    await page.locator('#tool-search').fill('はっしゅ');
    assert.deepEqual(await page.locator('.menu-item:not([hidden])').evaluateAll(items => items.map(item => item.dataset.content)), ['hash']);
    await page.locator('#tool-search').fill('zzzz');
    assert.equal(await page.locator('#tool-search-empty').isVisible(), true);
    await page.locator('#tool-search').fill('ﾓｼﾞｽｳ');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#char-count-content').isVisible(), true);
    assert.equal(await page.locator('#tool-search').inputValue(), '');
    await page.locator('.menu-item[data-content="char-count"]').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator('#case-convert-content').isVisible(), true);
    assert.equal(await page.locator('.menu-item[data-content="case-convert"]').getAttribute('aria-selected'), 'true');
    console.log('PASS hash navigation, last tool restore, search (kana/width-insensitive), Ctrl+K and arrow keys');

    // テーマの切り替え
    await page.emulateMedia({ colorScheme: 'light' });
    await page.locator('#theme-toggle').click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
    await page.locator('#theme-toggle').click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    const darkBackground = await page.locator('.content-area').evaluate(element => getComputedStyle(element).backgroundColor);
    assert.equal(darkBackground, 'rgb(30, 31, 34)');
    await page.reload();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'theme persists');
    await page.screenshot({ path: path.join(os.tmpdir(), 'web-local-tools-dark.png'), fullPage: true, animations: 'disabled' });
    await page.locator('#theme-toggle').click();
    assert.equal(await page.locator('#theme-toggle').textContent(), '🖥 テーマ: 自動');
    // OSの設定の変更はイベントで非同期に届く。
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 5000 });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light', null, { timeout: 5000 });
    console.log('PASS theme toggle (auto/light/dark), persistence and OS preference');

    // 命名規則・全角半角（入力しながら変換）
    await menu('case-convert');
    await page.locator('#case-input').fill('HTTPServerError ｶﾞ');
    await page.waitForFunction(() => document.querySelector('#case-result-snake')?.value === 'http_server_error_ｶﾞ');
    await page.locator('#case-input').fill('userAccountId');
    await page.waitForFunction(() => document.querySelector('#case-result-kebab')?.value === 'user-account-id');
    await page.locator('#case-input').fill('ﾃｽﾄ　ＡＢＣ');
    await page.waitForFunction(() => document.querySelector('#width-result-full-kana')?.value === 'テスト　ＡＢＣ');
    assert.equal(await value('#width-result-half-ascii'), 'ﾃｽﾄ ABC');
    console.log('PASS case and width conversion update while typing');

    // 文字数カウント
    await menu('char-count');
    await page.locator('#char-count-input').fill('👨‍👩‍👧あ\nabc');
    await waitText('#char-count-results', '5');
    const stats = await page.locator('#char-count-results .stat-item').evaluateAll(items =>
      Object.fromEntries(items.map(item => [item.querySelector('.stat-label').textContent, item.querySelector('.stat-value').textContent])));
    assert.equal(stats['文字数'], '6');
    assert.equal(stats['行数'], '2');
    assert.equal(stats['Shift_JIS バイト数'], '—');
    await page.locator('#char-count-input').fill('あいう');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#char-count-results .stat-item'))
      .some(item => item.textContent.includes('Shift_JIS') && item.querySelector('.stat-value').textContent === '6'));
    console.log('PASS character counts (graphemes, lines, Shift_JIS bytes)');

    // 基数変換
    await menu('base-convert');
    await page.locator('#base-input').fill('0xff');
    await page.waitForFunction(() => document.querySelector('#base-result-2')?.value === '11111111');
    assert.equal(await value('#base-result-10'), '255');
    await page.locator('#base-input').fill('-1');
    await waitText('#base-results', '2の補数（8ビット');
    await page.locator('#base-input').fill('0b102');
    await waitText('#base-input + .tool-message', '2進数の数字ではありません');
    console.log('PASS base conversion with prefixes, two\'s complement and errors');

    // ハッシュ（HMAC・Base64・入力しながら計算）
    await menu('hash');
    await page.locator('#hash-mode').selectOption('hmac');
    await page.locator('#hash-key').fill('Jefe');
    await page.locator('#hash-input').fill('what do ya want for nothing?');
    await page.waitForFunction(() => document.querySelector('#hash-result').value === '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
    assert.equal(await value('#hash-result-base64'), 'W9zBRr9gdU5qBCQmCJV1x1oAPwidJzmDnexYuWTsOEM=');
    await page.locator('#hash-mode').selectOption('pbkdf2');
    await page.locator('#hash-algorithm').selectOption('SHA-1');
    await page.locator('#hash-input').fill('password');
    await page.locator('#hash-salt').fill('salt');
    await page.locator('#hash-iterations').fill('2');
    await page.locator('#hash-bits').fill('160');
    await page.keyboard.press('ControlOrMeta+Enter');
    await page.waitForFunction(() => document.querySelector('#hash-result').value === 'ea6c014dc72d6f8ccd1ed92ace1d41f0d8de8957');
    console.log('PASS HMAC, PBKDF2 (Ctrl+Enter) and Base64 output');

    // JWT（ES256の署名・公開鍵での検証）
    await menu('jwt');
    const keys = await page.evaluate(async () => {
      const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const pem = (label, buffer) => `-----BEGIN ${label}-----\n${btoa(String.fromCharCode(...new Uint8Array(buffer)))}\n-----END ${label}-----`;
      return { privateKey: pem('PRIVATE KEY', await crypto.subtle.exportKey('pkcs8', pair.privateKey)), publicKey: pem('PUBLIC KEY', await crypto.subtle.exportKey('spki', pair.publicKey)) };
    });
    await page.locator('[data-jwt-tab="encode"]').click();
    await page.locator('#jwt-algorithm').selectOption('ES256');
    await page.locator('#jwt-secret-input').fill(keys.privateKey);
    await page.locator('#jwt-encode').click();
    await page.waitForFunction(() => document.querySelector('#jwt-encoded-output').value.split('.').length === 3);
    const esToken = await value('#jwt-encoded-output');
    await page.locator('[data-jwt-tab="decode"]').click();
    await page.locator('#jwt-input').fill(esToken);
    await page.waitForFunction(() => document.querySelector('#jwt-header-output').value.includes('ES256'));
    await page.locator('#jwt-verify-secret').fill(keys.publicKey);
    await page.locator('#jwt-verify').click();
    await page.waitForFunction(() => document.querySelector('#jwt-verify-result').value.startsWith('✓'));
    await page.locator('#jwt-verify-secret').fill('not-a-key');
    await page.locator('#jwt-verify').click();
    await page.waitForFunction(() => document.querySelector('#jwt-verify-result').value.includes('公開鍵'));
    console.log('PASS JWT ES256 signing with PKCS#8 and verification with SPKI');

    // UNIXタイムスタンプ（タイムゾーン・自動判定）
    await menu('datetime');
    await page.locator('#timestamp-zone').selectOption('Asia/Tokyo');
    await page.locator('#timestamp-input').fill('1700000000123');
    await page.waitForFunction(() => document.querySelector('#timestamp-iso')?.value === '2023-11-15T07:13:20.123+09:00');
    await waitText('#convert-timestamp + .tool-message', 'ミリ秒として変換しました');
    assert.equal(await value('#timestamp-iso-utc'), '2023-11-14T22:13:20.123Z');
    await page.locator('#timestamp-zone').selectOption('America/New_York');
    await page.waitForFunction(() => document.querySelector('#timestamp-iso')?.value === '2023-11-14T17:13:20.123-05:00');
    await page.locator('#date-input').fill('2026-07-01');
    await page.locator('#time-input').fill('12:00:00');
    await page.waitForFunction(() => document.querySelector('#date-timestamp-seconds')?.value === '1782921600');
    await page.locator('#datetime-string-input').fill('2026-12-05T10:00:00+09:00');
    await page.waitForFunction(() => document.querySelector('#datetime-string-milliseconds')?.value === '1796432400000');
    console.log('PASS timestamps with time zones, unit detection and date strings');

    // エンコード（Base64URL・Unicode・Punycode・HTMLデコードの安全性）
    await menu('encode-decode');
    const encodeWith = async (type, input, button) => {
      await page.locator('#encoding-type').selectOption(type);
      await page.locator('#input-text').fill(input);
      await page.locator(button).click();
      return value('#output-text');
    };
    assert.equal(await encodeWith('base64url', '??>', '#encode-button'), 'Pz8-');
    assert.equal(await encodeWith('unicode', 'あ', '#encode-button'), '\\u3042');
    assert.equal(await encodeWith('punycode', '日本語.jp', '#encode-button'), 'xn--wgv71a119e.jp');
    assert.equal(await encodeWith('punycode', 'xn--wgv71a119e.jp', '#decode-button'), '日本語.jp');
    assert.equal(await encodeWith('html', '&lt;b&gt;&copy;<img src=x onerror="window.pwned=1">', '#decode-button'), '<b>©');
    assert.equal(await page.evaluate(() => window.pwned), undefined);
    console.log('PASS Base64URL, Unicode escape, Punycode and safe HTML decoding');

    // UUID v7
    await menu('generator');
    await page.locator('#uuid-version').selectOption('v7');
    await page.locator('#uuid-count').fill('3');
    await page.locator('#generate-uuid').click();
    const v7 = (await value('#uuid-result')).split('\n');
    assert.equal(v7.length, 3);
    v7.forEach(item => assert.match(item, /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/));
    assert.deepEqual([...v7].sort(), v7);
    console.log('PASS UUID v7 generation in time order');

    // ファイルのドロップ
    await menu('json');
    await page.locator('#json-input').evaluate(element => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(['{"dropped": true}'], 'sample.json', { type: 'application/json' }));
      for (const type of ['dragenter', 'dragover', 'drop']) {
        element.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }));
      }
    });
    await page.waitForFunction(() => document.querySelector('#json-input').value === '{"dropped": true}');
    await waitText('#json-input + .tool-message', 'sample.json');
    await menu('charset');
    await page.locator('#charset-input').evaluate(element => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array([0x82, 0xa0])], 'sjis.txt'));
      element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    });
    await page.waitForFunction(() => document.querySelector('#charset-input').value === '82 a0');
    assert.equal(await page.locator('#charset-input-mode').inputValue(), 'hex');
    console.log('PASS file drop into text fields and binary drop into charset conversion');

    // ---- 0.9.0: お気に入り ----
    const menuOrder = () => page.locator('.menu ul > li:not([hidden])').evaluateAll(items =>
      items.map(item => item.classList.contains('menu-group-label') ? `[${item.textContent}]` : item.dataset.content));
    assert.equal(await page.locator('.menu-group-label:not([hidden])').count(), 0, 'no headings without favorites');
    await page.locator('.menu-item[data-content="text-diff"] .favorite-toggle').click();
    await page.locator('.menu-item[data-content="jwt"] .favorite-toggle').click();
    let order = await menuOrder();
    assert.deepEqual(order.slice(0, 4), ['[お気に入り]', 'jwt', 'text-diff', '[すべてのツール]']);
    assert.equal(order.filter(name => name === 'jwt').length, 1);
    assert.equal(await page.locator('.menu-item[data-content="jwt"] .favorite-toggle').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#charset-content').isVisible(), true, 'clicking the star does not switch tools');
    await page.reload();
    order = await menuOrder();
    assert.deepEqual(order.slice(0, 4), ['[お気に入り]', 'jwt', 'text-diff', '[すべてのツール]'], 'favorites persist');
    assert.equal(await page.title(), '文字コード変換 - Web開発ツール');
    // メニューの矢印キーは表示順に移動し、Fキーで切り替える。
    await page.locator('.menu-item[data-content="jwt"]').click();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator('#text-diff-content').isVisible(), true);
    await page.keyboard.press('f');
    await waitText('#favorite-status', 'Text Diffをお気に入りから外しました');
    order = await menuOrder();
    assert.deepEqual(order.slice(0, 3), ['[お気に入り]', 'jwt', '[すべてのツール]']);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.content), 'text-diff');
    // 検索中は見出しを隠し、お気に入りも検索対象になる。
    await page.locator('#tool-search').fill('jwt');
    assert.deepEqual(await menuOrder(), ['jwt']);
    await page.locator('#tool-search').fill('');
    await page.locator('#tool-search').dispatchEvent('input');
    assert.equal((await menuOrder())[0], '[お気に入り]');
    await page.locator('.menu-item[data-content="jwt"] .favorite-toggle').click();
    assert.equal(await page.locator('.menu-group-label:not([hidden])').count(), 0);
    assert.deepEqual((await menuOrder()).slice(0, 2), ['encode-decode', 'markdown-csv'], 'original order is restored');
    console.log('PASS favorites: star toggle, top placement, persistence, F key, search and restore');

    assert.deepEqual(errors, []);
    const manifest = await page.evaluate(() => chrome.runtime.getManifest());
    assert.equal(manifest.version, '0.9.0');
    assert.deepEqual(manifest.permissions, ['clipboardWrite']);
    console.log('PASS no uncaught page errors, version 0.9.0 and unchanged minimal permissions');
  } finally {
    if (context) await context.close();
    await fs.rm(profile, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
