const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../app/src/main/assets/llm-providers.js');

test('built-in LLM provider registry exposes 10 presets plus custom slot with valid defaults', () => {
  const builtins = L.PROVIDERS.filter(p => !p.capabilities.isCustom);
  assert.equal(builtins.length, 10);
  const expectedIds = ['deepseek', 'qwen', 'zhipu', 'moonshot', 'minimax', 'mimo', 'openai', 'anthropic', 'gemini', 'openrouter'];
  assert.deepEqual(builtins.map(p => p.id), expectedIds);

  for (const p of builtins) {
    assert(L.validProviderId(p.id), `invalid id ${p.id}`);
    assert(L.isBuiltinId(p.id));
    assert(!L.isCustomId(p.id));
    assert(p.base.startsWith('https://'), `${p.id} must have https default base`);
    assert(p.defaultModel && p.models.includes(p.defaultModel), `${p.id} must include defaultModel in models`);
    assert(L.PROTOCOLS.some(([id]) => id === p.protocol), `${p.id} must use known protocol`);
  }

  const other = L.PROVIDERS.find(p => p.id === 'other');
  assert(other && other.capabilities.isCustom);
  assert(L.isCustomId('other'));
  assert(L.isCustomId('custom_1'));
});

test('customProviderIds and nextCustomId manage multiple custom profiles without colliding', () => {
  assert.deepEqual(L.customProviderIds({}, 'deepseek'), ['other']);
  assert.deepEqual(L.customProviderIds({ other: { llmProviderName: '默认网关' }, custom_1: { llmProviderName: '备用站' }, deepseek: { llmModel: 'deepseek-chat' } }, 'deepseek'), ['other', 'custom_1']);
  assert.equal(L.nextCustomId({}), 'custom_1');
  assert.equal(L.nextCustomId({ custom_1: {}, custom_2: {} }), 'custom_3');
  assert(L.validProviderId(L.nextCustomId({ custom_1: {} })));
});

test('protocol adapters build and parse OpenAI Chat, Responses, and Anthropic payloads', () => {
  const openaiBody = L.buildLlmRequest(
    { llmProvider: 'deepseek', llmProtocol: 'openai', llmModel: 'deepseek-chat' },
    { system: 'SYS', prompt: 'USR', maxTokens: 1024 }
  );
  assert.equal(openaiBody.model, 'deepseek-chat');
  assert.equal(openaiBody.max_tokens, 1024);
  assert.equal(openaiBody.temperature, 0.3);
  assert.equal(openaiBody.thinking, undefined);
  assert.equal(openaiBody.response_format, undefined);
  assert.deepEqual(L.parseLlmResponse({ llmProtocol: 'openai' }, { choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }] }), {
    text: '{"ok":true}', finishReason: 'stop', refused: false, errorMessage: ''
  });

  const reasonerBody = L.buildLlmRequest(
    { llmProvider: 'deepseek', llmProtocol: 'openai', llmModel: 'deepseek-reasoner' },
    { system: 'SYS', prompt: 'USR', maxTokens: 1024 }
  );
  assert.equal(reasonerBody.temperature, undefined);

  const mimoBody = L.buildLlmRequest(
    { llmProvider: 'mimo', llmProtocol: 'openai', llmModel: 'mimo-v2.5-pro' },
    { system: 'SYS', prompt: 'USR', maxTokens: 2048 }
  );
  assert.equal(mimoBody.max_completion_tokens, 2048);
  assert.equal(mimoBody.max_tokens, undefined);
  assert.deepEqual(mimoBody.thinking, { type: 'disabled' });
  assert.deepEqual(mimoBody.response_format, { type: 'json_object' });

  const minimaxBody = L.buildLlmRequest(
    { llmProvider: 'minimax', llmProtocol: 'openai', llmModel: 'MiniMax-M2.5' },
    { system: 'SYS', prompt: 'USR', maxTokens: 2048 }
  );
  assert.equal(minimaxBody.max_tokens, 2048);
  assert.deepEqual(minimaxBody.thinking, { type: 'disabled' });

  const o3Body = L.buildLlmRequest(
    { llmProvider: 'openai', llmProtocol: 'openai', llmModel: 'o3-mini' },
    { system: 'SYS', prompt: 'USR', maxTokens: 2048 }
  );
  assert.equal(o3Body.temperature, undefined);
  assert.equal(o3Body.max_completion_tokens, 2048);

  const responsesBody = L.buildLlmRequest(
    { llmProvider: 'openai', llmProtocol: 'responses', llmModel: 'gpt-4.1-mini' },
    { system: 'SYS', prompt: 'USR', maxTokens: 512 }
  );
  assert.deepEqual(responsesBody, { model: 'gpt-4.1-mini', instructions: 'SYS', input: 'USR', max_output_tokens: 512, store: false });
  assert.deepEqual(L.parseLlmResponse({ llmProtocol: 'responses' }, {
    status: 'completed',
    output: [{ type: 'reasoning', summary: [] }, { type: 'message', content: [{ type: 'output_text', text: '{"ok":true}' }] }]
  }), { text: '{"ok":true}', finishReason: 'completed', refused: false, errorMessage: '' });

  const anthropicBody = L.buildLlmRequest(
    { llmProvider: 'anthropic', llmProtocol: 'anthropic', llmModel: 'claude-sonnet-4-5' },
    { system: 'SYS', prompt: 'USR', maxTokens: 1000 }
  );
  assert.deepEqual(anthropicBody, { model: 'claude-sonnet-4-5', max_tokens: 1000, system: 'SYS', messages: [{ role: 'user', content: 'USR' }] });
  assert.deepEqual(L.parseLlmResponse({ llmProtocol: 'anthropic' }, {
    content: [{ type: 'text', text: '{"ok":true}' }],
    stop_reason: 'end_turn'
  }), { text: '{"ok":true}', finishReason: 'end_turn', refused: false, errorMessage: '' });
});

