// Pluggable LLM provider registry and protocol adapters.
// Architecture: orthogonal Protocol Layer (wire format) x Provider Preset Layer (declarative metadata & quirks).
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.BajiaoLlmProviders=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';

const PROVIDER_ID_RE=/^[a-z0-9][a-z0-9_-]{0,31}$/;

const GROUPS=Object.freeze([
 {id:'cn',label:'国内常用'},
 {id:'global',label:'国际与聚合'},
 {id:'custom',label:'自定义服务'}
]);

const PROTOCOLS=Object.freeze([
 ['openai','OpenAI Chat Completions'],
 ['responses','OpenAI Responses'],
 ['anthropic','Anthropic Messages']
]);

// Declarative built-in LLM provider presets (all usable with API Key alone) + legacy custom slot ('other').
const PROVIDERS=Object.freeze([
 {
  id:'deepseek',
  name:'DeepSeek',
  group:'cn',
  protocol:'openai',
  base:'https://api.deepseek.com/v1',
  defaultModel:'deepseek-chat',
  models:Object.freeze(['deepseek-chat','deepseek-reasoner']),
  endpoints:Object.freeze([{label:'官方默认',base:'https://api.deepseek.com/v1'}]),
  capabilities:Object.freeze({isCustom:false,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({
   maxTokensField:'max_tokens',
   temperature:0.3,
   modelOverrides:Object.freeze({
    'deepseek-reasoner':Object.freeze({omitTemperature:true})
   })
  }),
  help:Object.freeze({linkId:'deepseek_keys',label:'获取 DeepSeek API Key',note:'官方 OpenAI 兼容接口，推荐使用 deepseek-chat。'})
 },
 {
  id:'qwen',
  name:'通义千问（百炼）',
  group:'cn',
  protocol:'openai',
  base:'https://dashscope.aliyuncs.com/compatible-mode/v1',
  defaultModel:'qwen-plus',
  models:Object.freeze(['qwen-plus','qwen-turbo','qwen-max']),
  endpoints:Object.freeze([
   {label:'国内（北京）',base:'https://dashscope.aliyuncs.com/compatible-mode/v1'},
   {label:'国际（新加坡）',base:'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'}
  ]),
  capabilities:Object.freeze({isCustom:false,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({maxTokensField:'max_tokens',temperature:0.3}),
  help:Object.freeze({linkId:'qwen_keys',label:'获取阿里云百炼 API Key',note:'使用阿里云百炼 OpenAI 兼容模式，推荐 qwen-plus 或 qwen-turbo。'})
 },
 {
  id:'zhipu',
  name:'智谱 GLM',
  group:'cn',
  protocol:'openai',
  base:'https://open.bigmodel.cn/api/paas/v4',
  defaultModel:'glm-4-flash',
  models:Object.freeze(['glm-4-flash','glm-4-plus','glm-4-air']),
  endpoints:Object.freeze([{label:'官方默认',base:'https://open.bigmodel.cn/api/paas/v4'}]),
  capabilities:Object.freeze({isCustom:false,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({maxTokensField:'max_tokens',temperature:0.3}),
  help:Object.freeze({linkId:'zhipu_keys',label:'获取智谱开放平台 API Key',note:'支持 GLM-4 系列，glm-4-flash 性价比高，glm-4-plus 角色理解更细。'})
 },
 {
  id:'moonshot',
  name:'Kimi（Moonshot）',
  group:'cn',
  protocol:'openai',
  base:'https://api.moonshot.cn/v1',
  defaultModel:'moonshot-v1-8k',
  models:Object.freeze(['moonshot-v1-8k','moonshot-v1-32k','kimi-k2-0711-preview']),
  endpoints:Object.freeze([
   {label:'国内',base:'https://api.moonshot.cn/v1'},
   {label:'海外',base:'https://api.moonshot.ai/v1'}
  ]),
  capabilities:Object.freeze({isCustom:false,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({maxTokensField:'max_tokens',temperature:0.3}),
  help:Object.freeze({linkId:'moonshot_keys',label:'获取 Moonshot API Key',note:'支持 Kimi 长文本与标准 OpenAI 兼容格式。'})
 },
 {
  id:'minimax',
  name:'MiniMax',
  group:'cn',
  protocol:'openai',
  base:'https://api.minimaxi.com/v1',
  defaultModel:'MiniMax-M2.5',
  models:Object.freeze(['MiniMax-M2.5','MiniMax-M2.5-highspeed','MiniMax-Text-01']),
  endpoints:Object.freeze([
   {label:'国内版',base:'https://api.minimaxi.com/v1'},
   {label:'海外版',base:'https://api.minimax.io/v1'}
  ]),
  capabilities:Object.freeze({isCustom:false,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({
   maxTokensField:'max_tokens',
   temperature:0.3,
   extraBody:Object.freeze({thinking:Object.freeze({type:'disabled'})})
  }),
  help:Object.freeze({linkId:'minimax_keys',label:'获取 MiniMax API Key',note:'国内版默认 api.minimaxi.com，海外账号可在高级设置切换为 api.minimax.io。'})
 },
 {
  id:'mimo',
  name:'MiMo',
  group:'cn',
  protocol:'openai',
  base:'https://api.xiaomimimo.com/v1',
  defaultModel:'mimo-v2.5-pro',
  models:Object.freeze(['mimo-v2.5-pro','mimo-v2.6-flash','mimo-v2.6-pro']),
  endpoints:Object.freeze([{label:'官方默认',base:'https://api.xiaomimimo.com/v1'}]),
  capabilities:Object.freeze({isCustom:false,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({
   maxTokensField:'max_completion_tokens',
   temperature:0.3,
   jsonMode:true,
   extraBody:Object.freeze({thinking:Object.freeze({type:'disabled'})})
  }),
  help:Object.freeze({linkId:'keys',label:'获取 MiMo API Key',note:'可与 MiMo 语音引擎共用平台账号。'})
 },
 {
  id:'openai',
  name:'OpenAI',
  group:'global',
  protocol:'openai',
  base:'https://api.openai.com/v1',
  defaultModel:'gpt-4.1-mini',
  models:Object.freeze(['gpt-4.1-mini','gpt-4o-mini','gpt-4.1']),
  endpoints:Object.freeze([{label:'官方默认',base:'https://api.openai.com/v1'}]),
  capabilities:Object.freeze({isCustom:false,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({
   maxTokensField:'max_tokens',
   temperature:0.3,
   modelPatternOverrides:Object.freeze([
    Object.freeze({pattern:/^(?:o1|o3|o4|gpt-5)(?:[-_]|$)/i,omitTemperature:true,maxTokensField:'max_completion_tokens'})
   ])
  }),
  help:Object.freeze({linkId:'openai_keys',label:'获取 OpenAI API Key',note:'支持 Chat Completions 与 Responses API，默认推荐 gpt-4.1-mini。'})
 },
 {
  id:'anthropic',
  name:'Anthropic',
  group:'global',
  protocol:'anthropic',
  base:'https://api.anthropic.com/v1',
  defaultModel:'claude-sonnet-4-5',
  models:Object.freeze(['claude-sonnet-4-5','claude-haiku-4-5','claude-3-7-sonnet-latest']),
  endpoints:Object.freeze([{label:'官方默认',base:'https://api.anthropic.com/v1'}]),
  capabilities:Object.freeze({isCustom:false,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({maxTokensField:'max_tokens'}),
  help:Object.freeze({linkId:'anthropic_keys',label:'获取 Anthropic API Key',note:'使用 Anthropic Messages 原生协议，默认推荐 claude-sonnet-4-5。'})
 },
 {
  id:'gemini',
  name:'Google Gemini',
  group:'global',
  protocol:'openai',
  base:'https://generativelanguage.googleapis.com/v1beta/openai',
  defaultModel:'gemini-2.5-flash',
  models:Object.freeze(['gemini-2.5-flash','gemini-2.5-pro','gemini-2.0-flash']),
  endpoints:Object.freeze([{label:'官方 OpenAI 兼容接口',base:'https://generativelanguage.googleapis.com/v1beta/openai'}]),
  capabilities:Object.freeze({isCustom:false,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({maxTokensField:'max_tokens',temperature:0.3}),
  help:Object.freeze({linkId:'gemini_keys',label:'获取 Google AI Studio API Key',note:'通过 Google 官方 OpenAI 兼容端点接入，推荐 gemini-2.5-flash。'})
 },
 {
  id:'openrouter',
  name:'OpenRouter',
  group:'global',
  protocol:'openai',
  base:'https://openrouter.ai/api/v1',
  defaultModel:'deepseek/deepseek-chat',
  models:Object.freeze(['deepseek/deepseek-chat','openai/gpt-4.1-mini','anthropic/claude-sonnet-4.5','google/gemini-2.5-flash']),
  endpoints:Object.freeze([{label:'官方默认',base:'https://openrouter.ai/api/v1'}]),
  capabilities:Object.freeze({isCustom:false,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({maxTokensField:'max_tokens',temperature:0.3}),
  help:Object.freeze({linkId:'openrouter_keys',label:'获取 OpenRouter API Key',note:'一个 Key 调用多家模型，可点击「自动获取」浏览全部模型。'})
 },
 {
  id:'other',
  name:'自定义',
  group:'custom',
  protocol:'openai',
  base:'',
  defaultModel:'',
  models:Object.freeze([]),
  endpoints:Object.freeze([]),
  capabilities:Object.freeze({isCustom:true,supportsModelFetch:true,allowBaseOverride:true}),
  quirks:Object.freeze({maxTokensField:'max_tokens',temperature:0.3}),
  help:null
 }
]);

const BUILTIN_IDS=new Set(PROVIDERS.filter(p=>!p.capabilities.isCustom).map(p=>p.id));
const CUSTOM_TEMPLATE=PROVIDERS.find(p=>p.id==='other');

function validProviderId(id){
 return typeof id==='string'&&PROVIDER_ID_RE.test(id);
}

function isBuiltinId(id){
 return BUILTIN_IDS.has(id);
}

function isCustomId(id){
 return !BUILTIN_IDS.has(id);
}

function builtinMeta(id){
 return PROVIDERS.find(p=>p.id===id)||null;
}

function providerMeta(id,profiles=null,fallbackName=''){
 const builtin=builtinMeta(id);
 if(builtin&&!builtin.capabilities.isCustom)return builtin;
 const cleanId=validProviderId(id)?id:'other';
 const profile=profiles&&typeof profiles==='object'?profiles[cleanId]:null;
 const customName=String(profile?.llmProviderName||fallbackName||'').trim();
 return {
  ...CUSTOM_TEMPLATE,
  id:cleanId,
  name:customName||(cleanId==='other'?'自定义':'自定义服务')
 };
}

function customProviderIds(profiles={},activeId='other'){
 const ids=[];
 const seen=new Set();
 const add=id=>{
  if(!validProviderId(id)||BUILTIN_IDS.has(id)||seen.has(id))return;
  seen.add(id);
  ids.push(id);
 };
 if(profiles&&typeof profiles==='object'){
  for(const id of Object.keys(profiles))add(id);
 }
 if(isCustomId(activeId))add(activeId);
 if(!ids.length)add('other');
 return ids;
}

function nextCustomId(profiles={}){
 const used=new Set([...BUILTIN_IDS,'other',...Object.keys(profiles||{})]);
 for(let i=1;i<=999;i++){
  const id='custom_'+i;
  if(!used.has(id))return id;
 }
 return 'custom_'+Date.now().toString(36);
}

// Resolve effective quirks from provider preset + model-specific overrides + legacy heuristic fallback for custom gateways.
function resolveQuirks(settings={}){
 const providerId=String(settings.llmProvider||'other');
 const model=String(settings.llmModel||'').trim();
 const base=String(settings.llmBase||'');
 const meta=builtinMeta(providerId);
 const q=meta&&!meta.capabilities.isCustom?{...(meta.quirks||{})}:{maxTokensField:'max_tokens',temperature:0.3};
 if(q.extraBody)q.extraBody={...q.extraBody};

 // Model-specific overrides declared on the preset
 if(q.modelOverrides&&model&&Object.hasOwn(q.modelOverrides,model)){
  Object.assign(q,q.modelOverrides[model]);
 }
 if(Array.isArray(q.modelPatternOverrides)&&model){
  for(const rule of q.modelPatternOverrides){
   if(rule.pattern instanceof RegExp&&rule.pattern.test(model)){
    const {pattern,...rest}=rule;
    Object.assign(q,rest);
   }
  }
 }

 // Backward-compatible fallback for custom gateways targeting MiMo / MiniMax models directly
 if(isCustomId(providerId)){
  const isMiniMax=/MiniMax|M3/i.test(model)||base.includes('minimax');
  const isMiMo=/^mimo-v(?:2\.6-(?:flash|pro|pro-ultraspeed)|2\.5(?:-pro)?)$/.test(model);
  if(isMiMo){
   q.maxTokensField='max_completion_tokens';
   q.jsonMode=true;
   q.extraBody={...(q.extraBody||{}),thinking:{type:'disabled'}};
  }else if(isMiniMax){
   q.extraBody={...(q.extraBody||{}),thinking:{type:'disabled'}};
  }
 }
 return q;
}

const PROTOCOL_ADAPTERS={
 openai:{
  id:'openai',
  name:'OpenAI Chat Completions',
  buildRequest({model,system,prompt,maxTokens,json=true,quirks={}}){
   const body={
    model,
    messages:[{role:'system',content:system},{role:'user',content:prompt}]
   };
   if(!quirks.omitTemperature){
    body.temperature=typeof quirks.temperature==='number'?quirks.temperature:0.3;
   }
   body[quirks.maxTokensField==='max_completion_tokens'?'max_completion_tokens':'max_tokens']=maxTokens;
   if(quirks.extraBody&&typeof quirks.extraBody==='object'){
    for(const [k,v] of Object.entries(quirks.extraBody))body[k]=v;
   }
   if(quirks.jsonMode&&json!==false){
    body.response_format={type:'json_object'};
   }
   return body;
  },
  parseResponse(r){
   return {
    text:r?.choices?.[0]?.message?.content,
    finishReason:r?.choices?.[0]?.finish_reason,
    refused:false,
    errorMessage:''
   };
  }
 },
 responses:{
  id:'responses',
  name:'OpenAI Responses',
  buildRequest({model,system,prompt,maxTokens}){
   return {
    model,
    instructions:system,
    input:prompt,
    max_output_tokens:maxTokens,
    store:false
   };
  },
  parseResponse(r){
   const content=(r?.output||[]).filter(x=>x.type==='message').flatMap(x=>x.content||[]);
   if(content.some(x=>x.type==='refusal')){
    return {text:'',finishReason:'refusal',refused:true,errorMessage:'内容审核未通过'};
   }
   if(r?.status==='failed'){
    return {text:'',finishReason:'failed',refused:false,errorMessage:r.error?.message||'语言模型请求失败'};
   }
   const text=content.filter(x=>x.type==='output_text').map(x=>x.text).join('');
   const finishReason=r?.incomplete_details?.reason==='max_output_tokens'?'length'
    :r?.incomplete_details?.reason==='content_filter'?'content_filter'
    :r?.status==='incomplete'?'length'
    :r?.status;
   return {text,finishReason,refused:false,errorMessage:''};
  }
 },
 anthropic:{
  id:'anthropic',
  name:'Anthropic Messages',
  buildRequest({model,system,prompt,maxTokens}){
   return {
    model,
    max_tokens:maxTokens,
    system,
    messages:[{role:'user',content:prompt}]
   };
  },
  parseResponse(r){
   const text=(r?.content||[]).filter(x=>x.type==='text').map(x=>x.text).join('');
   return {
    text,
    finishReason:r?.stop_reason,
    refused:false,
    errorMessage:''
   };
  }
 }
};

function protocolAdapter(protocol){
 return PROTOCOL_ADAPTERS[protocol]||PROTOCOL_ADAPTERS.openai;
}

function buildLlmRequest(settings,{system,prompt,maxTokens,json=true}){
 const adapter=protocolAdapter(settings?.llmProtocol);
 const quirks=resolveQuirks(settings);
 return adapter.buildRequest({
  model:settings?.llmModel,
  system,
  prompt,
  maxTokens,
  json,
  quirks
 });
}

function parseLlmResponse(settings,raw){
 return protocolAdapter(settings?.llmProtocol).parseResponse(raw);
}

return {
 GROUPS,
 PROTOCOLS,
 PROVIDERS,
 PROTOCOL_ADAPTERS,
 PROVIDER_ID_RE,
 validProviderId,
 isBuiltinId,
 isCustomId,
 builtinMeta,
 providerMeta,
 customProviderIds,
 nextCustomId,
 resolveQuirks,
 protocolAdapter,
 buildLlmRequest,
 parseLlmResponse
};
});
