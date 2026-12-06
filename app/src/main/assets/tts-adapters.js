// Pluggable TTS provider registry and protocol adapters (MiMo, MiniMax, and future engines).
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.BajiaoTtsAdapters=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';

const MIMO_PRESETS=Object.freeze([
 {id:'默认嗓音',name:'默认嗓音',remoteId:'mimo_default',description:'随服务集群选择默认嗓音'},
 {id:'冰糖',name:'冰糖',remoteId:'冰糖',description:'中文青年女性'},
 {id:'茉莉',name:'茉莉',remoteId:'茉莉',description:'中文中年女性'},
 {id:'苏打',name:'苏打',remoteId:'苏打',description:'中文青年男性'},
 {id:'白桦',name:'白桦',remoteId:'白桦',description:'中文中年男性'},
 {id:'Mia',name:'Mia',remoteId:'Mia',description:'英文女声'},
 {id:'Chloe',name:'Chloe',remoteId:'Chloe',description:'英文女声'},
 {id:'Milo',name:'Milo',remoteId:'Milo',description:'英文男声'},
 {id:'Dean',name:'Dean',remoteId:'Dean',description:'英文男声'}
]);

const MINIMAX_PRESETS=Object.freeze([
 {id:'male-qn-jingying',name:'精英青年',remoteId:'male-qn-jingying',description:'中文青年男性，声音沉稳清晰，适合旁白与男主'},
 {id:'male-qn-qingse',name:'青涩青年',remoteId:'male-qn-qingse',description:'中文青年男性，声音清朗自然'},
 {id:'male-qn-badao',name:'霸道青年',remoteId:'male-qn-badao',description:'中文青年男性，低沉有力，气场沉稳'},
 {id:'male-qn-daxuesheng',name:'青年男声',remoteId:'male-qn-daxuesheng',description:'中文青年男性，自然亲切，语速适中'},
 {id:'Chinese (Mandarin)_Male_Announcer',name:'沉稳播音男声',remoteId:'Chinese (Mandarin)_Male_Announcer',description:'中文中年男性，吐字清晰浑厚，适合旁白叙述'},
 {id:'Chinese (Mandarin)_Gentle_Youth',name:'温润青年',remoteId:'Chinese (Mandarin)_Gentle_Youth',description:'中文青年男性，温润柔和'},
 {id:'female-shaonv',name:'清脆少女',remoteId:'female-shaonv',description:'中文青年女性，声音清亮灵动'},
 {id:'female-tianmei',name:'甜美女性',remoteId:'female-tianmei',description:'中文青年女性，声音甜美温柔'},
 {id:'female-yujie',name:'御姐女声',remoteId:'female-yujie',description:'中文青年女性，声音干练从容'},
 {id:'female-chengshu',name:'成熟女性',remoteId:'female-chengshu',description:'中文中年女性，声音温润沉稳'},
 {id:'Chinese (Mandarin)_Warm_Bestie',name:'温暖女声',remoteId:'Chinese (Mandarin)_Warm_Bestie',description:'中文青年女性，声音温暖亲切'},
 {id:'Chinese (Mandarin)_News_Anchor',name:'清晰播报女声',remoteId:'Chinese (Mandarin)_News_Anchor',description:'中文中年女性，吐字清晰利落'},
 {id:'clever_boy',name:'聪明男童',remoteId:'clever_boy',description:'中文儿童男声，声音清脆稚嫩'},
 {id:'cute_boy',name:'可爱男童',remoteId:'cute_boy',description:'中文儿童男声，声音活泼童真'},
 {id:'lovely_girl',name:'萌萌女童',remoteId:'lovely_girl',description:'中文儿童女声，声音清脆奶声奶气'},
 {id:'English_expressive_narrator',name:'英文旁白男声',remoteId:'English_expressive_narrator',description:'英文男声，表达自然富有层次'},
 {id:'Calm_Woman',name:'沉静女声',remoteId:'Calm_Woman',description:'英文女声，平静柔和'}
]);

