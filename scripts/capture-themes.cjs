// Capture the main screens in 浅色 and 夜读 with original demo text and an in-memory native bridge.
// Output: artifacts/theme-review/<theme>-<screen>.png. Never calls model services.
// Usage: node scripts/capture-themes.cjs [screen ...]   (default: every screen)
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const V = require('../app/src/main/assets/core.js');

const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'app/src/main/assets');
const out = path.join(root, 'artifacts/theme-review');
const story = [
  '雨落在旧书店的檐角，顾青推开门，带进一阵潮湿的风。', '“你终于来了。”', '沈知夏把一本泛黄的册子放到桌上。',
  '“信里说，这里有人记得那座灯塔。”', '顾青收好伞，目光落在书页间的一枚银杏叶上。', '“那就先听完这个故事吧。”',
  '窗外的雨声渐渐轻了，灯光给纸页镀上了一层暖色。', '“从第一页开始？”', '她笑着点头，翻开了那本没有署名的书。',
  '“故事总要有人记得，也总会有人继续讲下去。”', '远处传来一声悠长的汽笛，仿佛在回应一封迟到的来信。', '顾青坐下来，听见风从山的另一边吹过。',
];
const chapterTitles = ['雨中的来客', '旧信与灯塔', '山那边的风', '第七页的秘密', '落在窗边的光', '夜航的船', '书页里的远方', '等一场雨停', '没有署名的信', '重逢的季节', '回到旧书店', '故事仍在继续'];

async function demoState() {
  const engine = new V.Engine({ saveState: async () => {} });
  Object.assign(engine.state.settings, { autoProduceUpcoming: true, voiceAdoptionMode: 'review' });
  const covers = V.COVER_STYLES.map(style => style.color);
  const books = [['山海来信', '林间'], ['雨巷书店', '南枝'], ['夜航笔记', '江屿'], ['风起南窗', '晚晴'], ['星河慢行', '知远'], ['山城旧事', '青禾']];
  for (const [i, [name, author]] of books.entries()) {
    const book = await engine.addBook(name, chapterTitles.map((title, n) => `第${n + 1}章 ${title}\n${story.join('\n')}`).join('\n'));
    book.author = author;
    book.coverColor = covers[i % covers.length];
  }
  engine.state.voices = [
    { id: 'demo-narrator', name: '沉静叙述', description: '成年男性，声线温润沉稳，吐字清晰，适合娓娓道来的故事旁白。', source: 'design' },
    { id: 'demo-qing', name: '清朗青年', description: '青年男性，声音清亮自然，语气温和，带一点少年感。', source: 'import' },
    { id: 'demo-zhixia', name: '温柔女声', description: '青年女性，声线柔和细腻，表达自然，有亲切的故事感。', source: 'design' },
  ].map(voice => ({ ...voice, sample: voice.id + '.wav', format: 'wav', enabled: true, tested: true }));
  const book = engine.state.books[0];
  book.characters = [
    { name: '旁白', voice: 'demo-narrator', description: '沉静温润，以从容的语气讲述故事。', background: '以叙述者视角讲述原文。' },
    { name: '顾青', voice: 'demo-qing', description: '清朗的青年男声，温和，带着好奇与期待。', background: '循着一封旧信来到山城，寻找灯塔的往事。' },
    { name: '沈知夏', voice: 'demo-zhixia', description: '温柔自然的青年女声，细腻，语气亲切。', background: '旧书店的主人，替来往的人保存故事。' },
  ].map(role => ({ ...role, aliases: [], profileChecked: true, bitPart: false, bitPartSource: 'llm' }));
  book.chapters.forEach((chapter, index) => {
    if (index > 3) return;
    chapter.segments = V.units(chapter.text).map(unit => ({
      ...unit,
      speaker: /你终于来了|那就先听|故事总要/.test(unit.text) ? '沈知夏' : /信里说|从第一页/.test(unit.text) ? '顾青' : '旁白',
      confidence: 1, annotationStatus: 'complete', emotion: '自然', scene: '雨天的旧书店',
      delivery: '自然、连贯地讲述，保留原文的语气。', directionVersion: 1,
      audio: index < 2 || unit.id < 7 ? `demo-${index}-${unit.id}.wav` : null,
      durMs: 4200 + unit.text.length * 180, qualityStatus: 'passed',
    }));
    chapter.promptMode = 'director';
    chapter.status = index < 2 ? 'ready' : 'annotated';
    if (index < 2) {
      chapter.audio = `demo-chapter-${index}.wav`;
      chapter.duration = chapter.segments.reduce((total, segment) => total + segment.durMs, 0) / 1000;
    }
  });
  engine.state.lastPlayback = { bookId: book.id, chapterId: book.chapters[0].id, position: 28000, at: Date.now(), completed: false };
  return { state: JSON.parse(JSON.stringify(engine.state)), book };
}

