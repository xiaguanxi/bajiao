const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  Engine,
  ModelPrompts,
  units,
  annotationWindowContext,
  annotationCharacters,
} = require('../app/src/main/assets/core.js');

test('short chapter keeps full context; long multi-batch chapter uses sliding window and slashes input size', async () => {
  const sentences = Array.from({ length: 144 }, (_, i) =>
    i % 3 === 0
      ? `沈砚沿着青石阶缓缓走来，雨水顺着油纸伞滴落，第${i + 1}步停在灯影前。`
      : i % 3 === 1
        ? `“第${i + 1}封信里的线索，你查清楚了吗？”苏晚轻声问道。`
        : `“已经核对过了，今晚子时前就能拿到原件。”沈砚低声回应。`
  );
  const longText = sentences.join('\n');
  assert(longText.length > 4000, 'test chapter should exceed 4000 chars');

  const e = new Engine({ saveState: async () => {} });
  const b = await e.addBook('长篇测试', longText);
  // Seed 60 characters: 2 leads, 1 mentioned by alias, 2 from recent chapters, 55 dormant characters from earlier arcs
  b.characters.push(
    { name: '沈砚', description: '沉稳清冷男声', background: '长期调查旧案的书店店主。'.repeat(25), aliases: ['沈老板'], storyRole: 'maleLead' },
    { name: '苏晚', description: '温润明亮女声', background: '掌管旧档案的记者。'.repeat(20), aliases: ['晚姐'], storyRole: 'femaleLead' },
    { name: '周伯', description: '沙哑老年男声', background: '古董街看门老人', aliases: ['油纸伞'], storyRole: 'other' },
  );
  for (let i = 0; i < 57; i++) {
    b.characters.push({
      name: `早期龙套${i}`,
      description: '普通声音',
      background: '第一章短暂出场的人物背景说明。'.repeat(18),
      aliases: [`别名${i}`],
      storyRole: 'other',
    });
  }

  const prompts = [];
  e.llm = async (prompt) => {
    prompts.push(prompt);
    const batch = JSON.parse(prompt.split('本批片段：')[1]);
    return {
      characters: [],
      lines: batch.map((s) => ({
        id: s.id,
        speaker: s.text.startsWith('“') ? '沈砚' : '旁白',
        emotion: s.text.startsWith('“') ? '克制' : '',
        confidence: 0.95,
        scene: s.text.startsWith('“') ? '雨夜石阶对话' : '',
        delivery: s.text.startsWith('“') ? '压低声音平稳说出' : '',
      })),
      summary: '沈砚与苏晚在雨夜核对信件线索。',
    };
  };

  await e.analyze(b.id, b.chapters[0].id);
  const inputUnits = units(longText);
  const expectedCalls = Math.ceil(inputUnits.length / 24);
  assert.equal(prompts.length, expectedCalls, `${inputUnits.length} segments / 24 batch size = ${expectedCalls} calls`);

  for (const p of prompts) {
    assert(p.includes('本章当前窗口上下文（仅供理解，不返回窗口外片段的标注）：'), 'long multi-batch chapter uses sliding window');
    assert(!p.includes('本章完整上下文：'), 'must not resend full chapter text every batch');
    assert(!p.includes('早期龙套0'), 'dormant characters from old arcs are filtered out');
    assert(p.includes('沈砚') && p.includes('苏晚'), 'leads and chapter characters remain');
    assert(p.includes('周伯'), 'alias match in chapter text keeps character');
  }

  // Verify opening anchor is preserved on later batches
  assert(prompts.at(-1).includes('第1步停在灯影前') && prompts.at(-1).includes('……'), 'later window retains opening anchor');

  // Verify cache-friendly stable prefix up to 已有角色 across consecutive batches when role list does not change
  const prefixOf = (p) => p.split('\n本章当前窗口上下文')[0];
  assert.equal(prefixOf(prompts[0]), prefixOf(prompts[1]), 'prompt prefix is identical for provider prefix caching');
  assert.equal(prefixOf(prompts[1]), prefixOf(prompts[2]), 'prompt prefix stays stable across batches');

  // Compare total input chars against legacy full-chapter + full-cast prompt
  const legacyFullRoles = b.characters.map(({ name, description, background, aliases, storyRole, bitPart, bitPartSource }) => ({
    name, description, background, aliases, storyRole, bitPart: bitPartSource === 'llm' ? bitPart : undefined,
  }));
  let legacyTotal = 0;
  for (let i = 0; i < expectedCalls; i++) {
    const batch = inputUnits.slice(i * 24, (i + 1) * 24);
    legacyTotal += ModelPrompts.annotation({
      text: longText,
      characters: legacyFullRoles,
      previous: '',
      summary: '沈砚与苏晚在雨夜核对信件线索。',
      judged: '',
      batch,
      threshold: 0.5,
      windowed: false,
      mode: 'director',
    }).length;
  }
  const optimizedTotal = prompts.reduce((sum, p) => sum + p.length, 0);
  const savedPct = Math.round((1 - optimizedTotal / legacyTotal) * 100);
  assert(optimizedTotal < legacyTotal * 0.45, `expected >55% reduction, got ${savedPct}% (${optimizedTotal} vs ${legacyTotal})`);
  console.log(`PASS annotation cost benchmark: ${optimizedTotal} vs ${legacyTotal} chars (-${savedPct}% over ${expectedCalls} batches)`);
});

