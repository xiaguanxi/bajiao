(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BajiaoSettings=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const Tts=typeof module==='object'&&module.exports?require('./tts-adapters.js'):globalThis.BajiaoTtsAdapters;
const Llm=typeof module==='object'&&module.exports?require('./llm-providers.js'):globalThis.BajiaoLlmProviders;
const VERSION=5;
const PROTOCOLS=Llm?Llm.PROTOCOLS:[['openai','OpenAI Chat Completions'],['responses','OpenAI Responses'],['anthropic','Anthropic Messages']];
const PROVIDERS=Llm?Llm.PROVIDERS:[{id:'other',name:'自定义',base:'',protocol:'openai',defaultModel:'',models:[],capabilities:{isCustom:true}}];
const TTS_PROVIDERS=Tts?Tts.PROVIDERS:Object.freeze([{id:'mimo',name:'MiMo',protocol:'mimo',base:'https://api.xiaomimimo.com/v1',defaultModel:'mimo-v2.5-tts',models:['mimo-v2.5-tts'],defaultVoices:{narrator:'preset:白桦',maleLead:'preset:苏打',femaleLead:'preset:冰糖'}}]);
const TTS_PROTOCOLS=Tts?Tts.PROTOCOLS:Object.freeze([['mimo','MiMo Chat Audio']]);
const PRESETS=Object.freeze(['默认嗓音','冰糖','茉莉','苏打','白桦','Mia','Chloe','Milo','Dean']);
const DEFAULT_VOICES=Object.freeze({narrator:'preset:白桦',maleLead:'preset:苏打',femaleLead:'preset:冰糖'});
const defaults={settingsVersion:VERSION,wifiOnlyProduction:false,llmBase:'',llmModel:'',llmProtocol:'openai',voiceAdoptionMode:'auto',speakerUncertaintyMode:'narrator',roleMergeMode:'auto',usePresets:false,llmRetries:3,ttsRetries:3,speakerThreshold:0.5,autoDeletePlayed:false,keepRecentCount:2,autoProduceCount:2,playbackSpeed:1,sleepTimer:0,autoProduceUpcoming:true,readerFontSize:16,readerLineHeight:1.6,taskParallel:1,ttsParallel:2,splitRule:'auto',splitCustom:'',promptMode:'director',connectTimeoutSeconds:30,responseTimeoutSeconds:240,defaultVoices:DEFAULT_VOICES};
defaults.autoCheckUpdates=true;
defaults.appTheme='system';
defaults.ttsContentRejectedMode='review';
Object.assign(defaults,{
 llmProvider:'other',llmProviderName:'',llmModels:[],llmProfiles:{},
 ttsProvider:'mimo',ttsProviderName:'',ttsProtocol:'mimo',ttsBase:'https://api.xiaomimimo.com/v1',ttsModel:'mimo-v2.5-tts',ttsModels:['mimo-v2.5-tts'],ttsProfiles:{},defaultVoicesByProvider:{}
});
Object.defineProperty(defaults,'retries',{get(){return this.llmRetries;}});
const DEFAULTS=Object.freeze(defaults);
const PAGE_KEYS=Object.freeze({
 llm:['llmProvider','llmProviderName','llmProtocol','llmBase','llmModel','llmModels','llmProfiles'],
 mimo:['ttsProvider','ttsProviderName','ttsProtocol','ttsBase','ttsModel','ttsModels','ttsProfiles'],
 productionmode:['promptMode','speakerUncertaintyMode','speakerThreshold','roleMergeMode'],
 voicepolicy:['voiceAdoptionMode','usePresets','defaultVoices'],
 productionpolicy:['wifiOnlyProduction','taskParallel','ttsParallel','connectTimeoutSeconds','responseTimeoutSeconds'],
 quality:['llmRetries','ttsRetries','ttsContentRejectedMode'],
 playbackpolicy:['playbackSpeed','autoProduceUpcoming','autoProduceCount'],
 readerpolicy:['appTheme','readerFontSize','readerLineHeight'],importpolicy:['splitRule','splitCustom'],
 storagepolicy:['autoDeletePlayed','keepRecentCount']
});
const SPLIT_RULES=['auto','chapter_cn','volume_cn','special_cn','chapter_en','number_dot','paren_num','bare_num','bare_cn_num','num_chapter','custom'];
const clone=value=>JSON.parse(JSON.stringify(value));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function integer(value,min,max){if(typeof value!=='number'&&(typeof value!=='string'||!/^\d+$/.test(value.trim())))return null;const n=Number(value);return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null;}
function ttsProviderMeta(id){return TTS_PROVIDERS.find(p=>p.id===id)||TTS_PROVIDERS[0];}
function llmProviderMeta(id,profiles=null,fallbackName=''){return Llm?Llm.providerMeta(id,profiles,fallbackName):(PROVIDERS.find(p=>p.id===id)||PROVIDERS[0]);}
function isCustomLlmProvider(id){return Llm?Llm.isCustomId(id):id==='other';}
function normalizeLlmProfiles(raw){
 const out={};
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
 for(const [id,entry] of Object.entries(raw)){
  if((Llm?!Llm.validProviderId(id):!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(id))||!entry||typeof entry!=='object'||Array.isArray(entry))continue;
  const proto=PROTOCOLS.some(([p])=>p===entry.llmProtocol)?entry.llmProtocol:(llmProviderMeta(id).protocol||'openai');
  const base=typeof entry.llmBase==='string'?entry.llmBase.trim().replace(/\/+$/,''):'';
  const model=typeof entry.llmModel==='string'?entry.llmModel.trim():'';
  const models=[...new Set((Array.isArray(entry.llmModels)?entry.llmModels:[]).concat(model||[]).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()))];
  out[id]={llmProviderName:typeof entry.llmProviderName==='string'?entry.llmProviderName.trim():'',llmProtocol:proto,llmBase:base,llmModel:model,llmModels:models};
 }
 return out;
}
function defaultVoicesFor(settings={}){
 const meta=ttsProviderMeta(settings.ttsProvider||'mimo');
 return clone(meta.defaultVoices||DEFAULT_VOICES);
}
function validPresetFor(id,settings={}){
 if(typeof id!=='string'||!id.startsWith('preset:'))return false;
 if(Tts)return Tts.isPresetCompatible(id,settings);
 return PRESETS.includes(id.slice(7));
}
function normalize(saved={},legacySpeed){
 const s={...clone(DEFAULTS),...saved},manual=saved.mode==='manual';delete s.mode;
 s.autoCheckUpdates=typeof saved.autoCheckUpdates==='boolean'?saved.autoCheckUpdates:true;
 for(const [key,values,fallback] of [['voiceAdoptionMode',['auto','review'],manual?'review':'auto'],['speakerUncertaintyMode',['narrator','review'],manual?'review':'narrator'],['roleMergeMode',['auto','review'],manual?'review':'auto']])if(!values.includes(s[key])||saved[key]==null)s[key]=fallback;
 const legacyRetries=integer(saved.retries,0,Number.MAX_SAFE_INTEGER);
 for(const key of ['llmRetries','ttsRetries'])s[key]=integer(saved[key],0,Number.MAX_SAFE_INTEGER)??legacyRetries??DEFAULTS[key];
 delete s.retries;delete s.qualityAutoRetry;delete s.qualityConfirmRetry;
 Object.defineProperty(s,'retries',{configurable:true,get(){return this.llmRetries;},set(value){this.llmRetries=value;this.ttsRetries=value;}});
 for(const [key,min,max] of [['keepRecentCount',0,3],['autoProduceCount',1,3],['taskParallel',1,3],['ttsParallel',1,4],['connectTimeoutSeconds',5,120],['responseTimeoutSeconds',30,600]])s[key]=integer(s[key],min,max)??DEFAULTS[key];
 if(!Number.isFinite(Number(s.speakerThreshold))||s.speakerThreshold<0||s.speakerThreshold>1)s.speakerThreshold=0.5;else s.speakerThreshold=Number(s.speakerThreshold);
 const speed=Number(legacySpeed??s.playbackSpeed);s.playbackSpeed=Number.isFinite(speed)&&speed>=0.5&&speed<=3?speed:1;
 if(![16,18,20,22,24].includes(Number(s.readerFontSize)))s.readerFontSize=16;else s.readerFontSize=Number(s.readerFontSize);
 if(![1.6,1.9,2.2].includes(Number(s.readerLineHeight)))s.readerLineHeight=1.6;else s.readerLineHeight=Number(s.readerLineHeight);
 if(!['system','light','dark'].includes(s.appTheme))s.appTheme='system';
 if(!['fast','director'].includes(s.promptMode))s.promptMode=DEFAULTS.promptMode;
 if(!PROTOCOLS.some(([id])=>id===s.llmProtocol))s.llmProtocol='openai';
 if(!(Llm?Llm.validProviderId(s.llmProvider):PROVIDERS.some(p=>p.id===s.llmProvider)))s.llmProvider='other';
 s.llmProfiles=normalizeLlmProfiles(saved.llmProfiles);
 const llmMeta=llmProviderMeta(s.llmProvider,s.llmProfiles,s.llmProviderName);
 s.llmProviderName=typeof s.llmProviderName==='string'?s.llmProviderName:'';
 if(!isCustomLlmProvider(s.llmProvider)){
  if(!s.llmBase&&llmMeta.base)s.llmBase=llmMeta.base;
  if(!s.llmModel&&llmMeta.defaultModel)s.llmModel=llmMeta.defaultModel;
 }
 s.llmModels=[...new Set((Array.isArray(saved.llmModels)?saved.llmModels:[]).concat(!isCustomLlmProvider(s.llmProvider)&&!Array.isArray(saved.llmModels)?(llmMeta.models||[]):[],s.llmModel||[]).filter(id=>typeof id==='string'&&id.trim()).map(id=>id.trim()))];
 // TTS provider settings with full backward compatibility to MiMo defaults
 if(!TTS_PROVIDERS.some(p=>p.id===s.ttsProvider))s.ttsProvider='mimo';
 const ttsMeta=ttsProviderMeta(s.ttsProvider);
 s.ttsProviderName=typeof s.ttsProviderName==='string'?s.ttsProviderName:'';
 if(!TTS_PROTOCOLS.some(([id])=>id===s.ttsProtocol))s.ttsProtocol=ttsMeta.protocol;
 s.ttsBase=typeof s.ttsBase==='string'&&s.ttsBase.trim()?s.ttsBase.trim().replace(/\/+$/,''):ttsMeta.base;
 s.ttsModel=typeof s.ttsModel==='string'&&s.ttsModel.trim()?s.ttsModel.trim():ttsMeta.defaultModel;
 const savedTtsModels=Array.isArray(saved.ttsModels)?saved.ttsModels:[];
 s.ttsModels=[...new Set([...savedTtsModels,...(ttsMeta.models||[]),s.ttsModel].filter(id=>typeof id==='string'&&id.trim()).map(id=>id.trim()))];
 s.ttsProfiles=saved.ttsProfiles&&typeof saved.ttsProfiles==='object'&&!Array.isArray(saved.ttsProfiles)?clone(saved.ttsProfiles):{};
 s.defaultVoicesByProvider=saved.defaultVoicesByProvider&&typeof saved.defaultVoicesByProvider==='object'&&!Array.isArray(saved.defaultVoicesByProvider)?clone(saved.defaultVoicesByProvider):{};
 if(!['review','skip'].includes(s.ttsContentRejectedMode))s.ttsContentRejectedMode=DEFAULTS.ttsContentRejectedMode;
 if(!SPLIT_RULES.includes(s.splitRule))s.splitRule='auto';
 const fallbackDefaults=defaultVoicesFor(s);
 s.defaultVoices={...fallbackDefaults,...(saved.defaultVoices&&typeof saved.defaultVoices==='object'?saved.defaultVoices:{})};
 for(const key of Object.keys(DEFAULT_VOICES))if(!(typeof s.defaultVoices[key]==='string'&&s.defaultVoices[key])&&!(key!=='narrator'&&s.defaultVoices[key]===null))s.defaultVoices[key]=fallbackDefaults[key];
 delete s.keepRecentTwoChapters;s.settingsVersion=VERSION;
 // Compatibility for old integrations assigning the former all-in-one policy.
 // Non-enumerable: new snapshots persist only the three independent policies.
 Object.defineProperty(s,'mode',{configurable:true,get(){return this.voiceAdoptionMode==='auto'?'auto':'manual';},set(v){this.voiceAdoptionMode=v==='auto'?'auto':'review';this.speakerUncertaintyMode=v==='auto'?'narrator':'review';this.roleMergeMode=v==='auto'?'auto':'review';}});
 return s;
}
function validateHeaders(headers){
 if(!Array.isArray(headers)||headers.length>64)return '自定义 Headers 最多添加 64 项。';
 const names=new Set();for(const row of headers){
  const name=String(row?.name||'').trim(),value=String(row?.value??'');
  if(!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name))return '请填写有效的 Header 名称。';
  if(['host','content-length','connection','transfer-encoding','upgrade','expect','trailer','te'].includes(name.toLowerCase()))return '不能自定义 Host、连接或请求长度相关的 Header。';
  if(names.has(name.toLowerCase()))return 'Header 名称不能重复（不区分大小写）。';names.add(name.toLowerCase());
  if(/[^\x20-\x7e\x80-\xff\t]/.test(value))return 'Header 值不能包含换行、控制字符或非 HTTP 字符。';
 }return '';
}
function validate(page,draft,voices=[],{requireModel=true}={}){
 const errors={},value=clone(draft),range=(key,min,max,label)=>{const n=integer(value[key],min,max);if(n===null)errors[key]=label;else value[key]=n;};
 if(page==='productionpolicy'){
  range('taskParallel',1,3,'请选择 1–3 章。');range('ttsParallel',1,4,'请选择 1–4 个请求。');
  range('connectTimeoutSeconds',5,120,'连接超时请输入 5–120 秒的整数。');range('responseTimeoutSeconds',30,600,'响应超时请输入 30–600 秒的整数。');
 }
 if(page==='productionmode'){
  const n=Number(value.speakerThreshold);if(String(value.speakerThreshold).trim()===''||!Number.isFinite(n)||n<0||n>1)errors.speakerThreshold='阈值请输入 0–1 之间的数值。';else value.speakerThreshold=n;
 }
 if(page==='quality'){
  for(const key of ['llmRetries','ttsRetries'])range(key,0,Number.MAX_SAFE_INTEGER,'重试次数请输入非负整数，0 表示不重试。');
  if(!['review','skip'].includes(value.ttsContentRejectedMode))errors.ttsContentRejectedMode='请选择有效选项。';
 }
 if(page==='playbackpolicy'){
  const n=Number(value.playbackSpeed);if(!Number.isFinite(n)||n<0.5||n>3)errors.playbackSpeed='倍速范围为 0.5–3。';else value.playbackSpeed=n;
  range('autoProduceCount',1,3,'提前制作章数请选择 1–3 章。');
 }
 if(page==='readerpolicy')for(const [key,allowed] of [['readerFontSize',[16,18,20,22,24]],['readerLineHeight',[1.6,1.9,2.2]]]){if(!allowed.includes(Number(value[key])))errors[key]='请选择有效选项。';else value[key]=Number(value[key]);}
 if(page==='storagepolicy')range('keepRecentCount',0,3,'保留章数请选择 0–3 章。');
 if(page==='importpolicy'){
  if(!SPLIT_RULES.includes(value.splitRule))errors.splitRule='请选择切章规则。';
  if(value.splitRule==='custom'&&!String(value.splitCustom||'').trim())errors.splitCustom='请填写自定义模板。';
 }
 if(page==='llm'){
  value.llmBase=String(value.llmBase||'').trim().replace(/\/+$/,'');value.llmModel=String(value.llmModel||'').trim();
  try{const url=new URL(value.llmBase);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error();}catch{errors.llmBase='请输入不含账号、查询参数和片段的 HTTPS 服务地址。';}
  if(requireModel&&!value.llmModel)errors.llmModel='请填写或选择模型 ID。';
  if(!PROTOCOLS.some(([id])=>id===value.llmProtocol))errors.llmProtocol='请选择 API 格式。';
  if(!(Llm?Llm.validProviderId(value.llmProvider):PROVIDERS.some(p=>p.id===value.llmProvider)))errors.llmProvider='请选择提供商。';
  value.llmProviderName=String(value.llmProviderName||'').trim();
  if(isCustomLlmProvider(value.llmProvider)&&!value.llmProviderName)value.llmProviderName=value.llmProvider==='other'?'自定义':'自定义服务';
  value.llmModels=[...new Set((Array.isArray(value.llmModels)?value.llmModels:[]).concat(value.llmModel||[]).filter(id=>typeof id==='string'&&id.trim()).map(id=>id.trim()))];
  value.llmProfiles=normalizeLlmProfiles(value.llmProfiles);
  if(!errors.llmProvider){
   value.llmProfiles[value.llmProvider]={llmProviderName:value.llmProviderName,llmProtocol:value.llmProtocol,llmBase:value.llmBase,llmModel:value.llmModel,llmModels:[...value.llmModels]};
  }
 }
 if(page==='mimo'){
  if(!TTS_PROVIDERS.some(p=>p.id===value.ttsProvider))errors.ttsProvider='请选择语音引擎提供商。';
  const meta=ttsProviderMeta(value.ttsProvider);
  if(!TTS_PROTOCOLS.some(([id])=>id===value.ttsProtocol))errors.ttsProtocol='请选择语音服务 API 格式。';
  value.ttsBase=String(value.ttsBase||meta.base||'').trim().replace(/\/+$/,'');
  try{const url=new URL(value.ttsBase);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error();}catch{errors.ttsBase='请输入不含账号、查询参数和片段的 HTTPS 服务地址。';}
  value.ttsModel=String(value.ttsModel||meta.defaultModel||'').trim();
  if(requireModel&&!value.ttsModel)errors.ttsModel='请填写或选择语音模型 ID。';
  value.ttsProviderName=String(value.ttsProviderName||'').trim();
  value.ttsModels=[...new Set((Array.isArray(value.ttsModels)?value.ttsModels:[]).concat(meta.models||[],value.ttsModel||[]).filter(id=>typeof id==='string'&&id.trim()).map(id=>id.trim()))];
  value.ttsProfiles=value.ttsProfiles&&typeof value.ttsProfiles==='object'?value.ttsProfiles:{};
  value.ttsProfiles[value.ttsProvider]={ttsProtocol:value.ttsProtocol,ttsBase:value.ttsBase,ttsModel:value.ttsModel,ttsModels:[...value.ttsModels]};
 }
 if(page==='voicepolicy'){
  const keys=new Map();for(const key of Object.keys(DEFAULT_VOICES)){
   const id=value.defaultVoices?.[key];if(id===null&&key!=='narrator')continue;
   const v=voices.find(v=>v.id===id),valid=typeof id==='string'&&(id.startsWith('preset:')?validPresetFor(id,value):!!v?.sample);
   if(!valid){errors['defaultVoices.'+key]='音色已删除、不兼容当前引擎或缺少样本，请重新选择。';continue;}
   const identity=v?.sample?'sample:'+v.sample:id;
   if(keys.has(identity)){errors['defaultVoices.'+key]='默认角色请使用不同声线，或选择按通用规则匹配。';}else keys.set(identity,key);
  }
 }
 for(const [key,allowed] of [['voiceAdoptionMode',['auto','review']],['speakerUncertaintyMode',['narrator','review']],['roleMergeMode',['auto','review']],['promptMode',['fast','director']]])if((PAGE_KEYS[page]||[]).includes(key)&&!allowed.includes(value[key]))errors[key]='请选择有效选项。';
 return {value,errors,valid:!Object.keys(errors).length};
}
class Draft{
 constructor(page,settings,headers=[]){this.page=page;this.base=clone(settings);this.value=clone(settings);this.baseHeaders=clone(headers);this.credential={operation:'keep',key:'',...(['llm','mimo'].includes(page)?{headers:clone(headers)}:{})};this.revision=0;this.error='';this.errors={};this.result=null;this.saving=false;this.testing=false;}
 set(key,value){const before=JSON.stringify(this.value);if(key.startsWith('defaultVoices.'))this.value.defaultVoices[key.split('.')[1]]=value;else this.value[key]=value;if(before!==JSON.stringify(this.value)){this.revision++;this.errors={};this.error='';}}
 setCredential(operation,key=''){if(this.credential.operation!==operation||this.credential.key!==key){this.credential={...this.credential,operation,key};this.revision++;this.error='';this.errors={};}}
 setHeaders(headers){if(!same(this.credential.headers,headers)){this.credential.headers=clone(headers);this.revision++;this.error='';this.errors={};}}
 switchLlmProvider(providerId,savedHeaders=[]){
  if(this.page!=='llm')return;
  const current=this.value.llmProvider||'other';
  this.value.llmProfiles=normalizeLlmProfiles(this.value.llmProfiles);
  if(current&&(this.value.llmBase||this.value.llmModel||this.value.llmProviderName||this.value.llmProfiles[current]||!isCustomLlmProvider(current))){
   this.value.llmProfiles[current]={llmProviderName:String(this.value.llmProviderName||'').trim(),llmProtocol:this.value.llmProtocol||'openai',llmBase:String(this.value.llmBase||'').trim().replace(/\/+$/,''),llmModel:String(this.value.llmModel||'').trim(),llmModels:clone(this.value.llmModels||[])};
  }
  const nextId=(Llm?Llm.validProviderId(providerId):true)?providerId:'other';
  const nextMeta=llmProviderMeta(nextId,this.value.llmProfiles);
  const custom=isCustomLlmProvider(nextId);
  const saved=this.value.llmProfiles[nextId]||{};
  this.value.llmProvider=nextId;
  this.value.llmProviderName=custom?(saved.llmProviderName||''):nextMeta.name;
  this.value.llmProtocol=saved.llmProtocol||nextMeta.protocol||'openai';
  this.value.llmBase=saved.llmBase||(custom?'':nextMeta.base||'');
  this.value.llmModel=saved.llmModel||(custom?'':nextMeta.defaultModel||'');
  this.value.llmModels=[...new Set([...(saved.llmModels||[]),...(custom?[]:(nextMeta.models||[])),this.value.llmModel].filter(Boolean))];
  this.baseHeaders=clone(savedHeaders||[]);
  const deleted=this.credential.deleteProviders?{deleteProviders:[...this.credential.deleteProviders]}:{};
  this.credential={operation:'keep',key:'',headers:clone(savedHeaders||[]),...deleted};
  this.availableModels=null;this.modelMessage='';this.addingModel=false;this.newModel='';
  this.revision++;this.errors={};this.error='';
 }
 createCustomLlmProvider(name=''){
  if(this.page!=='llm')return null;
  this.value.llmProfiles=normalizeLlmProfiles(this.value.llmProfiles);
  const current=this.value.llmProvider||'other';
  if(current&&(this.value.llmBase||this.value.llmModel||this.value.llmProviderName||this.value.llmProfiles[current]||!isCustomLlmProvider(current))){
   this.value.llmProfiles[current]={llmProviderName:String(this.value.llmProviderName||'').trim(),llmProtocol:this.value.llmProtocol||'openai',llmBase:String(this.value.llmBase||'').trim().replace(/\/+$/,''),llmModel:String(this.value.llmModel||'').trim(),llmModels:clone(this.value.llmModels||[])};
  }
  const nextId=Llm?Llm.nextCustomId(this.value.llmProfiles):('custom_'+Date.now().toString(36));
  this.value.llmProfiles[nextId]={llmProviderName:String(name||'').trim(),llmProtocol:'openai',llmBase:'',llmModel:'',llmModels:[]};
  this.switchLlmProvider(nextId,[]);
  if(name)this.value.llmProviderName=String(name).trim();
  return nextId;
 }
 removeCustomLlmProvider(providerId,fallbackId='deepseek',fallbackHeaders=[]){
  if(this.page!=='llm'||!isCustomLlmProvider(providerId))return;
  this.value.llmProfiles=normalizeLlmProfiles(this.value.llmProfiles);
  delete this.value.llmProfiles[providerId];
  const deleted=new Set(this.credential.deleteProviders||[]);
  deleted.add(providerId);
  this.credential.deleteProviders=[...deleted];
  if(this.value.llmProvider===providerId){
   const target=fallbackId&&fallbackId!==providerId?fallbackId:'deepseek';
   this.value.llmProvider='';
   this.switchLlmProvider(target,fallbackHeaders);
  }else{
   this.revision++;this.errors={};this.error='';
  }
 }
 switchTtsProvider(providerId,savedHeaders=[]){
  if(this.page!=='mimo')return;
  const current=this.value.ttsProvider||'mimo';
  const nextMeta=ttsProviderMeta(providerId);
  this.value.ttsProfiles=this.value.ttsProfiles&&typeof this.value.ttsProfiles==='object'?this.value.ttsProfiles:{};
  this.value.ttsProfiles[current]={ttsProtocol:this.value.ttsProtocol,ttsBase:this.value.ttsBase,ttsModel:this.value.ttsModel,ttsModels:clone(this.value.ttsModels||[])};
  const saved=this.value.ttsProfiles[nextMeta.id]||{};
  this.value.ttsProvider=nextMeta.id;
  this.value.ttsProviderName=nextMeta.id==='other'?'':nextMeta.name;
  this.value.ttsProtocol=saved.ttsProtocol||nextMeta.protocol;
  this.value.ttsBase=saved.ttsBase||nextMeta.base;
  this.value.ttsModel=saved.ttsModel||nextMeta.defaultModel;
  this.value.ttsModels=[...new Set([...(saved.ttsModels||[]),...(nextMeta.models||[]),this.value.ttsModel].filter(Boolean))];
  this.baseHeaders=clone(savedHeaders||[]);
  this.credential={operation:'keep',key:'',headers:clone(savedHeaders||[])};
  this.revision++;this.errors={};this.error='';
 }
 changes(){const patch={};for(const key of PAGE_KEYS[this.page]||[]){let value=this.value[key];if(typeof this.base[key]==='number'&&typeof value==='string'&&(['speakerThreshold','playbackSpeed'].includes(key)?/^(?:\d+(?:\.\d*)?|\.\d+)$/:/^\d+$/).test(value.trim()))value=Number(value);if(!same(this.base[key],value))patch[key]=clone(value);}return patch;}
 get dirty(){return !!Object.keys(this.changes()).length||this.credential.operation!=='keep'||!!(this.credential.deleteProviders?.length)||['llm','mimo'].includes(this.page)&&!same(this.baseHeaders,this.credential.headers);}
 reset(){for(const key of PAGE_KEYS[this.page]||[])this.value[key]=clone(DEFAULTS[key]);this.revision++;this.errors={};this.error='';}
}
function requestTimeoutMs(settings={}){return ((integer(settings.connectTimeoutSeconds,5,120)??30)+(integer(settings.responseTimeoutSeconds,30,600)??240)+30)*1000;}
return {VERSION,PROTOCOLS,PROVIDERS,TTS_PROVIDERS,TTS_PROTOCOLS,PRESETS,DEFAULTS,DEFAULT_VOICES,PAGE_KEYS,SPLIT_RULES,llmProviderMeta,isCustomLlmProvider,ttsProviderMeta,defaultVoicesFor,validPresetFor,clone,same,integer,normalize,validate,validateHeaders,Draft,requestTimeoutMs};
});
