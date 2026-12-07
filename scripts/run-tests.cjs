#!/usr/bin/env node
'use strict';

const { spawnSync } = require('node:child_process');
const path = require('node:path');

const UNIT_TESTS = [
  'tests/assets-refactor.test.cjs',
  'tests/llm-providers.test.cjs',
  'tests/settings-model.test.cjs',
  'tests/tts-adapters.test.cjs',
  'tests/model-pipeline.test.cjs',
  'tests/model-limits.test.cjs',
  'tests/app-updates.test.cjs',
  'tests/audio-quality.test.cjs',
  'tests/book-cover-colors.test.cjs',
  'tests/catalog-window.test.cjs',
  'tests/character-profiles.test.cjs',
  'tests/content-rejection.test.cjs',
  'tests/core.test.cjs',
  'tests/director.test.cjs',
  'tests/fast-director-mode.test.cjs',
  'tests/merge.test.cjs',
  'tests/net-retry.test.cjs',
  'tests/playback-checkpoint.test.cjs',
  'tests/playback-prompts.test.cjs',
  'tests/production-network.test.cjs',
  'tests/queue-priority.test.cjs',
  'tests/request-retries.test.cjs',
  'tests/role-voice-reuse.test.cjs',
  'tests/segment-prompts.test.cjs',
  'tests/split.test.cjs',
  'tests/voice-demographics.test.cjs',
  'tests/voice-policy.test.cjs'
];

const UI_TESTS = [
  'tests/llm-provider-presets-ui.cjs',
  'tests/model-connection-ui.cjs',
  'tests/settings-redesign-ui.cjs',
  'tests/settings-scroll-ui.cjs',
  'tests/secondary-pages-ui.cjs',
  'tests/roles-roster-ui.cjs',
  'tests/listen-polish-ui.cjs',
  'tests/reading-cleanup-ui.cjs',
  'tests/voice-library-edit-ui.cjs',
  'tests/voice-library-filters-ui.cjs',
  'tests/voice-quality-ui.test.cjs',
  'tests/app-update-ui.cjs',
  'tests/about-project-ui.cjs'
];

const suite = process.argv[2] || 'unit';
const list = suite === 'ui' ? UI_TESTS : suite === 'unit' ? UNIT_TESTS : null;
if (!list) {
  console.error(`Unknown test suite "${suite}". Use "unit" or "ui".`);
  process.exit(2);
}

const root = path.resolve(__dirname, '..');
const failed = [];
const started = Date.now();

for (const rel of list) {
  process.stdout.write(`\n=== ${rel} ===\n`);
  const res = spawnSync(process.execPath, [path.join(root, rel)], {
    cwd: root,
    stdio: 'inherit',
    env: process.env
  });
  if (res.status !== 0) {
    failed.push(rel);
  }
}

const elapsed = ((Date.now() - started) / 1000).toFixed(1);
console.log(`\n----------------------------------------`);
console.log(`Suite "${suite}": ${list.length - failed.length}/${list.length} passed in ${elapsed}s`);
if (failed.length) {
  console.error('Failed tests:\n  - ' + failed.join('\n  - '));
  process.exit(1);
}