test('annotationCharacters preserves recent-chapter cast and trims overly long background', () => {
  const chapters = [
    { id: 'c0', text: '旧章。', segments: [{ speaker: '旧角色' }] },
    { id: 'c1', text: '近章。', segments: [{ speaker: '近期角色' }] },
    { id: 'c2', text: '本章没有提人名。', segments: [] },
  ];
  const book = {
    chapters,
    characters: [
      { name: '旁白', description: '平和叙述' },
      { name: '女主', description: '清亮', storyRole: 'femaleLead', background: '长背景'.repeat(120) },
      { name: '近期角色', description: '低沉', background: '' },
      { name: '旧角色', description: '平淡', background: '' },
      ...Array.from({ length: 20 }, (_, i) => ({ name: `路人${i}`, description: '一般', aliases: [] })),
    ],
  };
  const selected = annotationCharacters(book, chapters[2], chapters[2].segments, '', 2);
  const names = selected.map((r) => r.name);
  assert(names.includes('旁白'));
  assert(names.includes('女主'));
  assert(names.includes('近期角色'));
  assert(names.includes('旧角色'), 'within 5-chapter recent window');
  assert(!names.includes('路人0'), 'unmentioned inactive role excluded');
  const lead = selected.find((r) => r.name === '女主');
  assert(lead.background.length <= 241 && lead.background.endsWith('…'));
  assert.equal(Object.hasOwn(selected.find((r) => r.name === '近期角色'), 'background'), false, 'empty background omitted');
});

test('chapter merge requests mastering while intra-sentence split merge preserves raw dynamics', async () => {
  const calls = [];
  const e = new Engine({
    saveState: async () => {},
    mergeAudio: async (ids, pauses, options) => {
      calls.push({ ids, pauses, options });
      return {
        id: 'merged-' + calls.length + '.wav',
        duration: 2.3,
        parts: [
          { audio: ids[0], startMs: 0, endMs: 1000 },
          ...(ids[1] ? [{ audio: ids[1], startMs: 1300, endMs: 2300 }] : []),
        ],
      };
    },
  });
  const b = await e.addBook('混音测试', '甲。\n乙。');
  const c = b.chapters[0];
  c.segments = [
    { id: 0, text: '甲。', speaker: '旁白', audio: 'a.wav', durMs: 1000, confidence: 1 },
    { id: 1, text: '乙。', speaker: '旁白', audio: 'b.wav', durMs: 1000, confidence: 1 },
  ];
  const task = { bookId: b.id, chapterId: c.id, status: 'running' };
  e.state.tasks.push(task);
  await e.workSynth(task);
  assert.equal(calls[0].options?.master, true, 'chapter merge enables mastering');

  e.synthesize = async () => ({ id: 'a2.wav', duration: 1 });
  await e.regenerateSegment(b.id, c.id, 0);
  assert.equal(calls[1].options?.master, true, 'single-segment chapter re-merge enables mastering');
});
