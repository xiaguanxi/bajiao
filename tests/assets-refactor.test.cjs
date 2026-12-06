const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ASSETS = path.resolve(__dirname, '../app/src/main/assets');

test('index.html references only existing assets and 3 consolidated stylesheets', () => {
  const html = fs.readFileSync(path.join(ASSETS, 'index.html'), 'utf8');
  const cssLinks = [...html.matchAll(/<link[^>]+href="([^"]+\.css)"/g)].map((m) => m[1]);
  const jsLinks = [...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => m[1]);

  assert.deepEqual(cssLinks, ['theme.css', 'app.css', 'settings-ui.css']);
  for (const file of [...cssLinks, ...jsLinks]) {
    assert(fs.existsSync(path.join(ASSETS, file)), `missing asset referenced by index.html: ${file}`);
  }
  assert(jsLinks.indexOf('text-utils.js') < jsLinks.indexOf('core.js'), 'text-utils.js must load before core.js');
  assert(jsLinks.indexOf('voice-matching.js') < jsLinks.indexOf('core.js'), 'voice-matching.js must load before core.js');

  let totalImportant = 0;
  for (const file of cssLinks) {
    const css = fs.readFileSync(path.join(ASSETS, file), 'utf8');
    let depth = 0;
    for (const ch of css) {
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      assert(depth >= 0, `unbalanced closing brace in ${file}`);
    }
    assert.equal(depth, 0, `unbalanced braces in ${file}`);
    totalImportant += (css.match(/!important/g) || []).length;
  }
  assert(totalImportant <= 25, `expected <= 25 !important declarations across CSS, found ${totalImportant}`);
});

test('subsetted lucide.js stays lightweight and covers every icon used in assets', () => {
  const lucidePath = path.join(ASSETS, 'lucide.js');
  const size = fs.statSync(lucidePath).size;
  assert(size < 32 * 1024, `expected subsetted lucide.js < 32 KB, got ${size} bytes`);

  const lucide = require(lucidePath);
  assert.equal(typeof lucide.createElement, 'function');
  assert.equal(typeof lucide.createIcons, 'function');
  assert.equal(typeof lucide.icons, 'object');

  const toPascal = (name) => name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
  const used = new Set();
  for (const f of fs.readdirSync(ASSETS)) {
    if (!f.endsWith('.js') || f === 'lucide.js') continue;
    const src = fs.readFileSync(path.join(ASSETS, f), 'utf8');
    for (const m of src.matchAll(/\b(?:I|icon|menu)\(\s*['"]([a-z0-9-]+)['"]/g)) used.add(m[1]);
    for (const m of src.matchAll(/data-lucide=['"]([a-z0-9-]+)['"]/g)) used.add(m[1]);
  }
  // Also explicitly verify dynamic nav & settings home icons
  for (const name of ['library', 'audio-lines', 'list-checks', 'settings-2', 'brain-circuit', 'clapperboard', 'workflow', 'wifi', 'type', 'hard-drive', 'wand-sparkles']) {
    used.add(name);
  }
  for (const name of used) {
    assert(lucide.icons[toPascal(name)], `icon "${name}" (${toPascal(name)}) missing from subsetted lucide.js`);
  }
});

test('extracted text-utils.js and voice-matching.js work standalone and match core.js re-exports', () => {
  const textUtils = require(path.join(ASSETS, 'text-utils.js'));
  const voiceMatching = require(path.join(ASSETS, 'voice-matching.js'));
  const core = require(path.join(ASSETS, 'core.js'));

  assert.equal(core.units, textUtils.units);
  assert.equal(core.splitChapters, textUtils.splitChapters);
  assert.equal(core.computeSegmentTimestamps, textUtils.computeSegmentTimestamps);
  assert.equal(core.voiceDemographics, voiceMatching.voiceDemographics);
  assert.equal(core.voiceConflict, voiceMatching.voiceConflict);
  assert.equal(core.isBitPart, voiceMatching.isBitPart);
});