const MINIMAX_MODELS=Object.freeze([
 'speech-2.8-hd',
 'speech-2.8-turbo',
 'speech-2.6-hd',
 'speech-2.6-turbo',
 'speech-02-hd',
 'speech-02-turbo'
]);

const PROVIDERS=Object.freeze([
 {
  id:'mimo',
  name:'MiMo',
  protocol:'mimo',
  base:'https://api.xiaomimimo.com/v1',
  defaultModel:'mimo-v2.5-tts',
  models:Object.freeze(['mimo-v2.5-tts']),
  defaultVoices:Object.freeze({narrator:'preset:白桦',maleLead:'preset:苏打',femaleLead:'preset:冰糖'})
 },
 {
  id:'minimax',
  name:'MiniMax',
  protocol:'minimax_t2a',
  base:'https://api.minimaxi.com/v1',
  defaultModel:'speech-2.8-hd',
  models:MINIMAX_MODELS,
  defaultVoices:Object.freeze({
   narrator:'preset:minimax:Chinese (Mandarin)_Male_Announcer',
   maleLead:'preset:minimax:male-qn-jingying',
   femaleLead:'preset:minimax:female-shaonv'
  })
 }
]);

const PROTOCOLS=Object.freeze([
 ['mimo','MiMo Chat Audio'],
 ['minimax_t2a','MiniMax Speech (T2A v2)']
]);

function hexToBase64(hex){
 const clean=String(hex||'').replace(/\s+/g,'');
 if(!clean)return '';
 if(clean.length%2!==0||!/^[0-9a-fA-F]+$/.test(clean))throw Error('返回的音频十六进制数据格式无效');
 if(typeof Buffer!=='undefined')return Buffer.from(clean,'hex').toString('base64');
 const bytes=new Uint8Array(clean.length/2);
 for(let i=0;i<bytes.length;i++)bytes[i]=parseInt(clean.slice(i*2,i*2+2),16);
 let bin='';
 const chunk=0x8000;
 for(let i=0;i<bytes.length;i+=chunk)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+chunk));
 return btoa(bin);
}

function detectAudioFormatFromBase64(base64,fallback='wav'){
 const s=String(base64||'');
 if(!s)return fallback;
 if(s.startsWith('UklGR'))return 'wav'; // RIFF
 if(s.startsWith('SUQz')||s.startsWith('//')||s.startsWith('/+'))return 'mp3'; // ID3 or MPEG frame sync
 if(s.startsWith('fLaC'))return 'flac';
 return fallback;
}

function normalizeBase(url){
 return String(url||'').trim().replace(/\/+$/,'');
}

function providerOf(id){
 return PROVIDERS.find(p=>p.id===id)||PROVIDERS[0];
}

// Parse both legacy ("preset:白桦") and namespaced ("preset:minimax:male-qn-qingse") preset IDs.
function parsePresetId(id){
 if(typeof id!=='string'||!id.startsWith('preset:'))return null;
 const rest=id.slice(7);
 const sep=rest.indexOf(':');
 if(sep>0){
  const provider=rest.slice(0,sep),voiceId=rest.slice(sep+1);
  if(PROVIDERS.some(p=>p.id===provider)&&voiceId)return {provider,voiceId,legacy:false,raw:id};
 }
 return {provider:'mimo',voiceId:rest,legacy:true,raw:id};
}

function formatPresetId(providerId,voiceId){
 return providerId==='mimo'?'preset:'+voiceId:'preset:'+providerId+':'+voiceId;
}

