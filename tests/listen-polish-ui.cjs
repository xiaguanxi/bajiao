// Verify continuous streaming playback stability (no play/pause flicker),
// smooth sliding sentence highlight transitions, and ±15s icon geometry.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const V = require('../app/src/main/assets/core.js');

(async () => {
  const root = path.resolve('app/src/main/assets');
  const out = path.resolve('artifacts/listen-polish');
  fs.mkdirSync(out, { recursive: true });

  const engine = new V.Engine({ saveState: async () => {} });
  engine.state.settings.autoProduceUpcoming = false;
  const lines = [
    '山里的雨刚停，雾气从松林深处缓缓升起。',
    '“你终于来了。”沈砚推开木门，声音低沉而温润。',
    '“这封信是谁寄来的？”林晚抬起头，眼里闪过一丝诧异，随即又恢复了平静。',
    '廊下的铜铃被山风轻轻吹动，发出一串清脆而悠远的回响。',
    '“先屋里坐吧，外头风大，详细经过我慢慢讲给你听。”',
    '桌上的茶已经温了，水汽在昏黄的灯光里打着旋儿散开。',
    '窗外远山如黛，一层层没入渐浓的暮色之中。',
    '“三年前离开雾山时，我没想过还会再回来。”',
  ];
  const book = await engine.addBook('雾山来信', '第一章 山中来信\n' + lines.join('\n'));
  book.characters = [
    { name: '旁白', voice: 'preset:白桦' },
    { name: '沈砚', voice: 'preset:白桦' },
    { name: '林晚', voice: 'preset:茉莉' },
  ];
  const ch = book.chapters[0];
  ch.segments = lines.map((text, id) => ({
    id,
    text,
    speaker: text.startsWith('“') ? (id % 2 ? '沈砚' : '林晚') : '旁白',
    confidence: 1,
    annotationStatus: 'complete',
    durMs: 8000,
    audio: id < 5 ? `seg-${id}.wav` : null,
  }));
  ch.status = 'annotated';
  const state = JSON.parse(JSON.stringify(engine.state));
  state.tasks = [{
    id: 't-stream', bookId: book.id, chapterId: ch.id,
    status: 'running', phase: '合成语音', done: 5, total: lines.length, created: 1, prio: 1,
  }];

  let playback = { id: '', playing: false, position: 0 };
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
    page.on('pageerror', e => errors.push(e.message));

    await page.exposeFunction('polishNative', async (id, action, raw) => {
      const p = JSON.parse(raw || '{}');
      let result = true;
      if (action === 'load') {
        result = { state, llmConfigured: true, ttsConfigured: true };
      } else if (action === 'playbackState') {
        result = { ...playback };
      } else if (action === 'networkState') {
        result = 'wifi';
      } else if (action === 'audioDurations') {
        result = {};
      } else if (action === 'play') {
        // Simulate realistic Android gapBefore() I/O + async startService + prepareAsync latency.
        await new Promise(r => setTimeout(r, 70));
        const nextId = p.id, nextPos = p.position || 0, wantPlaying = !p.startPaused;
        setTimeout(() => {
          playback = { id: nextId, playing: false, position: nextPos };
          setTimeout(() => {
            if (playback.id === nextId) playback = { id: nextId, playing: wantPlaying, position: nextPos };
          }, 80);
        }, 40);
      } else if (action === 'playback') {
        if (p.op === 'pause') playback.playing = false;
        else if (p.op === 'resume') playback.playing = true;
        else if (p.op === 'seek') playback.position = p.value;
      } else if (action === 'request') {
        return;
      }
      if (!page.isClosed()) await page.evaluate(v => window.nativeResult(v), { id, result }).catch(() => {});
    });
    await page.addInitScript(() => { window.Native = { call: (...args) => window.polishNative(...args) }; });

    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForFunction(() => window.bajiaoEngine);
    await page.evaluate(() => { window.bajiaoEngine.kick = async () => {}; });

    const act = a => page.locator(`[data-act="${a}"]`).first().click();
    await act('book:' + book.id);
    await act('read:' + ch.id);
    await act('makeandlisten');
    await page.locator('main[data-page="listen"]').waitFor();

    // Start streaming playback on sentence 0.
    await act('playchapter');
    await page.waitForFunction(() => document.querySelector('#playBtn')?.dataset.playing === 'true');
    await page.waitForTimeout(250);

    // 1. Observe #playBtn across consecutive sentence completions + background synthesis renders.
    await page.evaluate(() => {
      const btn = document.getElementById('playBtn');
      window.__playSnapshots = [];
      const record = () => {
        const icon = btn.querySelector('svg')?.getAttribute('data-lucide') || '';
        window.__playSnapshots.push({
          playing: btn.dataset.playing,
          label: btn.getAttribute('aria-label'),
          icon,
        });
      };
      window.__playObs = new MutationObserver(record);
      window.__playObs.observe(btn, { attributes: true, childList: true, subtree: true });
    });

    // Advance seg 0 -> seg 1 -> seg 2 while background production finishes seg 5.
    await page.evaluate(() => window.onNativePlaybackAction('completion', 8000, 'seg-0.wav'));
    await page.waitForFunction(() => document.querySelector('.vc-transcript-line.active')?.dataset.segstream === '1');
    await page.waitForTimeout(250);

    // Background synthesis tick during playback must not flicker #playBtn or detach cursor/lines.
    const keptBefore = await page.evaluate(() => ({
      cursor: !!document.querySelector('#transcriptPanel > .vc-transcript-cursor'),
      activeEl: document.querySelector('.vc-transcript-line.active')?.dataset.segstream,
    }));
    await page.evaluate(() => {
      window.__savedCursor = document.querySelector('#transcriptPanel > .vc-transcript-cursor');
      window.__savedLine1 = document.querySelector('[data-segstream="1"]');
      const e = window.bajiaoEngine, c = e.state.books[0].chapters[0];
      c.segments[5].audio = 'seg-5.wav';
      e.state.tasks[0].done = 6;
      e.touch(c);
      return e.persist();
    });
    await page.waitForTimeout(150);

    await page.evaluate(() => window.onNativePlaybackAction('completion', 8000, 'seg-1.wav'));
    await page.waitForFunction(() => document.querySelector('.vc-transcript-line.active')?.dataset.segstream === '2');
    await page.waitForTimeout(450);

    const flickerReport = await page.evaluate(() => {
      window.__playObs.disconnect();
      return {
        snapshots: window.__playSnapshots,
        flickers: window.__playSnapshots.filter(s => s.playing !== 'true' || s.label !== '暂停' || s.icon === 'play'),
        cursorKept: window.__savedCursor?.isConnected === true,
        lineKept: window.__savedLine1?.isConnected === true,
      };
    });
    assert.equal(flickerReport.flickers.length, 0, 'play button flickered during continuous streaming: ' + JSON.stringify(flickerReport));
    assert(flickerReport.cursorKept, 'highlight cursor survives background synthesis render');
    assert(flickerReport.lineKept, 'transcript line survives background synthesis render');
    console.log('PASS zero play/pause button flicker during continuous streaming (snapshots=' + flickerReport.snapshots.length + ')');

    // 2. Verify sliding highlight cursor alignment, transition CSS, and zero churn on steady polls.
    const cursorCheck = await page.evaluate(() => {
      const panel = document.getElementById('transcriptPanel');
      const cursor = panel.querySelector(':scope > .vc-transcript-cursor');
      const active = panel.querySelector('.vc-transcript-line.active');
      const cr = cursor.getBoundingClientRect(), ar = active.getBoundingClientRect();
      const cs = getComputedStyle(cursor);
      const tcs = getComputedStyle(active.querySelector('.vc-transcript-text'));
      return {
        visible: cursor.classList.contains('is-visible'),
        topDiff: Math.abs(cr.top - ar.top),
        leftDiff: Math.abs(cr.left - ar.left),
        widthDiff: Math.abs(cr.width - ar.width),
        heightDiff: Math.abs(cr.height - ar.height),
        transitionProp: cs.transitionProperty,
        transitionDur: cs.transitionDuration,
        textTransition: tcs.transitionProperty,
      };
    });
    assert(cursorCheck.visible, 'cursor is visible');
    assert(cursorCheck.topDiff < 1.5 && cursorCheck.heightDiff < 1.5 && cursorCheck.widthDiff < 1.5, 'cursor matches active sentence bounds: ' + JSON.stringify(cursorCheck));
    assert(cursorCheck.transitionProp.includes('transform') && cursorCheck.transitionProp.includes('height'), 'cursor animates transform and height: ' + cursorCheck.transitionProp);

    await page.evaluate(() => {
      window.__cursorMutations = 0;
      const cursor = document.querySelector('#transcriptPanel > .vc-transcript-cursor');
      window.__cursorObs = new MutationObserver(list => { window.__cursorMutations += list.length; });
      window.__cursorObs.observe(cursor, { attributes: true });
    });
    await page.waitForTimeout(400);
    const steadyMutations = await page.evaluate(() => { window.__cursorObs.disconnect(); return window.__cursorMutations; });
    assert.equal(steadyMutations, 0, 'steady-state polls cause zero cursor DOM mutations');
    console.log('PASS sliding highlight cursor aligned & zero steady-state churn');

    // 3. Verify ±15s icons geometry, centering, and seek functionality.
    const seekIconCheck = await page.evaluate(() => {
      const inspect = sel => {
        const btn = document.querySelector(sel);
        const svg = btn.querySelector('svg.vc-seek-svg');
        const paths = svg ? Array.from(svg.querySelectorAll('path')) : [];
        const br = btn.getBoundingClientRect(), sr = svg.getBoundingClientRect();
        const nums = paths.slice(2).map(p => p.getBBox());
        const ring = paths[0].getBBox();
        const numCenterY = (Math.min(...nums.map(b => b.y)) + Math.max(...nums.map(b => b.y + b.height))) / 2;
        const ringCenterY = ring.y + ring.height / 2;
        const numCenterX = (Math.min(...nums.map(b => b.x)) + Math.max(...nums.map(b => b.x + b.width))) / 2;
        const ringCenterX = ring.x + ring.width / 2;
        return {
          hasSpan: !!btn.querySelector('span'),
          btnSize: [br.width, br.height],
          svgSize: [sr.width, sr.height],
          svgCentered: Math.abs((sr.left + sr.width / 2) - (br.left + br.width / 2)) < 0.6 && Math.abs((sr.top + sr.height / 2) - (br.top + br.height / 2)) < 0.6,
          numOffsetX: +(numCenterX - ringCenterX).toFixed(2),
          numOffsetY: +(numCenterY - ringCenterY).toFixed(2),
        };
      };
      return { back: inspect('[data-act="seekback"]'), forward: inspect('[data-act="seekforward"]') };
    });
    for (const [k, info] of Object.entries(seekIconCheck)) {
      assert.equal(info.hasSpan, false, k + ' uses unified SVG without offset span');
      assert(info.svgCentered, k + ' SVG centered in button: ' + JSON.stringify(info));
      assert(Math.abs(info.numOffsetX) < 0.6, k + ' "15" horizontally centered in ring: ' + JSON.stringify(info));
      assert(info.numOffsetY >= -0.2 && info.numOffsetY <= 1.0, k + ' "15" optically centered (not high) in ring: ' + JSON.stringify(info));
    }
    console.log('PASS ±15s icons centered & balanced:', JSON.stringify(seekIconCheck));

    // Capture screenshots in Light (纸墨) and Dark (夜读) themes for visual review.
    await page.screenshot({ path: path.join(out, 'listen-light.png') });
    await page.locator('.vc-ctlbar').screenshot({ path: path.join(out, 'ctlbar-light.png') });

    await page.evaluate(() => { window.bajiaoEngine.state.settings.appTheme = 'dark'; return window.bajiaoEngine.persist(); });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(out, 'listen-dark.png') });
    await page.locator('.vc-ctlbar').screenshot({ path: path.join(out, 'ctlbar-dark.png') });

    // Verify manual pause still flips playBtn cleanly to paused.
    await act('playchapter');
    await page.waitForFunction(() => document.querySelector('#playBtn')?.dataset.playing === 'false');
    assert.equal(await page.locator('#playBtn').getAttribute('aria-label'), '播放');
    console.log('PASS manual pause flips button cleanly to 播放');

    // Verify seekforward & seekback still work in streaming mode (each seg is 8000ms: seg2@0 + 15000ms = seg3@7000ms).
    await act('seekforward');
    await page.waitForTimeout(250);
    assert.equal(playback.id, 'seg-3.wav', 'seekforward +15s advances from seg 2 to seg 3');
    await act('seekback');
    await page.waitForTimeout(250);
    assert.equal(playback.id, 'seg-2.wav', 'seekback -15s returns to seg 2');
    console.log('PASS ±15s seek actions work');

    assert.deepEqual(errors, [], 'no page errors');
    console.log('PASS all listen-polish-ui checks');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