test('custom gateways retain legacy heuristic quirks for MiMo and MiniMax models', () => {
  const customMimo = L.buildLlmRequest(
    { llmProvider: 'custom_1', llmProtocol: 'openai', llmBase: 'https://proxy.example/v1', llmModel: 'mimo-v2.5-pro' },
    { system: 'S', prompt: 'P', maxTokens: 500 }
  );
  assert.equal(customMimo.max_completion_tokens, 500);
  assert.deepEqual(customMimo.thinking, { type: 'disabled' });
  assert.deepEqual(customMimo.response_format, { type: 'json_object' });
});

test('settings Draft switches built-in and multiple custom LLM providers while preserving per-provider profiles', () => {
  const S = require('../app/src/main/assets/settings-model.js');
  const s = S.normalize({ llmProvider: 'other', llmProviderName: '主网关', llmBase: 'https://gw1.example/v1', llmModel: 'm1', llmModels: ['m1'] });
  const draft = new S.Draft('llm', s, [{ name: 'X-Gw', value: 'sec1' }]);

  // Switch to built-in DeepSeek -> auto-fills default base, protocol, defaultModel, recommended models
  draft.switchLlmProvider('deepseek', []);
  assert.equal(draft.value.llmProvider, 'deepseek');
  assert.equal(draft.value.llmBase, 'https://api.deepseek.com/v1');
  assert.equal(draft.value.llmProtocol, 'openai');
  assert.equal(draft.value.llmModel, 'deepseek-chat');
  assert(draft.value.llmModels.includes('deepseek-chat'));
  assert(draft.value.llmModels.includes('deepseek-reasoner'));
  assert.equal(draft.value.llmProfiles.other.llmBase, 'https://gw1.example/v1');
  assert.equal(draft.value.llmProfiles.other.llmModel, 'm1');

  // Create a second custom provider
  const customId = draft.createCustomLlmProvider('备用代理');
  assert.equal(customId, 'custom_1');
  assert.equal(draft.value.llmProvider, 'custom_1');
  assert.equal(draft.value.llmProviderName, '备用代理');
  assert.equal(draft.value.llmBase, '');
  draft.set('llmBase', 'https://gw2.example/v1');
  draft.set('llmModel', 'm2');
  const checked = S.validate('llm', draft.value);
  assert(checked.valid, JSON.stringify(checked.errors));
  assert.equal(checked.value.llmProfiles.custom_1.llmBase, 'https://gw2.example/v1');
  assert.equal(checked.value.llmProfiles.deepseek.llmModel, 'deepseek-chat');

  // Switch back to legacy 'other' -> restores m1 & gw1
  draft.switchLlmProvider('other', [{ name: 'X-Gw', value: 'sec1' }]);
  assert.equal(draft.value.llmBase, 'https://gw1.example/v1');
  assert.equal(draft.value.llmModel, 'm1');
  assert.equal(draft.credential.headers[0].name, 'X-Gw');

  // Remove custom_1 -> marks for deletion and removes from llmProfiles
  draft.removeCustomLlmProvider('custom_1');
  assert(!Object.hasOwn(draft.value.llmProfiles, 'custom_1'));
  assert.deepEqual(draft.credential.deleteProviders, ['custom_1']);
});