function mapMiniMaxEmotion(emotion,delivery='',speaker=''){
 if(speaker==='旁白')return 'calm';
 const text=(String(emotion||'')+' '+String(delivery||'')).trim();
 if(!text)return null;
 // Respect explicit negations before positive emotion keywords.
 const hasNegated=(word)=>new RegExp('(?:不|没有|无|并非|不是|不算|别|莫)[^，,。；;]{0,4}(?:'+word+')').test(text);
 if(/耳语|低语|轻声细语|气声|悄悄|压低声音|喃喃|whisper/i.test(text)&&!hasNegated('低语|轻声|气声'))return 'whisper';
 if(/愤怒|怒斥|暴怒|大怒|生气|恼火|咬牙切齿|厉声|怒吼|angry|furious/i.test(text)&&!hasNegated('生气|愤怒|恼火'))return 'angry';
 if(/惊恐|恐惧|害怕|惊慌|颤抖|畏惧|骇然|惊惧|fear|scared|terrified/i.test(text)&&!hasNegated('害怕|恐惧'))return 'fearful';
 if(/厌恶|恶心|嫌弃|鄙夷|不屑|冷嗤|disgust/i.test(text)&&!hasNegated('厌恶|嫌弃'))return 'disgusted';
 if(/惊讶|吃惊|震惊|愕然|惊呼|意外|诧异|惊奇|surpris|shock/i.test(text)&&!hasNegated('惊讶|吃惊|意外'))return 'surprised';
 if(/悲伤|难过|伤心|哭泣|哽咽|哀伤|凄凉|痛苦|委屈|沮丧|失落|叹息|sad|grief|cry/i.test(text)&&!hasNegated('难过|伤心|悲伤'))return 'sad';
 if(/开心|高兴|喜悦|欢喜|愉快|欣喜|兴奋|大笑|微笑|轻笑|愉悦|爽朗|happy|joy|excited/i.test(text)&&!hasNegated('开心|高兴|喜悦'))return 'happy';
 if(/平静|冷静|淡然|从容|沉稳|温和|自然|舒缓|平淡|calm|neutral/i.test(text))return 'calm';
 return null;
}

function makeMiniMaxVoiceId(voice){
 const clean=String(voice?.id||voice?.sample||'v').replace(/[^a-zA-Z0-9]/g,'').slice(0,20)||'voice';
 return 'bj'+clean+String(voice?.sample||'').replace(/[^a-zA-Z0-9]/g,'').slice(0,10);
}

const mimoAdapter={
 id:'mimo',
 protocol:'mimo',
 name:'MiMo',
 capabilities(settings={}){
  return {
   presets:true,
   listVoices:false,
   cloneMode:'inline',
   voiceDesign:true,
   styleMode:'instruct',
   maxTextLength:600,
   cloneConcurrency:1,
   defaultFormat:'wav',
   supportsCustomBase:false,
   supportsModelSelect:false
  };
 },
 defaultVoices(){
  return {...providerOf('mimo').defaultVoices};
 },
 presets(){
  return MIMO_PRESETS.map(p=>({...p,provider:'mimo',fullId:formatPresetId('mimo',p.id)}));
 },
 resolvePreset(id){
  const parsed=parsePresetId(id);
  if(!parsed||parsed.provider!=='mimo')return null;
  const item=MIMO_PRESETS.find(p=>p.id===parsed.voiceId);
  return item?{...item,provider:'mimo',fullId:formatPresetId('mimo',item.id)}:null;
 },
 modelForSynthesis({isPreset}){
  return isPreset?'mimo-v2.5-tts':'mimo-v2.5-tts-voiceclone';
 },
 buildSynthesizeRequest({text,voiceRef,isPreset,speechPrompt}){
  const model=this.modelForSynthesis({isPreset});
  const messages=[...(speechPrompt?[{role:'user',content:speechPrompt}]:[]),{role:'assistant',content:text}];
  return {
   model,
   body:{model,messages,audio:{format:'wav',voice:voiceRef}},
   transport:{path:'/chat/completions',method:'POST',requestType:'json',responseType:'json',expectedFormat:'wav'}
  };
 },
 parseSynthesizeResponse(r){
  const data=r?.choices?.[0]?.message?.audio?.data;
  const finishReason=r?.choices?.[0]?.finish_reason||'stop';
  return {base64:typeof data==='string'?data:'',format:'wav',finishReason,usage:r?.usage||null};
 },
 buildDesignRequest({description,previewText}){
  const custom=typeof previewText==='string'&&!!previewText.trim();
  const messages=[{role:'user',content:description}];
  if(custom)messages.push({role:'assistant',content:previewText});
  return {
   model:'mimo-v2.5-tts-voicedesign',
   body:{model:'mimo-v2.5-tts-voicedesign',messages,audio:{format:'wav',optimize_text_preview:!custom}},
   transport:{path:'/chat/completions',method:'POST',requestType:'json',responseType:'json',expectedFormat:'wav'}
  };
 },
 parseDesignResponse(r,custom,previewText){
  const message=r?.choices?.[0]?.message,data=message?.audio?.data;
  const finishReason=r?.choices?.[0]?.finish_reason||'stop';
  return {
   base64:typeof data==='string'?data:'',
   format:'wav',
   finishReason,
   previewText:custom?previewText:(message?.final_text_preview||''),
   remoteVoiceId:null
  };
 },
 testVoiceId(){return 'preset:白桦';}
};

