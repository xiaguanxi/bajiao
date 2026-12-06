const {test}=require('node:test'),assert=require('node:assert/strict');
const crypto=require('node:crypto');
const Tts=require('../app/src/main/assets/tts-adapters.js');
const S=require('../app/src/main/assets/settings-model.js');
const V=require('../app/src/main/assets/core.js');
const {wav}=require('./audio-quality.test.cjs');
const {waveInfo,mergeWave}=require('./node-io.cjs');

const sampleWav=wav([{seed:2,seconds:1.5}]);
const sampleHex=sampleWav.toString('hex');

function createHarness(handler,settingsPatch={}){
 const stored=new Map(),calls=[];
 const io={
  saveState:async()=>{},
  features:{direction:false},
  request:async(provider,body,settings,transport)=>{
   calls.push({provider,body,settings,transport});
   return handler(provider,body,settings,transport,calls);
  },
  saveRawAudio:async(base64,format='wav')=>{
   const bytes=Buffer.from(base64,'base64');
   const id=crypto.createHash('sha256').update(bytes).digest('hex')+'.'+(format==='mp3'?'mp3':'wav');
   stored.set(id,bytes);
   return {id,size:bytes.length,duration:format==='wav'?waveInfo(bytes).duration:1.5,format,playable:true};
  },
  saveAudio:async(base64,format='wav')=>{
   const bytes=Buffer.from(base64,'base64');
   const id=crypto.createHash('sha256').update(bytes).digest('hex')+'.'+(format==='mp3'?'mp3':'wav');
   stored.set(id,bytes);
   return {id,size:bytes.length,duration:format==='wav'?waveInfo(bytes).duration:1.5,format};
  },
  readAudio:async id=>({base64:stored.get(id).toString('base64')}),
  mergeAudio:async ids=>{
   const bytes=mergeWave(ids.map(id=>stored.get(id)));
   const id=crypto.createHash('sha256').update(bytes).digest('hex')+'.wav';
   stored.set(id,bytes);
   return {id,duration:waveInfo(bytes).duration};
  },
  sleep:async()=>{}
 };
 const e=new V.Engine(io);
 e.state.settings=S.normalize({...e.state.settings,...settingsPatch});
 return {e,stored,calls};
}

test('MiniMax emotion mapper handles affirmative, negated and narrator contexts',()=>{
 assert.equal(Tts.mapMiniMaxEmotion('','任意','旁白'),'calm');
 assert.equal(Tts.mapMiniMaxEmotion('愤怒','怒斥对方','甲'),'angry');
 assert.equal(Tts.mapMiniMaxEmotion('没有生气，略带担忧','克制温和','甲'),'calm');
 assert.equal(Tts.mapMiniMaxEmotion('欣喜','微笑着说','甲'),'happy');
 assert.equal(Tts.mapMiniMaxEmotion('压低声音','轻声细语','甲'),'whisper');
 assert.equal(Tts.mapMiniMaxEmotion('悲伤','哽咽道','甲'),'sad');
});

test('MiniMax t2a_v2 synthesizes preset audio from hex response and records usage',async()=>{
 const {e,stored,calls}=createHarness((provider,body,settings,transport)=>{
  assert.equal(provider,'tts');
  assert.equal(transport.path,'/t2a_v2');
  assert.equal(body.model,'speech-2.8-hd');
  assert.equal(body.output_format,'hex');
  assert.equal(body.voice_setting.voice_id,'male-qn-jingying');
  assert.equal(body.voice_setting.emotion,'happy');
  assert.equal(body.audio_setting.sample_rate,24000);
  assert.equal(body.audio_setting.format,'wav');
  return {data:{audio:sampleHex,status:2},extra_info:{audio_format:'wav',usage_characters:12},base_resp:{status_code:0,status_msg:'success'}};
 },{ttsProvider:'minimax',ttsProtocol:'minimax_t2a',ttsModel:'speech-2.8-hd'});
 const file=await e.synthesize('今天真是好天气！','preset:minimax:male-qn-jingying','开心');
 assert.equal(calls.length,1);
 assert(stored.get(file.id).equals(sampleWav));
 assert.equal(e.state.usage.at(-1).characters,12);
});

