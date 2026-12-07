// Regression & visual verification for storage, make, voicedetail, design, voiceimport pages.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'D:/Dependencies/packages/npm/node_modules/playwright');
const V = require('../app/src/main/assets/core.js');
const wave = require('./wav-fixture.cjs');

const assets = path.resolve('app/src/main/assets');
const out = path.resolve('artifacts/secondary-pages-ui');

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const e = new V.Engine({ saveState: async () => {} });
  const b1 = await e.addBook('长安诡事录', '第一章 雨夜客栈\n窗外雨声淅沥。\n\n第二章 墨客来访\n门扉轻叩。\n\n第三章 古卷残页\n灯影摇曳。\n\n第四章 暗流涌动\n夜色沉沉。');
  b1.id = 'book-1';
  b1.chapters[0].id = 'ch-1'; b1.chapters[0].audio = 'a1.wav'; b1.chapters[0].listened = true;
  b1.chapters[1].id = 'ch-2'; b1.chapters[1].audio = 'a2.wav'; b1.chapters[1].listened = true;
  b1.chapters[2].id = 'ch-3'; b1.chapters[2].audio = 'a3.wav'; b1.chapters[2].listened = false;
  b1.chapters[3].id = 'ch-4';
  b1.characters.push(
    { name: '沈砚', voice: 'v1', description: '沉稳克制的青年男声，语速偏慢' },
    { name: '白薇', description: '清亮干练的年轻女声' }
  );
  const b2 = await e.addBook('山河故人', '第一章 故园秋色\n枫叶满阶。');
  b2.id = 'book-2';
  b2.chapters[0].id = 'ch-b2-1'; b2.chapters[0].audio = 'b1.wav'; b2.chapters[0].listened = false;

  e.state.voices = [
    { id: 'v1', name: '沉稳青年男声', description: '低沉克制的青年男声，语速偏慢，略带颗粒感，类似纪录片旁白', sample: 'sample-v1.wav', source: 'design', format: 'wav', enabled: true, tested: true, previewText: '山里的风停了，故事才刚刚开始。' }
  ];
  e.state.settings.voiceAdoptionMode = 'review';
  e.state.settings.promptMode = 'director';
  e.state.settings.llmModel = 'deepseek-chat';
  e.state.settings.taskParallel = 2;

  const state = JSON.parse(JSON.stringify(e.state));
  let playback = { id: '', playing: false, position: 0, duration: 2000 };
  const files = new Set(['sample-v1.wav', 'a1.wav', 'a2.wav', 'a3.wav', 'b1.wav', 'imp-1.wav', 'imp-2.wav']);
  const errors = [];
  let seq = 0;

  const server = http.createServer((req, res) => {
    const f = path.resolve(assets, '.' + (req.url === '/' ? '/index.html' : req.url.split('?')[0]));
    if (!f.startsWith(assets + path.sep) || !fs.existsSync(f)) return res.writeHead(404).end();
    res.setHeader('Content-Type', f.endsWith('.js') ? 'application/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html');
    res.end(fs.readFileSync(f));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 873 }, colorScheme: 'light' });
    page.setDefaultTimeout(8000);
    page.on('pageerror', err => errors.push(err.message));

    await page.exposeFunction('nativeCall', async (id, action, payload) => {
      const p = JSON.parse(payload);
      let result = true, error = null;
      try {
        if (action === 'load') result = { state: JSON.parse(JSON.stringify(state)), llmConfigured: true, ttsConfigured: true, version: '0.9.0', versionCode: 90 };
        else if (action === 'networkState') result = 'wifi';
        else if (action === 'audioStats') result = {
          totalBytes: 148.6 * 1048576,
          fileCount: 32,
          fileSizes: {
            'a1.wav': 34.2 * 1048576,
            'a2.wav': 33.8 * 1048576,
            'a3.wav': 30.2 * 1048576,
            'b1.wav': 24.0 * 1048576
          }
        };
        else if (action === 'playbackState') result = { ...playback };
        else if (action === 'play') playback = { ...playback, id: p.id, playing: true, position: 0 };
        else if (action === 'playback') {
          if (p.op === 'pause') playback.playing = false;
          if (p.op === 'resume') playback.playing = true;
          if (p.op === 'stop') playback = { ...playback, id: '', playing: false };
        }
        else if (action === 'pick') result = [
          { id: 'imp-1.wav', name: '旁白参考样音.wav', format: 'wav', size: 1850000 },
          { id: 'imp-2.wav', name: '青衣女声试音.mp3', format: 'mp3', size: 920000 }
        ];
        else if (action === 'request') result = { choices: [{ finish_reason: 'stop', message: { audio: { data: wave() } } }] };
        else if (action === 'saveAudio' || action === 'saveRawAudio') {
          const file = 'cand-' + (++seq) + '.wav';
          files.add(file);
          result = { id: file, size: 32044, duration: 2, playable: true };
        }
        else if (action === 'readAudio') result = { base64: wave() };
        else if (action === 'saveSnapshot') result = true;
        else if (action === 'loadChapter') result = state.books.flatMap(b => b.chapters).find(c => c.id === p.id);
      } catch (err) { error = { message: err.message, retryable: false }; }
      if (!page.isClosed()) await page.evaluate(v => window.nativeResult(v), { id, result, error });
    });

    await page.addInitScript(() => { window.Native = { call: (...args) => window.nativeCall(...args) }; });
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForFunction(() => window.bajiaoEngine);

    const click = act => page.locator(`[data-act="${act}"]`).first().click();
    const setTheme = async mode => {
      await page.emulateMedia({ colorScheme: mode });
      await page.evaluate(m => { window.bajiaoEngine.state.settings.appTheme = m; window.renderApp(); }, mode);
      await page.waitForTimeout(280);
    };
    const checkNoOverflow = async label => {
      for (const width of [320, 393, 768]) {
        await page.setViewportSize({ width, height: 873 });
        const ok = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
        assert(ok, `horizontal overflow on ${label} at ${width}px`);
      }
      await page.setViewportSize({ width: 393, height: 873 });
    };

    // ① STORAGE
    await click('go:settings');
    await click('go:storagepolicy');
    await click('go:storage');
    await page.locator('main[data-page="storage"] .vc-stat-card').waitFor();
    await page.waitForFunction(() => document.querySelector('.vc-st-size')?.textContent.includes('148.6'));
    assert.equal(await page.locator('.vc-st-seg').count(), 3);
    assert.equal(await page.locator('.vc-st-leg-item').count(), 3);
    assert.equal(await page.locator('.vc-panel .vc-panel').count(), 0);
    assert.equal(await page.locator('[data-act="refreshstorage"]').count(), 1);
    assert.equal(await page.locator('[data-act="clearalllistened"]').isEnabled(), true);
    assert.equal(await page.locator('[data-act="clearallaudio"]').isEnabled(), true);
    assert.equal(await page.locator('.vc-st-book-row').count(), 2);
    await checkNoOverflow('storage');
    await setTheme('light');
    await page.screenshot({ path: path.join(out, 'storage-light.png'), fullPage: true });
    await setTheme('dark');
    await page.screenshot({ path: path.join(out, 'storage-dark.png'), fullPage: true });
    await setTheme('light');

    // ② MAKE (BATCH)
    await click('go:shelf');
    await click('book:book-1');
    await click('multiselect');
    await click('selectall');
    await click('go:make');
    await page.locator('main[data-page="make"] .vc-mk-hero').waitFor();
    assert.equal(await page.locator('.vc-mk-row').count(), 6);
    assert.equal(await page.locator('.vc-mk-warn').count(), 1);
    // Primary enqueue CTA must fit above bottom nav on 393x873 without scrolling!
    const enqueueBox = await page.locator('[data-act="enqueue"]').boundingBox();
    const navBox = await page.locator('.vc-nav').boundingBox();
    assert(enqueueBox.y + enqueueBox.height <= navBox.y + 1, `make enqueue CTA should fit above nav: ${JSON.stringify({ enqueueBox, navBox })}`);
    await checkNoOverflow('make');
    await setTheme('light');
    await page.screenshot({ path: path.join(out, 'make-light.png') });
    await setTheme('dark');
    await page.screenshot({ path: path.join(out, 'make-dark.png') });
    await setTheme('light');

    // ③ VOICE DETAIL
    await click('go:voices');
    await click('voice:v1');
    await page.locator('main[data-page="voicedetail"] .vc-vd-hero').waitFor();
    const swBox = await page.locator('#venabled').boundingBox();
    assert(swBox.width >= 40 && swBox.height >= 22, 'switch styled as pill');
    assert.equal(await page.locator('.ved-feedback').isVisible(), false);
    const taResize = await page.locator('#vdescription').evaluate(el => getComputedStyle(el).resize);
    assert.equal(taResize, 'none');
    const nameSize = await page.locator('.vc-vd-name').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    assert(nameSize <= 19, `voicedetail hero title should be compact serif (got ${nameSize}px)`);
    const vnameBg = await page.locator('#vname').evaluate(el => getComputedStyle(el).backgroundColor);
    const vdescBg = await page.locator('#vdescription').evaluate(el => getComputedStyle(el).backgroundColor);
    assert.equal(vnameBg, vdescBg, 'text input and textarea share the inset surface');
    await click('vedsample');
    assert.equal(await page.locator('[data-act="vedsample"]').getAttribute('data-audition-state'), 'playing');
    await click('vedsample');
    for (const width of [320, 393]) {
      await page.setViewportSize({ width, height: 873 });
      const r = await page.locator('[data-act="vedredesign"]').boundingBox();
      const s = await page.locator('[data-act="vedsave"]').boundingBox();
      assert(s.y - r.y - r.height >= 16, `voicedetail button gap >= 16px at ${width}px`);
    }
    await checkNoOverflow('voicedetail');
    await setTheme('light');
    await page.screenshot({ path: path.join(out, 'voicedetail-light.png'), fullPage: true });
    await setTheme('dark');
    await page.screenshot({ path: path.join(out, 'voicedetail-dark.png'), fullPage: true });
    await setTheme('light');

    // ④ DESIGN NEW VOICE
    await click('go:voices');
    await click('newvoice');
    await page.getByRole('button', { name: '设计新音色', exact: true }).click();
    await page.locator('main[data-page="design"] #designDescription').waitFor();
    assert.equal(await page.locator('#designDescription').evaluate(el => getComputedStyle(el).resize), 'none');
    await checkNoOverflow('design');
    await setTheme('light');
    await page.screenshot({ path: path.join(out, 'design-light.png') });
    await setTheme('dark');
    await page.screenshot({ path: path.join(out, 'design-dark.png') });
    await setTheme('light');

    // ⑤ VOICE IMPORT
    await click('go:voices');
    await click('newvoice');
    await page.getByRole('button', { name: '导入参考音频', exact: true }).click();
    await page.locator('main[data-page="voiceimport"] #import-name-0').waitFor();
    assert.equal(await page.locator('.vc-vi-card').count(), 2);
    await checkNoOverflow('voiceimport');
    await setTheme('light');
    await page.screenshot({ path: path.join(out, 'voiceimport-light.png'), fullPage: true });
    await setTheme('dark');
    await page.screenshot({ path: path.join(out, 'voiceimport-dark.png'), fullPage: true });

    assert.deepEqual(errors, []);
    console.log('PASS secondary-pages-ui: storage, make, voicedetail, design, voiceimport (light & dark, 320/393/768px)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
