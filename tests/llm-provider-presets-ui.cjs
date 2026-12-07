// End-to-end UI & visual verification for built-in LLM presets (API-key-only), per-provider isolation, and multi-custom providers.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'D:/Dependencies/packages/npm/node_modules/playwright');
const V = require('../app/src/main/assets/core.js');

const root = path.resolve('app/src/main/assets');
const out = path.resolve('artifacts/llm-provider-presets');
const copy = v => JSON.parse(JSON.stringify(v));

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const seed = new V.Engine({ saveState: async () => {} });
  seed.state.settings.autoCheckUpdates = false;
  let state = copy(seed.state);
  const vault = { llmProviders: {} };
  const calls = [];
  const errors = [];

  const summaryOf = () => {
    const outMap = {};
    for (const [id, entry] of Object.entries(vault.llmProviders)) {
      const hasKey = !!(entry.key && entry.key.trim());
      const hasHdr = Array.isArray(entry.headers) && entry.headers.length > 0;
      outMap[id] = {
        configured: hasKey || hasHdr,
        keyConfigured: hasKey,
        headers: copy(entry.headers || []),
        base: entry.base || ''
      };
    }
    return outMap;
  };

  const activeSummary = () => {
    const pid = state.settings.llmProvider || 'other';
    const sum = summaryOf();
    const active = sum[pid] || { configured: false, keyConfigured: false, headers: [] };
    return {
      llmConfigured: active.configured,
      llmKeyConfigured: active.keyConfigured,
      llmHeaders: copy(active.headers),
      llmProviders: sum,
      ttsConfigured: false,
      ttsProviders: {}
    };
  };

  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + (req.url === '/' ? '/index.html' : req.url.split('?')[0]));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
    res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html');
    res.end(fs.readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));

  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 873 }, colorScheme: 'light' });
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.message));

    await page.exposeFunction('fixtureNative', async (id, action, payload) => {
      const p = JSON.parse(payload || '{}');
      calls.push({ action, p });
      let result = true, error = null;
      try {
        if (action === 'load') {
          result = { state: copy(state), ...activeSummary(), version: '0.9.0' };
        } else if (action === 'saveSnapshot') {
          state = JSON.parse(p.header);
        } else if (action === 'networkState') {
          result = 'wifi';
        } else if (action === 'playbackState') {
          result = { playing: false, position: 0 };
        } else if (action === 'saveModelConfiguration') {
          Object.assign(state.settings, copy(p.patch));
          const pid = state.settings.llmProvider || 'other';
          const prev = copy(vault.llmProviders[pid] || {});
          if (p.credential.operation === 'replace') prev.key = p.credential.key;
          if (p.credential.operation === 'clear') delete prev.key;
          if (Array.isArray(p.credential.headers)) prev.headers = copy(p.credential.headers);
          prev.base = state.settings.llmBase || '';
          vault.llmProviders[pid] = prev;
          if (Array.isArray(p.credential.deleteProviders)) {
            for (const delId of p.credential.deleteProviders) {
              if (delId !== pid) delete vault.llmProviders[delId];
            }
          }
          result = activeSummary();
        } else if (action === 'testModelConfiguration') {
          if (p.settings.llmProtocol === 'responses') {
            result = { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: '{"ok":true}' }] }] };
          } else if (p.settings.llmProtocol === 'anthropic') {
            result = { content: [{ type: 'text', text: '{"ok":true}' }], stop_reason: 'end_turn' };
          } else {
            result = { choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }] };
          }
        } else if (action === 'listModels') {
          result = ['fetched-model-1', 'fetched-model-2'];
        } else if (action === 'openHelpLink') {
          result = true;
        }
      } catch (e) {
        error = { message: e.message, status: 0, retryable: false };
      }
      if (!page.isClosed()) await page.evaluate(v => window.nativeResult(v), { id, result: error ? null : result, error });
    });

    await page.addInitScript(() => { window.Native = { call: (...args) => window.fixtureNative(...args) }; });
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForFunction(() => window.bajiaoEngine);

    const act = a => page.locator(`[data-act="${a}"]`).first().click();
    const chooseProvider = async label => {
      await act('settingspick:llmProvider');
      await page.locator('.settings-picker').getByRole('button', { name: label, exact: true }).click();
    };
    const save = async () => {
      await act('settingssave');
      await page.waitForFunction(() => document.querySelector('[data-act="settingssave"]')?.disabled);
    };
    const setTheme = async mode => {
      await page.emulateMedia({ colorScheme: mode });
      await page.evaluate(m => { window.bajiaoEngine.state.settings.appTheme = m; window.renderApp(); }, mode);
      await page.waitForTimeout(260);
    };
    const checkNoOverflow = async label => {
      for (const width of [320, 393, 768]) {
        await page.setViewportSize({ width, height: 873 });
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `overflow on ${label} at ${width}px`);
      }
      await page.setViewportSize({ width: 393, height: 873 });
    };

    // 1. Open LLM settings & inspect grouped provider picker
    await act('go:settings');
    await act('go:llm');
    await act('settingspick:llmProvider');
    assert.equal(await page.locator('.settings-picker-group').count(), 3);
    assert.equal(await page.locator('.settings-picker-option').count(), 11); // 10 built-ins + 1 default custom ('other')
    await page.locator('.settings-picker').getByRole('button', { name: 'DeepSeek', exact: true }).click();

    // Built-in DeepSeek: only API key needed; base & protocol tucked inside closed Advanced
    assert.equal(await page.locator('#llmModel').inputValue(), 'deepseek-chat');
    assert.equal(await page.locator('.settings-advanced').evaluate(el => el.open), false);
    assert.equal(await page.locator('#llmBase').isVisible(), false);
    await page.locator('#llmKey').fill('sk-deepseek-123');
    await act('settingstest');
    await page.getByText('测试成功', { exact: true }).waitFor();
    const dsTest = calls.filter(c => c.action === 'testModelConfiguration').at(-1);
    assert.equal(dsTest.p.body.model, 'deepseek-chat');
    assert.equal(dsTest.p.body.temperature, 0.3);
    assert.equal(dsTest.p.body.max_tokens, 12000);
    await save();
    assert.equal(vault.llmProviders.deepseek.key, 'sk-deepseek-123');
    // Verify top pill toast does not overlap the bottom save dock & Save button gives inline feedback
    assert.match(await page.locator('[data-act="settingssave"]').innerText(), /已保存/);
    const toastBox = await page.locator('#toast').boundingBox();
    const dockBox = await page.locator('.settings-save').boundingBox();
    assert(toastBox && toastBox.y < 80 && toastBox.y + toastBox.height < dockBox.y, `toast should sit cleanly at top without overlapping dock: ${JSON.stringify({ toastBox, dockBox })}`);
    const zCheck = await page.evaluate(() => ({
      toast: Number(getComputedStyle(document.querySelector('#toast')).zIndex),
      busy: Number(getComputedStyle(document.querySelector('#busy')).zIndex),
      nav: Number(getComputedStyle(document.querySelector('.vc-nav')).zIndex)
    }));
    assert(zCheck.toast > zCheck.busy && zCheck.busy > zCheck.nav, `invalid z-index hierarchy: ${JSON.stringify(zCheck)}`);
    await checkNoOverflow('llm-builtin-deepseek');
    await setTheme('light');
    await page.screenshot({ path: path.join(out, 'llm-builtin-light.png') });
    await setTheme('dark');
    await page.screenshot({ path: path.join(out, 'llm-builtin-dark.png') });
    await setTheme('light');

    // Verify Settings home summary reflects provider + model + configured
    await act('back');
    await page.locator('main[data-page="settings"]').waitFor();
    assert.match(await page.locator('[data-act="go:llm"]').innerText(), /DeepSeek · deepseek-chat · 已配置/);

    // 2. Built-in Qwen endpoint pills & reset to default base in Advanced
    await act('go:llm');
    await chooseProvider('通义千问（百炼）');
    assert.equal(await page.locator('#llmModel').inputValue(), 'qwen-plus');
    await page.locator('.settings-advanced > summary').click();
    assert.equal(await page.locator('#llmBase').inputValue(), 'https://dashscope.aliyuncs.com/compatible-mode/v1');
    await act('settingsllmendpoint:1');
    assert.equal(await page.locator('#llmBase').inputValue(), 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1');
    await page.screenshot({ path: path.join(out, 'llm-advanced-light.png'), fullPage: true });
    await act('settingsllmresetbase');
    assert.equal(await page.locator('#llmBase').inputValue(), 'https://dashscope.aliyuncs.com/compatible-mode/v1');

    // 3. Configure Anthropic (native protocol) & verify per-provider isolation with DeepSeek
    await chooseProvider('Anthropic');
    assert.equal(await page.locator('#llmModel').inputValue(), 'claude-sonnet-4-5');
    await page.locator('#llmKey').fill('sk-ant-456');
    await act('settingstest');
    await page.getByText('测试成功', { exact: true }).waitFor();
    const antTest = calls.filter(c => c.action === 'testModelConfiguration').at(-1);
    assert.equal(antTest.p.settings.llmProtocol, 'anthropic');
    assert(antTest.p.body.system);
    await save();
    assert.equal(vault.llmProviders.anthropic.key, 'sk-ant-456');
    assert.equal(vault.llmProviders.deepseek.key, 'sk-deepseek-123');

    // Switch back to DeepSeek: key already configured, test & save work without re-entering API Key!
    await chooseProvider('DeepSeek');
    assert.match(await page.locator('.settings-key-status').innerText(), /已配置/);
    await act('settingstest');
    await page.getByText('测试成功', { exact: true }).waitFor();
    await save();

    // 4. Create TWO independent custom providers (multi-custom)
    await act('settingspick:llmProvider');
    await page.locator('[data-add-custom="true"]').click();
    await page.locator('#setting-llmProviderName').fill('我的中转站 A');
    await page.locator('#llmBase').fill('https://relay-a.example/v1');
    await page.locator('#llmKey').fill('sk-relay-a');
    await act('settingsheaderadd');
    await page.locator('#settings-header-name-0').fill('X-Relay-A');
    await page.locator('#settings-header-value-0').fill('hdr-secret-a');
    await page.locator('#llmModel').fill('relay-model-a');
    await save();

    await act('settingsllmaddcustom');
    await page.locator('#setting-llmProviderName').fill('公司网关 B');
    await act('settingspick:llmProtocol');
    await page.locator('.settings-picker').getByRole('button', { name: 'OpenAI Responses', exact: true }).click();
    await page.locator('#llmBase').fill('https://relay-b.example/v1');
    await page.locator('#llmKey').fill('sk-relay-b');
    await page.locator('#llmModel').fill('relay-model-b');
    await act('settingstest');
    await page.getByText('测试成功', { exact: true }).waitFor();
    const relayBTest = calls.filter(c => c.action === 'testModelConfiguration').at(-1);
    assert.equal(relayBTest.p.body.store, false);
    assert(relayBTest.p.body.input);
    await save();

    await checkNoOverflow('llm-custom');
    await setTheme('light');
    await page.screenshot({ path: path.join(out, 'llm-custom-light.png'), fullPage: true });
    await setTheme('dark');
    await page.screenshot({ path: path.join(out, 'llm-custom-dark.png'), fullPage: true });
    await setTheme('light');

    // Open picker and screenshot grouped list with badges + multiple custom providers
    await act('settingspick:llmProvider');
    await page.locator('.settings-picker').waitFor();
    assert.equal(await page.locator('.settings-picker-badge').count(), 4); // DeepSeek, Anthropic, Relay A, Gateway B
    await page.screenshot({ path: path.join(out, 'llm-picker-light.png'), animations: 'disabled' });
    await page.keyboard.press('Escape');
    await setTheme('dark');
    await act('settingspick:llmProvider');
    await page.locator('.settings-picker').waitFor();
    await page.screenshot({ path: path.join(out, 'llm-picker-dark.png'), animations: 'disabled' });
    await page.locator('.settings-picker').getByRole('button', { name: '我的中转站 A', exact: true }).click();
    await setTheme('light');

    // Verify Relay A retained its base, model, key & custom header
    assert.equal(await page.locator('#llmBase').inputValue(), 'https://relay-a.example/v1');
    assert.equal(await page.locator('#llmModel').inputValue(), 'relay-model-a');
    assert.equal(await page.locator('#settings-header-value-0').inputValue(), 'hdr-secret-a');
    await save();

    // Reload and verify persistence
    await page.reload();
    await page.waitForFunction(() => window.bajiaoEngine);
    await act('go:settings');
    await act('go:llm');
    assert.equal(await page.locator('#llmBase').inputValue(), 'https://relay-a.example/v1');
    assert.equal(await page.locator('#settings-header-value-0').inputValue(), 'hdr-secret-a');

    // Delete custom provider '公司网关 B' -> removed from both llmProfiles & vault
    await chooseProvider('公司网关 B');
    await act('settingsllmremovecustom');
    await page.locator('[data-result="delete"]').click();
    await save();
    assert(!Object.hasOwn(vault.llmProviders, 'custom_2'));
    assert(Object.hasOwn(vault.llmProviders, 'custom_1'));
    assert(Object.hasOwn(vault.llmProviders, 'deepseek'));
    assert(Object.hasOwn(vault.llmProviders, 'anthropic'));

    assert.deepEqual(errors, []);
    console.log('PASS llm-provider-presets-ui: built-in 2-step setup, endpoint pills, per-provider key isolation, multi-custom CRUD, reload persistence, light/dark & 320/393/768px');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