test('MiniMax remote voice clone uploads once, caches remoteBindings and reuses across lines',async()=>{
 const {e,stored,calls}=createHarness((provider,body,settings,transport)=>{
  if(transport.path==='/files/upload'){
   assert.equal(transport.requestType,'multipart');
   assert.equal(transport.multipart.fields.purpose,'voice_clone');
   assert.equal(transport.multipart.audioId,'ref-sample.wav');
   return {file:{file_id:987654321},base_resp:{status_code:0,status_msg:'success'}};
  }
  if(transport.path==='/voice_clone'){
   assert.equal(body.file_id,987654321);
   assert(body.voice_id.startsWith('bj'));
   return {voice_id:body.voice_id,base_resp:{status_code:0,status_msg:'success'}};
  }
  if(transport.path==='/t2a_v2'){
   assert(body.voice_setting.voice_id.startsWith('bj'));
   return {data:{audio:sampleHex,status:2},base_resp:{status_code:0,status_msg:'success'}};
  }
  throw Error('unexpected path '+transport.path);
 },{ttsProvider:'minimax',ttsProtocol:'minimax_t2a',ttsBase:'https://api.minimaxi.com/v1',ttsModel:'speech-2.6-hd'});
 stored.set('ref-sample.wav',sampleWav);
 const voice={id:'v-hero',name:'沉稳男声',description:'青年男性，低沉稳重',sample:'ref-sample.wav',format:'wav',source:'import',enabled:true};
 e.state.voices.push(voice);

 await e.synthesize('第一句台词。','v-hero','平静');
 await e.synthesize('第二句台词。','v-hero','愤怒');

 const paths=calls.map(c=>c.transport.path);
 assert.deepEqual(paths,['/files/upload','/voice_clone','/t2a_v2','/t2a_v2']);
 const binding=voice.remoteBindings['minimax_t2a:https://api.minimaxi.com/v1'];
 assert(binding&&binding.voiceId&&binding.sampleHash==='ref-sample.wav');
});

test('MiniMax voice design returns sample and pre-populates remoteBindings for zero-upload synthesis',async()=>{
 const {e,calls}=createHarness((provider,body,settings,transport)=>{
  if(transport.path==='/voice_design'){
   assert.equal(body.prompt,'温和知性的中年女声');
   return {voice_id:'ttv-voice-designed-123',trial_audio:sampleHex,base_resp:{status_code:0,status_msg:'success'}};
  }
  if(transport.path==='/t2a_v2'){
   assert.equal(body.voice_setting.voice_id,'ttv-voice-designed-123');
   return {data:{audio:sampleHex,status:2},base_resp:{status_code:0,status_msg:'success'}};
  }
  throw Error('unexpected path '+transport.path);
 },{ttsProvider:'minimax',ttsProtocol:'minimax_t2a',ttsBase:'https://api.minimaxi.com/v1'});

 const designed=await e.design('温和知性的中年女声','山里的风停了。');
 await e.saveVoice(designed);
 await e.synthesize('后续对白直接使用设计好的云端音色。',designed.id,'平静');
 assert.deepEqual(calls.map(c=>c.transport.path),['/voice_design','/t2a_v2']);
});