const SCREENS = {
  shelf: async () => {},
  detail: async ({ act, book }) => act('book:' + book.id),
  annotated: async ({ act, book }) => { await act('book:' + book.id); await act('read:' + book.chapters[0].id); await act('go:annotated'); },
  listen: async ({ act, book }) => { await act('book:' + book.id); await act('read:' + book.chapters[0].id); await act('go:listen'); },
  catalog: async ({ act, book, page }) => { await SCREENS.listen({ act, book, page }); await act('playercatalog'); },
  roles: async ({ act, book }) => { await act('book:' + book.id); await act('go:roles'); },
  voices: async ({ act }) => act('go:voices'),
  tasks: async ({ act, page, book }) => {
    await page.evaluate(({ bookId, chapterIds, total }) => {
      bajiaoEngine.state.tasks = [
        { id: 'demo-producing', bookId, chapterId: chapterIds[2], status: 'running', phase: '正在合成语音', done: 7, total, created: Date.now() - 5000, prio: 2 },
        { id: 'demo-queued', bookId, chapterId: chapterIds[3], status: 'queued', phase: '等待制作', done: 0, total, created: Date.now(), prio: 1 },
        { id: 'demo-waiting', bookId, chapterId: chapterIds[4], status: 'waiting', message: '2 个新角色还没有配音', done: 0, total, created: Date.now(), prio: 0 },
      ];
      renderApp();
    }, { bookId: book.id, chapterIds: book.chapters.map(chapter => chapter.id), total: book.chapters[0].segments.length });
    await act('go:tasks');
  },
  stream: async ({ act, page, book }) => {
    await page.evaluate(({ bookId, chapterIds, total }) => {
      bajiaoEngine.state.tasks = [
        { id: 'demo-stream', bookId, chapterId: chapterIds[2], status: 'running', phase: '正在合成语音', done: 7, total, created: Date.now() - 5000, prio: 3 },
        { id: 'demo-next', bookId, chapterId: chapterIds[3], status: 'queued', phase: '等待制作', done: 0, total, created: Date.now(), prio: 2 },
        { id: 'demo-confirm', bookId, chapterId: chapterIds[4], status: 'waiting', message: '2 个新角色还没有配音', done: 0, total, created: Date.now(), prio: 1 },
      ];
      renderApp();
    }, { bookId: book.id, chapterIds: book.chapters.map(chapter => chapter.id), total: book.chapters[2].segments.length });
    await act('book:' + book.id); await act('read:' + book.chapters[2].id); await act('makeandlisten');
    await page.locator('main[data-page="listen"]').waitFor();
  },
  queue: async ({ act, page, book }) => { await SCREENS.stream({ act, page, book }); await act('playerqueue'); },
  settings: async ({ act }) => act('go:settings'),
  appearance: async ({ act }) => { await act('go:settings'); await act('go:readerpolicy'); },
};

async function main() {
  const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCREENS);
  fs.mkdirSync(out, { recursive: true });
  const { state, book } = await demoState();
  const errors = [], modelCalls = [];
  const server = http.createServer((request, response) => {
    const file = path.resolve(assets, '.' + (request.url === '/' ? '/index.html' : request.url.split('?')[0]));
    if (!file.startsWith(assets + path.sep) || !fs.existsSync(file)) return response.writeHead(404).end();
    const mime = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2' };
    response.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    response.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    for (const theme of ['light', 'dark']) for (const name of wanted) {
      const page = await browser.newPage({ viewport: { width: 393, height: 873 }, deviceScaleFactor: 2, locale: 'zh-CN', colorScheme: theme });
      page.setDefaultTimeout(8000);
      page.on('pageerror', error => errors.push(`${theme}/${name}: ${error.message}`));
      await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
      let playback = ['listen', 'catalog'].includes(name) ? { id: book.chapters[0].audio, playing: true, position: 28_000 } : { id: '', playing: false, position: 0 };
      await page.exposeFunction('themeNative', async (id, action, raw) => {
        const payload = JSON.parse(raw || '{}');
        let result = true;
        if (action === 'load') result = { state: JSON.parse(JSON.stringify(state)), llmConfigured: true, ttsConfigured: true };
        else if (action === 'playbackState') result = { ...playback };
        else if (action === 'networkState') result = 'wifi';
        else if (action === 'audioDurations') result = {};
        else if (action === 'play') playback = { id: payload.id, playing: !payload.startPaused, position: payload.position || 0 };
        else if (action === 'loadChapter') result = state.books.flatMap(item => item.chapters).find(chapter => chapter.id === payload.chapterId);
        else if (['request', 'testModelConfiguration', 'testTtsConfiguration'].includes(action)) { modelCalls.push(action); return; }
        if (!page.isClosed()) await page.evaluate(value => window.nativeResult(value), { id, result }).catch(() => {});
      });
      await page.addInitScript(() => { window.Native = { call: (...args) => window.themeNative(...args) }; });
      await page.goto(origin);
      await page.waitForFunction(() => window.bajiaoEngine);
      const act = action => page.locator(`[data-act="${action}"]`).first().click();
      await SCREENS[name]({ act, page, book });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(500);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme, `${name}: system ${theme} is followed`);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${theme}/${name}: horizontal overflow`);
      await page.screenshot({ path: path.join(out, `${theme}-${name}.png`), animations: 'disabled' });
      await page.close();
    }
    assert.deepEqual(modelCalls, []);
    assert.deepEqual(errors, []);
    console.log(`Captured ${wanted.length * 2} screens in ${path.relative(root, out)}`);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