const minimaxAdapter={
 id:'minimax',
 protocol:'minimax_t2a',
 name:'MiniMax',
 capabilities(settings={}){
  return {
   presets:true,
   listVoices:false,
   cloneMode:'remote_register',
   voiceDesign:true,
   styleMode:'emotion_enum',
   maxTextLength:1000,
   cloneConcurrency:2,
   defaultFormat:'wav',
   supportsCustomBase:true,
   supportsModelSelect:true
  };
 },
 defaultVoices(){
  return {...providerOf('minimax').defaultVoices};
 },
 presets(){
  return MINIMAX_PRESETS.map(p=>({...p,provider:'minimax',fullId:formatPresetId('minimax',p.id)}));
 },
 resolvePreset(id){
  const parsed=parsePresetId(id);
  if(!parsed||parsed.provider!=='minimax')return null;
  const item=MINIMAX_PRESETS.find(p=>p.id===parsed.voiceId||p.remoteId===parsed.voiceId);
  return item?{...item,provider:'minimax',fullId:formatPresetId('minimax',item.id)}:null;
 },
 modelForSynthesis({settings}){
  return String(settings?.ttsModel||'').trim()||'speech-2.8-hd';
 },
 bindingKey(settings={}){
  return 'minimax_t2a:'+normalizeBase(settings.ttsBase||providerOf('minimax').base);
 },
 buildSynthesizeRequest({text,voiceRef,emotion,delivery,speaker,settings}){
  const model=this.modelForSynthesis({settings});
  const voiceSetting={voice_id:voiceRef,speed:1,vol:1,pitch:0};
  const mappedEmotion=mapMiniMaxEmotion(emotion,delivery,speaker);
  if(mappedEmotion)voiceSetting.emotion=mappedEmotion;
  const body={
   model,
   text,
   stream:false,
   output_format:'hex',
   voice_setting:voiceSetting,
   audio_setting:{sample_rate:24000,bitrate:128000,format:'wav',channel:1}
  };
  return {
   model,
   body,
   transport:{path:'/t2a_v2',method:'POST',requestType:'json',responseType:'json',expectedFormat:'wav'}
  };
 },
 parseSynthesizeResponse(r){
  const hex=r?.data?.audio;
  const base64=typeof hex==='string'&&hex.trim()?hexToBase64(hex):'';
  const format=detectAudioFormatFromBase64(base64,r?.extra_info?.audio_format||'wav');
  const usage=r?.extra_info?.usage_characters!=null?{characters:r.extra_info.usage_characters}:null;
  return {base64,format,finishReason:'stop',usage};
 },
 buildUploadVoiceRequest({voice}){
  const ext=voice?.format==='mp3'?'mp3':'wav';
  return {
   model:'minimax-files-upload',
   body:{purpose:'voice_clone'},
   transport:{
    path:'/files/upload',
    method:'POST',
    requestType:'multipart',
    multipart:{
     fields:{purpose:'voice_clone'},
     fileField:'file',
     audioId:voice.sample,
     filename:'reference.'+ext,
     mimeType:ext==='mp3'?'audio/mpeg':'audio/wav'
    },
    responseType:'json'
   }
  };
 },
 parseUploadVoiceResponse(r){
  const fileId=r?.file?.file_id;
  if(fileId===undefined||fileId===null||String(fileId).trim()==='')throw Error('MiniMax 未返回参考音频 file_id');
  return fileId;
 },
 buildCloneVoiceRequest({fileId,voice,settings}){
  const voiceId=makeMiniMaxVoiceId(voice);
  return {
   model:'minimax-voice-clone',
   body:{
    file_id:fileId,
    voice_id:voiceId,
    model:this.modelForSynthesis({settings}),
    need_noise_reduction:false,
    need_volume_normalization:true
   },
   transport:{path:'/voice_clone',method:'POST',requestType:'json',responseType:'json'},
   voiceId
  };
 },
 parseCloneVoiceResponse(r,fallbackVoiceId){
  return String(r?.voice_id||fallbackVoiceId||'').trim();
 },
 buildDesignRequest({description,previewText}){
  const custom=typeof previewText==='string'&&!!previewText.trim();
  const sampleText=custom?previewText.trim():'山里的风停了，故事才刚刚开始。';
  return {
   model:'minimax-voice-design',
   body:{prompt:description,preview_text:sampleText},
   transport:{path:'/voice_design',method:'POST',requestType:'json',responseType:'json'}
  };
 },
 parseDesignResponse(r,custom,previewText){
  const hex=r?.trial_audio;
  const base64=typeof hex==='string'&&hex.trim()?hexToBase64(hex):'';
  const format=detectAudioFormatFromBase64(base64,'mp3');
  const remoteVoiceId=typeof r?.voice_id==='string'&&r.voice_id.trim()?r.voice_id.trim():null;
  return {
   base64,
   format,
   finishReason:'stop',
   previewText:custom?previewText:'山里的风停了，故事才刚刚开始。',
   remoteVoiceId
  };
 },
 testVoiceId(){return 'preset:minimax:Chinese (Mandarin)_Male_Announcer';}
};