test('cross-provider preset mismatch gives clear error and provider switching isolates settings and defaults',async()=>{
 const {e}=createHarness(()=>{throw Error('should not call network');},{ttsProvider:'minimax',ttsProtocol:'minimax_t2a'});
 await assert.rejects(e.synthesize('测试','preset:白桦'),/MiMo 预设.*MiniMax.*不兼容/);

 // Draft provider switching preserves per-provider headers and profiles independently
 const settings=S.normalize();
 const draft=new S.Draft('mimo',settings,[{name:'X-MiMo',value:'m1'}]);
 draft.switchTtsProvider('minimax',[{name:'X-MiniMax',value:'mm1'}]);
 assert.equal(draft.value.ttsProvider,'minimax');
 assert.equal(draft.value.ttsProtocol,'minimax_t2a');
 assert.equal(draft.value.ttsBase,'https://api.minimaxi.com/v1');
 assert.equal(draft.value.ttsModel,'speech-2.8-hd');
 assert.deepEqual(draft.credential.headers,[{name:'X-MiniMax',value:'mm1'}]);
 draft.set('ttsBase','https://api.minimax.io/v1');
 draft.set('ttsModel','speech-2.6-turbo');
 draft.switchTtsProvider('mimo',[{name:'X-MiMo',value:'m1'}]);
 assert.equal(draft.value.ttsProvider,'mimo');
 assert.equal(draft.value.ttsBase,'https://api.xiaomimimo.com/v1');
 assert.deepEqual(draft.credential.headers,[{name:'X-MiMo',value:'m1'}]);
 draft.switchTtsProvider('minimax',[{name:'X-MiniMax',value:'mm1'}]);
 assert.equal(draft.value.ttsBase,'https://api.minimax.io/v1');
 assert.equal(draft.value.ttsModel,'speech-2.6-turbo');
});

test('pluggable adapter without voiceDesign gracefully degrades pipeline without calling design',async()=>{
 const customAdapter={
  id:'mock_plain',
  protocol:'mock_plain',
  name:'MockPlain',
  capabilities:()=>({presets:true,listVoices:false,cloneMode:'none',voiceDesign:false,styleMode:'none',maxTextLength:300,cloneConcurrency:1,defaultFormat:'wav',supportsCustomBase:true,supportsModelSelect:true}),
  defaultVoices:()=>({narrator:'preset:白桦',maleLead:null,femaleLead:null}),
  presets:()=>[{id:'v1',name:'清亮男声',remoteId:'v1',description:'青年男性',provider:'mock_plain',fullId:'preset:mock_plain:v1'}],
  resolvePreset:id=>id==='preset:mock_plain:v1'?{id:'v1',name:'清亮男声',remoteId:'v1',description:'青年男性',provider:'mock_plain',fullId:'preset:mock_plain:v1'}:null,
  buildSynthesizeRequest:({text,voiceRef})=>({model:'mock-tts',body:{input:text,voice:voiceRef},transport:{path:'/audio/speech',method:'POST',requestType:'json',responseType:'binary',expectedFormat:'wav'}}),
  parseSynthesizeResponse:r=>({base64:r?.data||'',format:'wav',finishReason:'stop'}),
  testVoiceId:()=>'preset:mock_plain:v1'
 };
 Tts.registerAdapter(customAdapter);
 const {e}=createHarness(async(provider,body,settings,transport)=>{
  if(provider==='llm'){
   const prompt=String(body.messages?.[1]?.content||'');
   if(prompt.includes('先为指定角色确定目标声线的性别和年龄')){
    return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({targets:[{name:'路人甲',gender:'m',age:'old'}]})}}]};
   }
   return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({characters:[{name:'路人甲',description:'低沉苍老的老年男声',aliases:[],bitPart:false,storyRole:'other',roleEvidence:''}],lines:[{id:0,speaker:'路人甲',emotion:'平静',confidence:0.95}],summary:'对话'})}}]};
  }
  return {audioFile:{id:'bin.wav',duration:1.2,format:'wav',playable:true}};
 });
 e.state.settings.ttsProtocol='mock_plain';
 // Rejects voice clone cleanly
 e.state.voices.push({id:'v-local',name:'本地音色',description:'男声',sample:'x.wav',format:'wav',source:'import',enabled:true});
 await assert.rejects(e.synthesize('你好','v-local'),/不支持参考音频克隆/);
 await assert.rejects(e.design('男声'),/不支持 AI 设计音色/);
 // Pipeline does not crash when voiceDesign is false; leaves unmatched role waiting for user choice
 const b=await e.addBook('降级测试','第一章\n“你好。”');
 await e.enqueue(b.id,[b.chapters[0].id]);
 assert.equal(e.state.tasks[0].status,'waiting');
});
