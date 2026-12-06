// Verify redesigned 角色与音色 page: chapter-scoped default from annotated page,
// whole-book default from book detail, compact expandable cast rows, search/filter chips, and light/dark layouts.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const V = require('../app/src/main/assets/core.js');

(async () => {
  const root = path.resolve('app/src/main/assets');
  const out = path.resolve('artifacts/roles-roster');
  fs.mkdirSync(out, { recursive: true });

  const e = new V.Engine({ saveState: async () => {} });
  e.state.settings.autoProduceUpcoming = false;
  e.state.settings.voiceAdoptionMode = 'review';
  e.state.settings.roleMergeMode = 'review';

  const b = await e.addBook('雾山来信', '第一章 山中来信\n测试正文。\n第二章 远山松风\n另一章正文。');
  e.state.voices = [
    { id: 'v-shen', name: '沉稳青年男', description: '低沉温润男声', sample: 'v-shen.wav', format: 'wav', enabled: true },
    { id: 'v-zhou', name: '醇厚老者', description: '低厚沙哑老者', sample: 'v-zhou.wav', format: 'wav', enabled: true },
    { id: 'v-inn', name: '山野大叔', description: '爽朗中年男声', sample: 'v-inn.wav', format: 'wav', enabled: true },
  ];
  b.characters = [
    { name: '旁白', voice: 'preset:白桦', background: '以叙述者视角讲述原文。', description: '温润中年男声，节奏舒缓清晰。', profileChecked: true },
    { name: '沈砚', voice: 'v-shen', aliases: ['沈公子', '阿砚'], background: '三年前离开雾山的青年，归来追查来信真相。', description: '低沉温润，气息克制，偶带微哑质感。', profileChecked: true },
    { name: '林晚', voice: 'preset:茉莉', background: '留守山间邮局的年轻女子，心思细腻敏锐。', description: '清亮年轻女声，吐字干脆。', profileChecked: true },
    { name: '老邮差', voice: null, background: '雾山镇常年送件的老邮差，知晓三年前旧事。', description: '老年男性，略带沙哑，语速平缓沉稳。', profileChecked: true },
    { name: '客栈掌柜', voice: 'v-inn', bitPart: true, bitPartSource: 'llm', background: '镇口客栈老板，热心健谈。', description: '爽朗中年男声。', profileChecked: true },
    { name: '周伯', voice: 'v-zhou', background: '松林守林人，沉默寡言。', description: '低厚沙哑老年男声。', profileChecked: true },
    { name: '船夫', voice: 'v-inn', bitPart: true, bitPartSource: 'llm', background: '渡口撑船老人。', description: '粗犷男声。', profileChecked: true },
  ];
  b.mergeSuggestions = [{ from: '沈公子', to: '沈砚', reason: '称呼与人物背景一致，合并后共用音色' }];

  b.chapters[0].segments = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: i, text: '旁白' + i, speaker: '旁白', emotion: '平静', confidence: 1, audio: 'a' + i + '.wav' })),
    ...Array.from({ length: 4 }, (_, i) => ({ id: 6 + i, text: '沈砚' + i, speaker: '沈砚', emotion: '低沉', confidence: 1, audio: 'b' + i + '.wav' })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: 10 + i, text: '林晚' + i, speaker: '林晚', emotion: '清亮', confidence: 1, audio: 'c' + i + '.wav' })),
    { id: 13, text: '老邮差1', speaker: '老邮差', emotion: '沙哑', confidence: 1, audio: null },
    { id: 14, text: '老邮差2', speaker: '老邮差', emotion: '沙哑', confidence: 1, audio: null },
    { id: 15, text: '客栈掌柜1', speaker: '客栈掌柜', emotion: '爽朗', confidence: 1, audio: 'd0.wav' },
  ];
  b.chapters[0].status = 'annotated';
  b.chapters[0].characterAppearances = ['旁白', '沈砚', '林晚', '老邮差', '客栈掌柜'];

  b.chapters[1].segments = [
    { id: 0, text: '旁白', speaker: '旁白', emotion: '平静', confidence: 1, audio: 'e0.wav' },
    { id: 1, text: '周伯', speaker: '周伯', emotion: '低厚', confidence: 1, audio: 'e1.wav' },
    { id: 2, text: '船夫', speaker: '船夫', emotion: '粗犷', confidence: 1, audio: 'e2.wav' },
  ];
  b.chapters[1].status = 'annotated';
  b.chapters[1].characterAppearances = ['旁白', '周伯', '船夫'];

  const state = JSON.parse(JSON.stringify(e.state));
  const errors = [];
  const server = http.createServer((req, res) => {
    const f = path.resolve(root, '.' + (req.url === '/' ? '/index.html' : req.url.split('?')[0]));
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) return res.writeHead(404).end();
    res.setHeader('Content-Type', f.endsWith('.js') ? 'application/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.woff2') ? 'font/woff2' : 'text/html');
    res.end(fs.readFileSync(f));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 873 }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(8000);
    page.on('pageerror', err => errors.push(err.message));

    await page.exposeFunction('rolesNative', async (id, action, raw) => {
      const p = JSON.parse(raw || '{}');
      let result = true;
      if (action === 'load') result = { state, llmConfigured: false, ttsConfigured: false };
      else if (action === 'playbackState') result = { id: '', playing: false, position: 0 };
      else if (action === 'loadChapter') result = state.books[0].chapters.find(c => c.id === p.id);
      await page.evaluate(v => window.nativeResult(v), { id, result });
    });
    await page.addInitScript(() => { window.Native = { call: (...args) => window.rolesNative(...args) }; });

    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForFunction(() => window.bajiaoEngine);
    const click = a => page.locator(`[data-act="${a}"]`).first().click();

    // 1. Entering from book detail defaults to whole-book cast (all 7 roles).
    await click('book:' + b.id);
    await click('go:roles');
    await page.locator('main[data-page="roles"]').waitFor();
    assert.equal(await page.locator('.vc-role-card').count(), 7, 'book detail opens full book cast');
    assert.equal(await page.locator('.vc-role-scope-tabs [aria-selected="true"]').innerText().then(t => t.includes('全书角色')), true);

    // Search by alias finds 沈砚.
    await page.locator('#roleSearch').fill('沈公子');
    await page.waitForFunction(() => document.querySelectorAll('.vc-role-card').length === 1);
    assert.equal(await page.locator('.vc-role-card').first().getAttribute('data-role-name'), '沈砚');
    await click('clearrolesearch');
    await page.waitForFunction(() => document.querySelectorAll('.vc-role-card').length === 7);
    assert.equal(await page.locator('#roleSearch').inputValue(), '', 'clearrolesearch empties the visible input');

    // Filter chips work (待处理 = 1, 龙套 = 2).
    await click('rolefilter:attention');
    assert.equal(await page.locator('.vc-role-card').count(), 1);
    assert.equal(await page.locator('.vc-role-card').first().getAttribute('data-role-name'), '老邮差');
    await click('rolefilter:bitpart');
    assert.equal(await page.locator('.vc-role-card').count(), 2);
    await click('rolefilter:all');
    assert.equal(await page.locator('.vc-role-card').count(), 7);
    await page.screenshot({ path: path.join(out, 'roles-book-light.png'), fullPage: true });
    console.log('PASS book-scope default, alias search, and status/bitpart filter chips');

    // 2. Entering from annotated page defaults to 本章角色 (only the 5 roles in Chapter 1!).
    await click('back');
    await click('read:' + b.chapters[0].id);
    await page.locator('main[data-page="annotated"]').waitFor();
    // Open roles via header button (note: when chapter has issues, test switching via go:roles after setting auto or calling directly, or here 老邮差 is unbound -> wait: let's resolve or inspect roles)
    await page.evaluate(() => { window.bajiaoEngine.state.books[0].chapters[0].segments.forEach(s => { s.confidence = 1; }); });
    await page.evaluate(() => window.renderApp());
    // Note: 老邮差 has no voice so header shows 定位待确认; clear voiceAdoptionMode briefly or click book->read->go:annotated with bound roles?
    // Wait: let's verify entering from annotated directly via [data-act="go:roles"] when chapter has no pending issues, AND via chapter switch!
    await page.evaluate(() => {
      window.bajiaoEngine.state.settings.voiceAdoptionMode = 'auto';
      window.renderApp();
    });
    await click('go:roles');
    await page.locator('main[data-page="roles"]').waitFor();
    await page.evaluate(() => {
      window.bajiaoEngine.state.settings.voiceAdoptionMode = 'review';
      window.renderApp();
    });

    assert.equal(await page.locator('.vc-role-scope-tabs [aria-selected="true"]').innerText().then(t => t.includes('本章角色')), true, 'annotated entry defaults to 本章角色');
    const chOrder = await page.locator('.vc-role-card').evaluateAll(els => els.map(el => el.dataset.roleName));
    assert.deepEqual(chOrder, ['老邮差', '旁白', '沈砚', '林晚', '客栈掌柜'], 'chapter roles sorted by pending first then chapter line count: ' + JSON.stringify(chOrder));
    assert.match(await page.locator('[data-role-name="沈砚"] .vc-role-metric').innerText(), /本章 4 句/);

    // Compact rows fit all 5 chapter roles inside one viewport (873px) before expansion.
    const lastCardBottom = await page.locator('.vc-role-card').last().boundingBox().then(box => box.y + box.height);
    assert(lastCardBottom < 873, 'all 5 chapter roles fit on one phone screen: bottom=' + lastCardBottom);

    // Clicking a role row expands its drawer cleanly.
    await page.locator('[data-role-name="沈砚"] .vc-role-summary').click();
    await page.waitForFunction(() => document.querySelector('[data-role-name="沈砚"]')?.classList.contains('is-open'));
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(out, 'roles-chapter-light.png'), fullPage: true });

    // Dark theme screenshot + 320px / 768px overflow check.
    await page.evaluate(() => { window.bajiaoEngine.state.settings.appTheme = 'dark'; return window.bajiaoEngine.persist(); });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(out, 'roles-chapter-dark.png'), fullPage: true });

    for (const width of [320, 393, 768]) {
      await page.setViewportSize({ width, height: 873 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow at ' + width);
    }

    assert.deepEqual(errors, [], 'no page errors');
    console.log('PASS chapter-scope default, compact scannable cast, accordion expand, and light/dark responsive layouts');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