const ADAPTERS=new Map([
 ['mimo',mimoAdapter],
 ['minimax_t2a',minimaxAdapter]
]);

function registerAdapter(adapter){
 if(!adapter||!adapter.protocol)throw Error('TTS 适配器缺少 protocol');
 ADAPTERS.set(adapter.protocol,adapter);
}

function adapterFor(settings={}){
 const protocol=settings?.ttsProtocol||providerOf(settings?.ttsProvider||'mimo').protocol;
 return ADAPTERS.get(protocol)||mimoAdapter;
}

function resolveAnyPreset(id){
 const parsed=parsePresetId(id);
 if(!parsed)return null;
 for(const adapter of ADAPTERS.values()){
  if(adapter.id===parsed.provider){
   const item=adapter.resolvePreset(id);
   if(item)return item;
  }
 }
 return null;
}

function presetDescription(idOrName,settings={}){
 if(typeof idOrName==='string'&&idOrName.startsWith('preset:')){
  const found=resolveAnyPreset(idOrName);
  if(found)return found.description;
 }
 const current=adapterFor(settings).presets(settings).find(p=>p.id===idOrName||p.name===idOrName);
 if(current)return current.description;
 const legacy=MIMO_PRESETS.find(p=>p.id===idOrName);
 if(legacy)return legacy.description;
 return '';
}

function presetDisplayName(id){
 const found=resolveAnyPreset(id);
 if(found)return found.name;
 if(typeof id==='string'&&id.startsWith('preset:')){
  const parsed=parsePresetId(id);
  return parsed?.voiceId||id.slice(7);
 }
 return String(id||'');
}

function isPresetCompatible(id,settings={}){
 const parsed=parsePresetId(id);
 if(!parsed)return true;
 return !!adapterFor(settings).resolvePreset(id);
}

return {
 PROVIDERS,
 PROTOCOLS,
 MIMO_PRESETS,
 MINIMAX_PRESETS,
 MINIMAX_MODELS,
 hexToBase64,
 detectAudioFormatFromBase64,
 parsePresetId,
 formatPresetId,
 mapMiniMaxEmotion,
 providerOf,
 registerAdapter,
 adapterFor,
 resolveAnyPreset,
 presetDescription,
 presetDisplayName,
 isPresetCompatible
};
});
