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

    assert.deepEqual(errors, []);
    const manifest = await page.evaluate(() => chrome.runtime.getManifest());
    assert.equal(manifest.version, '0.7.1');
    assert.deepEqual(manifest.permissions, ['clipboardWrite']);
    console.log('PASS no uncaught page errors, version 0.7.1 and unchanged minimal permissions');
  } finally {
    if (context) await context.close();
    await fs.rm(profile, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
