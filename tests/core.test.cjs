const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {Engine,units,splitBook,parseJson,normalize,styleTagOf,tagTextOf,isBitPart,isPunctOnly,punctSilenceMs,expectedSpeechSec,isAudioTooLong,splitChapters}=require('../app/src/main/assets/core.js');
function io(){return {features:{direction:false},saveState:async()=>{},request:async()=>{throw Error('Unexpected request')},mergeAudio:async ids=>({id:'merged.wav',duration:ids.length}),saveAudio:async()=>({id:'sample.wav'}),readAudio:async()=>({base64:'AA=='})};}
test('sentence segmentation preserves every non-whitespace character including quotes',()=>{for(const t of ['甲说：“别走！”她停下。\n门开了。','"Hello." John said.','“未闭合的对白','a'.repeat(600),'甲「你好。」乙『再见！』'])assert.equal(normalize(units(t).map(x=>x.text).join('')),normalize(t));});
test('chapter headings and large chapters are safely split',()=>{assert.equal(splitBook('第一章 开始\n正文\n第二章 结束\n结尾').length,2);assert.equal(splitBook('a'.repeat(30000)).length,1);assert.throws(()=>splitBook('  '));});
test('MiniMax thinking and code fence JSON are removed',()=>{assert.deepEqual(parseJson('<think>reason</think>```json\n{"ok":true}\n```'),{ok:true});assert.throws(()=>parseJson('hello'));});
test('LLM duplicate identifiers leave original sentences editable without replacing text',async()=>{const e=new Engine(io()),b=await e.addBook('test','甲。乙。');e.state.settings.mode='manual';e.llm=async()=>({characters:[],lines:[{id:0,speaker:'旁白',emotion:'平静',confidence:1},{id:0,speaker:'旁白',emotion:'平静',confidence:1}]});await e.analyze(b.id,b.chapters[0].id);const c=b.chapters[0];assert.equal(normalize(c.segments.map(s=>s.text).join('')),normalize(c.text));assert(c.segments.every(s=>s.annotationStatus==='failed'));});
test('invalid voice ids returned by LLM are rejected',async()=>{const e=new Engine(io()),b=await e.addBook('test','甲。');b.characters.push({name:'甲',description:'男声',voice:null});e.state.voices.push({id:'real',description:'男声',enabled:true});e.llm=async(_,options)=>options?.task==='voice-targets'?{targets:[{name:'甲',gender:'m',age:'unknown'}]}:{matches:[{name:'甲',voiceId:'hallucinated'}]};await e.matchCharacters(b.id,['甲']);assert.equal(b.characters[1].voice,null);});
test('manual design pauses only blocked role and preserves completed narrator audio',async()=>{const e=new Engine(io()),b=await e.addBook('t','甲。乙。'),c=b.chapters[0];e.state.settings.mode='manual';c.segments=[{id:0,text:'甲。',speaker:'旁白',emotion:'平静',confidence:1,audio:null},{id:1,text:'乙。',speaker:'乙',emotion:'平静',confidence:1,audio:null}];b.characters.push({name:'乙',description:'少年',voice:null});e.design=async()=>({id:'new',sample:'reference.wav',description:'少年',enabled:true});let calls=0;e.synthesize=async()=>({id:'audio-'+(++calls)});await e.enqueue(b.id,[c.id]);assert.equal(e.state.tasks[0].status,'waiting');assert.equal(calls,1);assert(c.segments[0].audio);await e.accept(b.id,'乙');assert.equal(e.state.tasks[0].status,'done');assert.equal(calls,2);assert.equal(e.state.voices.length,1);});
test('auto design saves reference and completes without confirmation',async()=>{const e=new Engine(io()),b=await e.addBook('t','甲。'),c=b.chapters[0];e.state.settings.mode='auto';b.characters.push({name:'甲',voice:null,description:'少年'});c.segments=[{id:0,text:'甲。',speaker:'甲',emotion:'平静',confidence:1}];e.design=async()=>({id:'voice',sample:'ref.wav'});e.synthesize=async()=>({id:'out.wav'});await e.enqueue(b.id,[c.id]);assert.equal(e.state.tasks[0].status,'done');assert.equal(b.characters[1].voice,'voice');assert.equal(e.state.voices.length,1);});
test('failed segment retries without resynthesizing finished segments',async()=>{const e=new Engine(io()),b=await e.addBook('t','甲。乙。'),c=b.chapters[0];c.segments=units(c.text).map(x=>({...x,speaker:'旁白',confidence:1,emotion:'平静'}));let calls=[];e.synthesize=async text=>{calls.push(text);if(text==='乙。'&&calls.length===2)throw Error('音色不存在');return {id:text};};await e.enqueue(b.id,[c.id]);assert.equal(e.state.tasks[0].status,'failed');await e.resume(e.state.tasks[0].id);assert.equal(e.state.tasks[0].status,'done');assert.deepEqual(calls,['甲。','乙。','乙。']);});
test('task-level transient failure schedules a bounded retry and keeps finished segments',async()=>{const e=new Engine(io()),b=await e.addBook('t','甲。乙。'),c=b.chapters[0];c.segments=units(c.text).map(x=>({...x,speaker:'旁白',confidence:1,emotion:'平静'}));let calls=[];e.synthesize=async text=>{calls.push(text);if(text==='乙。'&&calls.length===2){const err=Error('timeout');err.retryable=true;throw err;}return {id:text};};await e.enqueue(b.id,[c.id]);const t=e.state.tasks[0];assert.equal(t.status,'queued');assert.equal(t.error.retryable,true);assert(t.nextRetryAt>Date.now());assert.equal(c.segments[0].audio,'甲。');await e.resume(t.id);assert.equal(t.status,'done');assert.deepEqual(calls,['甲。','乙。','乙。']);});
test('process interruption becomes queued on reload',()=>{const e=new Engine(io());e.state.tasks.push({status:'running'});const other=new Engine(io(),JSON.parse(JSON.stringify(e.state)));assert.equal(other.state.tasks[0].status,'queued');});
test('uncertain attribution requires correction even with an existing voice',async()=>{const e=new Engine(io()),b=await e.addBook('t','甲。'),c=b.chapters[0];e.state.settings.mode='manual';c.segments=[{id:0,text:'甲。',speaker:'旁白',confidence:.4,emotion:'平静'}];e.synthesize=async()=>{throw Error('must not synthesize')};await e.enqueue(b.id,[c.id]);assert.equal(e.state.tasks[0].status,'waiting');});
test('correcting a completed segment invalidates chapter output only',async()=>{const e=new Engine(io()),b=await e.addBook('t','甲。乙。'),c=b.chapters[0];c.audio='old.wav';c.segments=units(c.text).map(x=>({...x,speaker:'旁白',confidence:1,emotion:'平静',audio:'a'+x.id}));await e.correct(b.id,c.id,1,'旁白','紧张');assert.equal(c.audio,'old.wav');assert.equal(c.audioStale,true);assert.equal(c.originalAudio,'old.wav');assert.equal(c.segments[0].audio,'a0');assert.equal(c.segments[1].audio,null);});
test('sample import derives acoustic description and short name and rejects unsupported formats',async()=>{const e=new Engine(io());const v=await e.importVoice({name:'低沉.温润.wav',id:'x',format:'wav',size:100});assert.equal(v.description,'低沉.温润');assert.equal(v.name,'低沉声音');await assert.rejects(e.importVoice({format:'m4a'}));await assert.rejects(e.importVoice({format:'wav',size:8000000}));});
test('persist serializes snapshots to prevent stale overwrite',async()=>{const seen=[];const e=new Engine({...io(),saveState:async text=>{await new Promise(r=>setTimeout(r,5));seen.push(JSON.parse(text).settings.voiceAdoptionMode);}});e.state.settings.mode='manual';const a=e.persist();e.state.settings.mode='auto';const b=e.persist();await Promise.all([a,b]);assert.deepEqual(seen,['review','auto']);});
test('nonstandard numeric heading without chapter suffix is recognized',()=>{const {chapterWarnings}=require('../app/src/main/assets/core');const c=splitBook('第0055章 前章\n甲\n第0056 云腾致雨\n乙\n第0057章 后章\n丙');assert.equal(c.length,3);assert.equal(c[1].text,'乙');assert.deepEqual(chapterWarnings(c),[]);assert.equal(chapterWarnings([...c,c[1]]).length,1);});
test('narrative cannot be attributed to a character even when the model does so',async()=>{const e=new Engine(io()),b=await e.addBook('t','陆涯心想，还是回家吧。\n“走了。”');e.llm=async()=>({characters:[{name:'陆涯',description:'青年男声'}],lines:[{id:0,speaker:'陆涯',emotion:'平静',confidence:.99},{id:1,speaker:'陆涯',emotion:'平静',confidence:.99}]});await e.analyze(b.id,b.chapters[0].id);assert.equal(b.chapters[0].segments[0].speaker,'旁白');assert.equal(b.chapters[0].segments[1].speaker,'陆涯');});
test('incremental persistence writes only changed chapter and retries failed snapshots',async()=>{const writes=[];let failure=false;const e=new Engine({...io(),saveSnapshot:async(header,chapters)=>{if(failure){failure=false;throw Error('disk failure');}writes.push({header:JSON.parse(header),chapters:JSON.parse(chapters)});}}),b=await e.addBook('t','第一章\n甲。\n第二章\n乙。');assert.equal(writes[0].chapters.length,2);await e.persist();assert.equal(writes[1].chapters.length,0);b.chapters[1].summary='changed';e.touch(b.chapters[1]);failure=true;await assert.rejects(e.persist());await e.persist();assert.equal(writes.at(-1).chapters.length,1);assert.equal(writes.at(-1).chapters[0].summary,'changed');assert.deepEqual(writes.at(-1).header.books[0].chapters.map(c=>c.id),[b.chapters[0].id,b.chapters[1].id]);});
test('invented role names are not accepted even with high model confidence',async()=>{const e=new Engine(io()),b=await e.addBook('t','双胞胎女娃来了。\n“你好。”');e.state.settings.mode='manual';e.llm=async()=>({characters:[{name:'双胞胎女娃A',description:'女孩'}],lines:[{id:0,speaker:'旁白',emotion:'平静',confidence:1},{id:1,speaker:'双胞胎女娃A',emotion:'平静',confidence:1}]});await e.analyze(b.id,b.chapters[0].id);assert(!b.characters.some(c=>c.name==='双胞胎女娃A'));assert.equal(b.chapters[0].segments[1].speaker,'未知角色');assert.equal(b.chapters[0].segments[1].confidence,0);});
test('pause between analysis batches resumes from saved draft without repeating calls',async()=>{const e=new Engine({...io(),features:{batching:true,direction:false}}),b=await e.addBook('t','一句话。'.repeat(95));let paused=false,calls=[];e.llm=async prompt=>{const lines=JSON.parse(prompt.split('本批片段：')[1]);calls.push(lines[0].id);paused=true;return {characters:[],lines:lines.map(x=>({id:x.id,speaker:'旁白',emotion:'自然',confidence:1}))};};await e.analyze(b.id,b.chapters[0].id,()=>paused);assert.equal(b.chapters[0].segments.length,95);assert.equal(b.chapters[0].segments.filter(s=>s.annotationStatus==='complete').length,90);assert.equal(b.chapters[0].analysisDraft.next,90);await e.analyze(b.id,b.chapters[0].id);assert.deepEqual(calls,[0,90]);assert.equal(b.chapters[0].segments.length,95);assert.equal(b.chapters[0].analysisDraft,undefined);});
test('manual editing during synthesis discards stale audio and permits a clean retry',async()=>{const e=new Engine(io());e.state.settings.mode='manual';const b=await e.addBook('t','甲。'),c=b.chapters[0];c.segments=[{id:0,text:'甲。',speaker:'旁白',emotion:'旧情绪',confidence:1}];e.synthesize=async()=>{await e.correct(b.id,c.id,0,'旁白','新情绪');return {id:'stale.wav'};};await e.enqueue(b.id,[c.id]);assert.equal(e.state.tasks[0].status,'waiting');assert.equal(c.segments[0].audio,null);e.synthesize=async()=>({id:'fresh.wav'});await e.resume(e.state.tasks[0].id);assert.equal(c.segments[0].audio,'fresh.wav');assert.equal(e.state.tasks[0].status,'done');});
test('changing a bound voice preserves all completed chapter audio and tasks',async()=>{const e=new Engine(io()),b=await e.addBook('t','第一章\n甲。\n第二章\n乙。');b.characters.push({name:'角色',voice:'preset:白桦'});for(const c of b.chapters){c.audio='chapter.wav';c.segments=[{id:0,speaker:'角色',audio:'role.wav'},{id:1,speaker:'旁白',audio:'narrator.wav'}];e.state.tasks.push({id:c.id,bookId:b.id,chapterId:c.id,status:'done',done:2});}const chapters=JSON.stringify(b.chapters),tasks=JSON.stringify(e.state.tasks);await e.bind(b.id,'角色','preset:茉莉');assert.equal(b.characters[1].voice,'preset:茉莉');assert.equal(JSON.stringify(b.chapters),chapters);assert.equal(JSON.stringify(e.state.tasks),tasks);});
test('malformed batch is retried with fewer lines without corrupting source',async()=>{const e=new Engine({...io(),features:{batching:true,direction:false}}),b=await e.addBook('t','一句话。'.repeat(50));let calls=[];e.llm=async prompt=>{const lines=JSON.parse(prompt.split('本批片段：')[1]);calls.push(lines.length);return {characters:[],lines:(calls.length===1?lines.slice(1):lines).map(x=>({id:x.id,speaker:'旁白',emotion:'自然',confidence:1}))};};await e.analyze(b.id,b.chapters[0].id);assert.deepEqual(calls,[50,1]);assert.equal(b.chapters[0].segments.length,50);assert.equal(b.chapters[0].analysisIssues.length,1);});
test('lazy chapter metadata saves without overwriting body and shared loads deduplicate',async()=>{const e=new Engine(io()),b=await e.addBook('t','甲。');const original=JSON.parse(JSON.stringify(b.chapters[0]));b.chapters[0]={id:original.id,title:original.title,textLength:2,segmentCount:0,unloaded:true,segments:[]};let reads=0,writes=[];const lazy=new Engine({...io(),loadChapter:async()=>{reads++;return original;},saveSnapshot:async(h,c)=>writes.push(JSON.parse(c))},e.state);await lazy.persist();assert.equal(writes[0].length,0);await Promise.all([lazy.ensureChapter(b.id,original.id),lazy.ensureChapter(b.id,original.id)]);assert.equal(reads,1);assert.equal(lazy.chapter(b.id,original.id).text,'甲。');assert.equal(lazy.chapter(b.id,original.id).unloaded,undefined);});
test('model attribution is trusted; explicit speech cue still applies',async()=>{const e=new Engine(io()),b=await e.addBook('t','暮雨神色慌张。\n“喂。”\n霏霏说道：\n“你好。”');b.characters.push({name:'双胞胎女娃',aliases:[]});e.llm=async()=>({characters:[{name:'暮雨',description:'女孩'},{name:'霏霏',description:'女孩'}],lines:units(b.chapters[0].text).map(x=>({id:x.id,speaker:x.id%2?'双胞胎女娃':'旁白',emotion:'自然',confidence:.99}))});await e.analyze(b.id,b.chapters[0].id);assert.equal(b.chapters[0].segments[1].speaker,'双胞胎女娃');assert.equal(b.chapters[0].segments[3].speaker,'霏霏');});
test('dialogue continuation keeps model speaker without heuristic override',async()=>{const e=new Engine(io()),b=await e.addBook('t','甲说道：\n“来了。”\n乙点点头。\n“坐吧。”');b.characters.push({name:'甲',description:'男声',voice:null},{name:'乙',description:'男声',voice:null});e.llm=async()=>({characters:[],lines:[{id:0,speaker:'旁白',emotion:'平静',confidence:1},{id:1,speaker:'甲',emotion:'平静',confidence:.9},{id:2,speaker:'旁白',emotion:'平静',confidence:1},{id:3,speaker:'甲',emotion:'平静',confidence:.9}]});await e.analyze(b.id,b.chapters[0].id);assert.equal(b.chapters[0].segments[3].speaker,'甲');assert.equal(b.chapters[0].segments[3].confidence,.9);});
test('resetChapters clears annotation audio and task records while keeping text',async()=>{const e=new Engine(io()),b=await e.addBook('t','X');const c=b.chapters[0];c.segments=[{id:0,text:'X',speaker:'BY',confidence:1,emotion:'E',audio:'a0'}];c.audio='ch.wav';c.status='ready';e.state.tasks.push({id:'t1',bookId:b.id,chapterId:c.id,status:'done',done:1,total:1});const n=await e.resetChapters(b.id,[c.id]);assert.equal(n,1);assert.deepEqual(c.segments,[]);assert.equal(c.audio,null);assert.equal(c.status,'raw');assert.equal(e.state.tasks.length,0);});
test('segment timestamps prefer measured durations over estimates',()=>{const{computeSegmentTimestamps}=require('../app/src/main/assets/core.js');const segs=computeSegmentTimestamps([{id:0,text:'x',speaker:'p',durMs:1000,audio:'a'},{id:1,text:'yyyyyyyy',speaker:'p',durMs:3000,audio:'b'}],4);assert.equal(segs[0].startMs,0);assert.equal(segs[0].endMs,1000);assert.equal(segs[1].startMs,1000);assert.equal(segs[1].endMs,4000);});
test('calibrateDurations fills missing per-sentence durations',async()=>{const{Engine}=require('../app/src/main/assets/core.js');let got=null;const io2={saveState:async()=>{},audioDurations:async ids=>{got=ids;return {[ids[0]]:1234}}};const e=new Engine(io2);const b={id:'b',chapters:[{id:'c',segments:[{id:0,text:'x',audio:'a.wav'},{id:1,text:'y',audio:'skip'}]}]};e.state.books.push(b);const n=await e.calibrateDurations('b','c');assert.equal(n,1);assert.equal(b.chapters[0].segments[0].durMs,1234);assert.deepEqual(got,['a.wav']);});
test('auto mode adopts new design without waiting',async()=>{const{Engine}=require('../app/src/main/assets/core.js');const io2={saveState:async()=>{},mergeAudio:async ids=>({id:'m.wav',duration:ids.length}),saveAudio:async()=>({id:'s.wav'})};const e=new Engine(io2);e.state.settings.mode='auto';const b=await e.addBook('t','X');const c=b.chapters[0];c.segments=[{id:0,text:'X',speaker:'R',emotion:'E',confidence:1}];b.characters.push({name:'R',voice:null,description:'D'});e.design=async()=>({id:'v1',sample:'r.wav'});e.synthesize=async()=>({id:'o.wav',duration:1});await e.enqueue(b.id,[c.id]);assert.equal(e.state.tasks[0].status,'done');assert.equal(b.characters.find(r=>r.name==='R').voice,'v1');});
test('speaker threshold defaults to 0.5 and gates synthesis',async()=>{const e=new Engine(io());e.state.settings.mode='manual';assert.equal(e.spkThr(),0.5);const b=await e.addBook('t','甲。');b.characters.push({name:'甲',description:'男声',voice:'preset:白桦'});const mk=(text,conf)=>({id:0,text,speaker:'甲',confidence:conf,emotion:'平静',audio:null});b.chapters[0].segments=[mk('甲。',0.6)];e.synthesize=async()=>({id:'out.wav'});await e.enqueue(b.id,[b.chapters[0].id]);assert.equal(e.state.tasks[0].status,'done');e.state.settings.speakerThreshold=0.8;const c2={id:'c2',title:'乙章',text:'乙。',status:'raw',segments:[mk('乙。',0.6)]};b.chapters.push(c2);await e.enqueue(b.id,[c2.id]);assert.equal(e.state.tasks[1].status,'waiting');});
test('invalid speaker threshold falls back to 0.5',()=>{const e=new Engine(io(),{version:1,books:[],voices:[],tasks:[],settings:{speakerThreshold:9},read:{},usage:[]});assert.equal(e.spkThr(),0.5);});
test('analyze prompt carries full-chapter context and inference rules',async()=>{const e=new Engine(io()),b=await e.addBook('t','沈砚推开木门。\n“你终于来了。”');let prompt='';e.llm=async p=>{prompt=p;const lines=JSON.parse(p.split('本批片段：')[1]);return {characters:[],lines:lines.map(x=>({id:x.id,speaker:'旁白',emotion:'平静',confidence:0.9})),summary:''};};await e.analyze(b.id,b.chapters[0].id);for(const k of ['本章完整上下文','前文摘要','对话轮次','本章前文已判定','纯动作描写'])assert(prompt.includes(k),'prompt 缺 '+k);});

test('deleteBook removes book, cleans tasks, and deletes audio files', async () => {
 const adapter = io(), e = new Engine(adapter);
 const deletedAudio = [];
 adapter.deleteAudio = async (ids) => { deletedAudio.push(...ids); return { count: ids.length, freedBytes: 1000 }; };
 const b = await e.addBook('测试书', ['第1章 序', '内容'].join('\n'));
 b.chapters[0].audio = 'ch1_audio.wav';
 b.chapters[0].segments = [{ id: 0, text: '内容', speaker: '旁白', audio: 'seg1_audio.wav' }];
 e.state.tasks.push({ id: 'task1', bookId: b.id, chapterId: b.chapters[0].id, status: 'done' });
 await e.deleteBook(b.id);
 assert.equal(e.state.books.length, 0);
 assert.equal(e.state.tasks.length, 0);
 assert(deletedAudio.includes('ch1_audio.wav'));
 assert(deletedAudio.includes('seg1_audio.wav'));
});

test('clearBookAudio and clearChapterAudio release audio files while keeping text and status', async () => {
 const adapter = io(), e = new Engine(adapter);
 const deletedAudio = [];
 adapter.deleteAudio = async (ids) => { deletedAudio.push(...ids); return { count: ids.length, freedBytes: 500 }; };
 const b = await e.addBook('测试小说', ['第001章 序章', '这是第一章正文内容。', '第002章 出发', '这是第二章正文内容。'].join('\n'));
 assert.equal(b.chapters.length, 2);
 b.chapters[0].audio = 'audio1.wav';
 b.chapters[0].listened = true;
 b.chapters[1].audio = 'audio2.wav';
 b.chapters[1].listened = false;
 const res = await e.clearBookAudio(b.id, { onlyListened: true });
 assert.equal(res.clearedCount, 1);
 assert.equal(b.chapters[0].audio, null);
 assert.equal(b.chapters[0].audioCleared, true);
 assert.equal(b.chapters[1].audio, 'audio2.wav');
 assert.equal(deletedAudio.includes('audio1.wav'), true);
 assert.equal(deletedAudio.includes('audio2.wav'), false);
 await e.clearChapterAudio(b.id, b.chapters[1].id);
 assert.equal(b.chapters[1].audio, null);
 assert.equal(b.chapters[1].audioCleared, true);
 assert.equal(deletedAudio.includes('audio2.wav'), true);
});

test('updatePlaybackProgress saves position, detects completion, and triggers autoDeletePlayed', async () => {
 const adapter = io(), e = new Engine(adapter);
 const deletedAudio = [];
 adapter.deleteAudio = async (ids) => { deletedAudio.push(...ids); return { count: ids.length, freedBytes: 200 }; };
 e.state.settings.autoDeletePlayed = true;
 const b = await e.addBook('长篇故事', ['第1章 序', '正文甲', '第2章 承', '正文乙'].join('\n'));
 const c = b.chapters[0];
 c.audio = 'ch1_finish.wav';
 c.duration = 100;
 let res = await e.updatePlaybackProgress(b.id, c.id, 50000, 100000);
 assert.equal(res.listened, false);
 assert.equal(b.lastPlayedChapterId, c.id);
 assert.equal(b.lastPlayedPosition, 50000);
 assert.equal(c.audio, 'ch1_finish.wav');
 res = await e.updatePlaybackProgress(b.id, c.id, 99000, 100000);
 assert.equal(res.listened, true);
 assert.equal(res.newlyFinished, true);
 assert.equal(c.audio, 'ch1_finish.wav', 'default keepRecentCount=2 retains current chapter');
 e.state.settings.keepRecentCount = 0;
 const c2 = b.chapters[1];
 c2.audio = 'ch2_finish.wav';
 c2.duration = 100;
 res = await e.updatePlaybackProgress(b.id, c2.id, 99000, 100000);
 assert.equal(c2.audio, 'ch2_finish.wav', 'never delete while playback is still running');
 res = await e.updatePlaybackProgress(b.id, c2.id, 100000, 100000, true);
 assert.equal(res.listened, true);
 assert.equal(c2.audio, null);
 assert.equal(c2.audioCleared, true);
 assert(deletedAudio.includes('ch2_finish.wav'));
});

test('garbageCollectAudio collects unreferenced audio files and removes them', async () => {
 const adapter = io(), e = new Engine(adapter);
 let cleanedKeep = null;
 adapter.cleanupAudio = async (keepIds) => { cleanedKeep = keepIds; return { deletedCount: 3, freedBytes: 3000, freedMb: 2.9 }; };
 const b = await e.addBook('书1', ['第1章 序', '段落'].join('\n'));
 b.chapters[0].audio = 'active_audio.wav';
 e.state.voices.push({ id: 'v1', sample: 'sample1.wav' });
 const res = await e.garbageCollectAudio();
 assert.equal(res.deletedCount, 3);
 assert(cleanedKeep.includes('active_audio.wav'));
 assert(cleanedKeep.includes('sample1.wav'));
});

test('units rejects non-string input with readable message', () => {
  assert.throws(() => units(undefined), /文本缺失/);
  assert.throws(() => units(123), /文本缺失/);
});

test('corrupt chapter file fails loudly without mutating stub', async () => {
  const adapter = io(), e = new Engine(adapter);
  const b = await e.addBook('t', '甲。');
  const orig = b.chapters[0];
  b.chapters[0] = { id: orig.id, title: orig.title, textLength: 2, segmentCount: 0, unloaded: true, segments: [] };
  const lazy = new Engine({ ...io(), loadChapter: async () => ({ id: orig.id, title: orig.title }) }, e.state);
  await assert.rejects(lazy.ensureChapter(b.id, orig.id), /文本缺失/);
  const c = lazy.chapter(b.id, orig.id);
  assert.equal(c.unloaded, true);
  assert.equal(typeof c.text, 'undefined');
});

test('legacy header without unloaded flag still lazy-loads body', async () => {
  const adapter = io(), e = new Engine(adapter);
  const b = await e.addBook('t', '甲。乙。');
  const orig = b.chapters[0];
  // 旧快照: header 章节既无 text 也无 unloaded 标记
  b.chapters[0] = { id: orig.id, title: orig.title, status: 'raw', textLength: 3, segmentCount: 0 };
  const lazy = new Engine({ ...io(), loadChapter: async () => orig }, e.state);
  const c = await lazy.ensureChapter(b.id, orig.id);
  assert.equal(c.text, '甲。乙。');
  assert.equal(c.unloaded, undefined);
});

test('cancel sticks and pause/resume refuse terminal states', async () => {
  const e = new Engine(io()), b = await e.addBook('t', '甲。'), c = b.chapters[0];
  c.segments = [{ id: 0, text: '甲。', speaker: '旁白', emotion: '平静', confidence: 1, audio: null }];
  e.synthesize = async () => ({ id: 'out.wav' });
  const p1 = e.enqueue(b.id, [c.id]);
  const t = e.state.tasks[0];
  await e.cancel(t.id);
  assert.equal(t.status, 'cancelled');
  await p1;
  assert.equal(t.status, 'cancelled');
  assert.ok(!c.audio);
  await e.pause(t.id);
  assert.equal(t.status, 'cancelled');
  await e.resume(t.id);
  assert.equal(t.status, 'cancelled');
});

test('removed task stops in-flight work without resurrection', async () => {
  const e = new Engine(io()), b = await e.addBook('t', '甲。'), c = b.chapters[0];
  c.segments = [{ id: 0, text: '甲。', speaker: '旁白', emotion: '平静', confidence: 1, audio: null }];
  let release;
  const gate = new Promise(r => { release = r; });
  e.synthesize = async () => { await gate; return { id: 'out.wav' }; };
  const p1 = e.enqueue(b.id, [c.id]);
  const t = e.state.tasks[0];
  await e.removeTask(t.id);
  assert.equal(e.state.tasks.length, 0);
  release();
  await p1;
  assert.equal(e.state.tasks.length, 0);
});

test('major roles never use lexical automatic reuse', async () => {
  const e = new Engine(io()), b = await e.addBook('t', '甲。');
  b.characters.push(
    { name: '陆涯', description: '二十一岁青年男子，声音清朗沉稳', aliases: [], voice: null },
    { name: '小女孩', description: '六七岁的小女孩，说话奶声奶气', aliases: [], voice: null },
    { name: '用了', description: '二十二岁青年男子，声音洪亮', aliases: [], voice: 'v-used' },
    { name: '老妇', description: '六十岁的老妇，声音慈祥', aliases: [], voice: null },
    { name: '老汉', description: '六十岁的老汉，嗓音苍老', aliases: [], voice: null });
  e.state.voices.push(
    { id: 'v1', description: '二十一岁的青年男子，声音清朗随性', enabled: true },
    { id: 'v-used', description: '二十二岁青年男子，声音洪亮有力', enabled: true },
    { id: 'v-girl', description: '六七岁的小女孩，奶声奶气，声音清亮', enabled: true });
  assert.equal(e.autoVoiceFor(b.id, '陆涯'), null);
  assert.equal(e.autoVoiceFor(b.id, '小女孩'), null);
  assert.equal(e.autoVoiceFor(b.id, '老妇'), null);
  assert.equal(e.autoVoiceFor(b.id, '老汉'), null);
});

test('confirmed task returns to chapter order without overriding manual priority', async () => {
  const e = new Engine(io()), b = await e.addBook('t', '第一章\n甲。\n第二章\n乙。\n第三章\n丙。');
  const calls = [];
  e.work = async (t) => { calls.push(t.chapterId); t.status = 'done'; };
  await e.enqueue(b.id, b.chapters.map(c => c.id));
  const ids = e.state.tasks.map(t => t.chapterId);
  e.state.tasks.forEach(t => { t.status = 'queued'; t.prio = 0; });
  e.state.tasks.find(t => t.chapterId === ids[1]).status = 'waiting';
  calls.length = 0;
  await e.resumeWaiting(b.id);
  assert.deepEqual(calls, ids);
});

test('resumed task jumps to front of queue', async () => {
  const e = new Engine(io()), b = await e.addBook('t', '第一章\n甲。\n第二章\n乙。');
  const calls = [];
  e.work = async (t) => { calls.push(t.chapterId); t.status = 'done'; };
  await e.enqueue(b.id, b.chapters.map(c => c.id));
  const ids = e.state.tasks.map(t => t.chapterId);
  e.state.tasks.forEach(t => { t.status = 'queued'; t.prio = 0; });
  e.state.tasks.find(t => t.chapterId === ids[1]).status = 'paused';
  calls.length = 0;
  await e.resume(e.state.tasks.find(t => t.chapterId === ids[1]).id);
  assert.equal(calls[0], ids[1]);
});

test('moveTask reorders pending tasks by priority', async () => {
  const e = new Engine(io()), b = await e.addBook('t', '第一章\n甲。\n第二章\n乙。\n第三章\n丙。');
  e.work = async (t) => { t.status = 'done'; };
  await e.enqueue(b.id, b.chapters.map(c => c.id));
  const ids = e.state.tasks.map(t => t.chapterId);
  e.state.tasks.forEach(t => { t.status = 'queued'; t.prio = 0; });
  await e.moveTask(e.state.tasks.find(t => t.chapterId === ids[2]).id, 'top');
  assert.equal(e.pendingOrder()[0].chapterId, ids[2]);
  await e.moveTask(e.state.tasks.find(t => t.chapterId === ids[2]).id, 'down');
  assert.equal(e.pendingOrder()[1].chapterId, ids[2]);
  await assert.rejects(e.moveTask('no-such-id', 'up'), /仅可调整/);
});

test('taskParallel runs multiple chapters concurrently', async () => {
  const e = new Engine(io()), b = await e.addBook('t', '第一章\n甲。\n第二章\n乙。');
  e.state.settings.taskParallel = 2;
  assert.equal(e.taskPar(), 2);
  e.state.settings.taskParallel = 9;
  assert.equal(e.taskPar(), 1);
  e.state.settings.taskParallel = 2;
  e.work = async (t) => { await new Promise(r => setTimeout(r, 50)); t.status = 'done'; };
  for (const c of b.chapters) e.state.tasks.push({id: c.id + '-t', bookId: b.id, chapterId: c.id, status: 'queued', prio: 0, created: Date.now()});
  const p = e.run();
  await new Promise(r => setTimeout(r, 10));
  assert.equal(e.state.tasks.filter(t => t.status === 'running').length, 2);
  await p;
  assert(e.state.tasks.every(t => t.status === 'done'));
});

test('ttsParallel defaults to 2 with safe fallback', () => {
  const e = new Engine(io());
  assert.equal(e.ttsPar(), 2);
  e.state.settings.ttsParallel = 4;
  assert.equal(e.ttsPar(), 4);
  e.state.settings.ttsParallel = 9;
  assert.equal(e.ttsPar(), 2);
});

test('LLM bit part files under alias and receives an independent voice in the opening window', async () => {
  const {isBitPart, splitEnsemble, bitPartVoiceDesc} = require('../app/src/main/assets/core.js');
  assert(isBitPart('路人甲'));assert(isBitPart('路人大婶'));assert(isBitPart('某甲'));
  assert(!isBitPart('乙'));assert(!isBitPart('沈砚'));
  assert.deepEqual(splitEnsemble('小女孩A和小女孩B'), ['小女孩A', '小女孩B']);
  assert.equal(splitEnsemble('沈砚'), null);
  assert(bitPartVoiceDesc('路人大婶').includes('女子'));
  const e = new Engine(io());
  const b = await e.addBook('t', '路人大婶说。\n“菜来了。”');
  e.llm = async () => ({characters: [{name: '路人大婶', description: '妇人声音', bitPart: true}], lines: [{id: 0, speaker: '旁白', emotion: '平静', confidence: 1}, {id: 1, speaker: '路人大婶', emotion: '热情', confidence: .99}]});
  await e.analyze(b.id, b.chapters[0].id);
  const seg = b.chapters[0].segments[1];
  assert.equal(seg.speaker, '路人大婶');assert.equal(seg.confidence, .99);
  assert(b.characters.some(r => r.name === '路人大婶' && r.bitPart));
  e.design = async (desc) => ({id: 'v1', sample: 's.wav', description: desc, enabled: true});
  e.synthesize = async () => ({id: 'a1'});
  await e.enqueue(b.id, [b.chapters[0].id]);
  assert.equal(b.characters.find(r => r.name === '路人大婶').voice, 'v1');
  assert.equal(e.state.tasks[0].status, 'done');
});

test('ensemble speech splits to one member without merged filing', async () => {
  const e = new Engine(io());
  const b = await e.addBook('t2', '两个女孩说。\n“我们来了。”');
  e.llm = async () => ({characters: [], lines: [{id: 0, speaker: '旁白', emotion: '平静', confidence: 1}, {id: 1, speaker: '小女孩A和小女孩B', emotion: '开心', confidence: .99}]});
  await e.analyze(b.id, b.chapters[0].id);
  assert.equal(b.chapters[0].segments[1].speaker, '小女孩A');
  assert(!b.characters.some(r => r.name.includes('小女孩A和小女孩B')));
});

test('parallel tasks share one global TTS budget', async () => {
  const e = new Engine(io());
  const b = await e.addBook('t', '第一章\n甲。\n第二章\n乙。');
  for (const c of b.chapters) c.segments = [{id: 0, text: 'a。', speaker: '旁白', confidence: 1, emotion: '平静', audio: null}, {id: 1, text: 'b。', speaker: '旁白', confidence: 1, emotion: '平静', audio: null}, {id: 2, text: 'c。', speaker: '旁白', confidence: 1, emotion: '平静', audio: null}, {id: 3, text: 'd。', speaker: '旁白', confidence: 1, emotion: '平静', audio: null}];
  e.state.settings.taskParallel = 2;
  e.state.settings.ttsParallel = 2;
  let cur = 0, peak = 0, n = 0;
  e.synthesize = async () => { n++; cur++; peak = Math.max(peak, cur); await new Promise(r => setTimeout(r, 40)); cur--; return {id: 'a' + n}; };
  await e.enqueue(b.id, b.chapters.map(c => c.id));
  assert(peak <= 2, 'TTS 并发峰值 ' + peak + ' 超出全局总量 2');
  assert(e.state.tasks.every(t => t.status === 'done'));
});

test('free-form direction never injects emotion tags into source text',()=>{
 for(const emotion of ['高兴','不生气，保持温柔','冷静但悲伤','没有疲惫感','又哭又笑']){assert.equal(styleTagOf(emotion),'');assert.equal(tagTextOf('你好。',emotion),'你好。');}
});
test('synthesize prefers whole-segment single call with pace hint',async()=>{
  const e=new Engine(io());
  e.state.voices.push({id:'v1',sample:'s.wav',format:'wav',enabled:true});
  const calls=[];
  const origRequest=e.request.bind(e);
  e.request=async(prov,body)=>{calls.push(body);return {choices:[{message:{audio:{data:require('./wav-fixture.cjs')()}}}]}};
  e.io.saveAudio=async()=>({id:'one.wav'});
  const out=await e.synthesize('甲说你好。今天天气不错。','v1','平静');
  assert.equal(out.id,'one.wav');
  assert.equal(calls.length,1);
  assert.equal(calls[0].messages[1].content,'甲说你好。今天天气不错。');
  assert.doesNotMatch(calls[0].messages[0].content,/280/);assert.match(calls[0].messages[0].content,/平静/);
});
test('whole-segment failure falls back to split synthesis',async()=>{
  const e=new Engine(io());
  e.state.voices.push({id:'v1',sample:'s.wav',format:'wav',enabled:true});
  let n=0;const bodies=[];
  e.request=async(prov,body)=>{n++;bodies.push(body);if(n===1)throw Object.assign(Error('too long'),{retryable:false});return {choices:[{message:{audio:{data:require('./wav-fixture.cjs')()}}}]}};
  let k=0;e.io.saveAudio=async()=>({id:'p'+(k++)+'.wav'});
  const out=await e.synthesize('甲。乙。','v1','高兴');
  assert.equal(out.id,'merged.wav');
  assert(n>=3);
  assert.deepEqual(bodies.slice(1).map(b=>b.messages[1].content),['甲。','乙。']);
});

test('whole-segment success discards stale split drafts without duplication',async()=>{
  const e=new Engine(io());
  e.state.voices.push({id:'v1',sample:'s.wav',format:'wav',enabled:true});
  let merges=0;
  e.io.mergeAudio=async()=>{merges++;return {id:'m.wav'};};
  e.request=async()=>({choices:[{message:{audio:{data:require('./wav-fixture.cjs')()}}}]});
  e.io.saveAudio=async()=>({id:'one.wav'});
  const out=await e.synthesize('甲。乙。','v1','平静',{files:[{id:'stale.wav'}]});
  assert.equal(out.id,'one.wav');
  assert.equal(merges,0);
});

test('organized group names file as one collective role',async()=>{
  assert.equal(isBitPart('黑莲十一人'),true);
  assert.equal(isBitPart('青城七子'),true);
  assert.equal(isBitPart('陆涯'),false);
  const e=new Engine(io());
  const b=await e.addBook('t','黑莲十一人起初觉得滑稽。\n黑莲十一人并不这么认为。');
  e.llm=async()=>({characters:[{name:'黑莲十一人',description:'一群男子，声音粗犷齐整',bitPart:true}],lines:[{id:0,speaker:'黑莲十一人',emotion:'平静',confidence:.9},{id:1,speaker:'黑莲十一人',emotion:'平静',confidence:.9}]});
  await e.analyze(b.id,b.chapters[0].id);
  const role=b.characters.find(r=>r.name==='黑莲十一人');
  assert(role&&role.bitPart===true);
  assert.equal(b.chapters[0].segments[0].speaker,'黑莲十一人');
  assert.equal(b.chapters[0].segments[0].confidence,.9);
});

test('model-named speaker is filed even when absent from characters list',async()=>{
  const e=new Engine(io());
  const b=await e.addBook('t','老妪忙喝道。\
“改变战术。”');
  e.llm=async()=>({characters:[],lines:[{id:0,speaker:'旁白',emotion:'平静',confidence:1},{id:1,speaker:'老妪',emotion:'威严',confidence:.9}]});
  await e.analyze(b.id,b.chapters[0].id);
  const role=b.characters.find(r=>r.name==='老妪');
  assert(role,'老妪 should be filed');
  assert.equal(b.chapters[0].segments[1].speaker,'老妪');
  assert(b.chapters[0].segments[1].confidence>0);
});

test('auto mode never blocks on uncertain attribution',async()=>{
  const e=new Engine(io()),b=await e.addBook('t','X');
  e.state.settings.mode='auto';
  const c=b.chapters[0];
  c.segments=[{id:0,text:'X',speaker:'未知角色',emotion:'平静',confidence:.2},{id:1,text:'Y',speaker:'旁白',emotion:'平静',confidence:1}];
  e.synthesize=async()=>({id:'o.wav',duration:1});
  await e.enqueue(b.id,[c.id]);
  assert.equal(e.state.tasks[0].status,'done');
  assert.equal(c.segments[0].speaker,'旁白');
  assert(c.segments[0].audio);
});
test('punct-only line skips TTS and silence generation',async()=>{
  assert.equal(isPunctOnly('……'),true);
  assert.equal(isPunctOnly('。。。'),true);
  assert.equal(isPunctOnly('？'),true);
  assert.equal(isPunctOnly('，，'),true);
  assert.equal(isPunctOnly('你好。'),false);
  assert.equal(isPunctOnly(''),false);
  assert.equal(punctSilenceMs('……'),800);
  assert.equal(punctSilenceMs('。。。'),800);
  assert.equal(punctSilenceMs('？'),500);
  assert.equal(punctSilenceMs('！！'),500);
  assert.equal(punctSilenceMs('，'),300);
  let ttsCalls=0;const silenceCalls=[];
  const e=new Engine({...io(),request:async()=>{ttsCalls++;throw Error('must not call TTS');},silence:async(ms,ref)=>{silenceCalls.push({ms,ref});return {id:'silence.wav',duration:ms/1000,silence:true};}});
  const b=await e.addBook('t','甲。'),c=b.chapters[0];
  c.segments=[{id:0,text:'……',speaker:'旁白',emotion:'平静',confidence:1,audio:null}];
  await e.enqueue(b.id,[c.id]);
  assert.equal(ttsCalls,0);
  assert.deepEqual(silenceCalls,[]);
  assert.equal(c.segments[0].audio,'skip');
  assert.equal(e.state.tasks[0].status,'done');
});

test('legacy long audio is preserved when resuming a partially completed chapter',async()=>{
 const e=new Engine(io()),b=await e.addBook('t','甲。乙。'),c=b.chapters[0];
 c.segments=[{id:0,text:'甲。',speaker:'旁白',confidence:1,audio:'legacy.wav',durMs:60000},{id:1,text:'乙。',speaker:'旁白',confidence:1}];
 const calls=[];e.synthesize=async text=>{calls.push(text);return {id:'new.wav',duration:1};};
 await e.enqueue(b.id,[c.id]);assert.deepEqual(calls,['乙。']);assert.equal(c.segments[0].audio,'legacy.wav');assert.equal(c.segments[0].durMs,60000);assert.equal(e.state.tasks[0].status,'done');
});

test('rejected sentence remains pending while other sentences are produced',async()=>{
  const {Engine, ApiError} = require('../app/src/main/assets/core.js');
  const adapter = {saveState:async()=>{},request:async()=>{throw Error('Unexpected request')},mergeAudio:async ids=>({id:'merged.wav',duration:ids.length}),saveAudio:async()=>({id:'sample.wav'}),readAudio:async()=>({base64:'AA=='})};
  const e = new Engine(adapter);
  const b = await e.addBook('t','甲。乙。丙。'), c = b.chapters[0];
  c.segments = [{id:0,text:'甲。',speaker:'旁白',emotion:'平静',confidence:1,audio:null},{id:1,text:'乙。',speaker:'旁白',emotion:'平静',confidence:1,audio:null},{id:2,text:'丙。',speaker:'旁白',emotion:'平静',confidence:1,audio:null}];
  e.synthesize = async text => {
    if (text === '乙。') throw new ApiError('合成参数被拒绝（Param Incorrect）：该句文本含特殊符号或过长，已跳过，其余句子继续制作', 400, false);
    return {id:'ok-'+text, duration:1};
  };
  await e.enqueue(b.id,[c.id]);
  const t = e.state.tasks[0];
  assert.equal(t.status, 'waiting', '缺句不能标记完成');
  assert.equal(c.segments[1].audio, null);assert.equal(c.segments[1].qualityStatus,'pending');
  assert.ok(c.segments[0].audio && c.segments[2].audio, '好句应正常合成');
  assert.match(t.message || '', /待处理/);
  assert(!c.audio,'缺句不能合并');
});

test('llm-tts-pipeline-split: next task annotates while previous synthesizes', async () => {
  const {Engine} = require('../app/src/main/assets/core.js');
  const adapter = {saveState: async () => {}, request: async () => { throw Error('Unexpected request'); }, mergeAudio: async ids => ({id: 'merged.wav', duration: ids.length}), saveAudio: async () => ({id: 'sample.wav'}), readAudio: async () => ({base64: 'AA=='})};
  const e = new Engine(adapter);
  e.state.settings.taskParallel = 2;
  e.state.settings.ttsParallel = 2;
  const b = await e.addBook('t', '第一章\n甲。\n第二章\n乙。');
  const events = [];
  const llmGate = {};
  for (const c of b.chapters) {
    c.segments = [{id: 0, text: '甲。', speaker: '旁白', emotion: '平静', confidence: 1, audio: null}];
    llmGate[c.id] = null;
  }
  const origAnalyze = e.analyze.bind(e);
  e.analyze = async (bid, cid, sp) => { events.push('annotate:' + cid); return origAnalyze(bid, cid, sp); };
  let synthStarted = false, secondAnnotated = false;
  e.synthesize = async text => {
    if (!synthStarted) {
      synthStarted = true;
      events.push('synth-start');
      // 合成中时第二个任务应已开始标注（LLM 不等 TTS）
      await new Promise(r => setTimeout(r, 100));
      secondAnnotated = events.filter(x => x.startsWith('annotate:')).length >= 2;
      events.push('synth-end');
    }
    return {id: 'ok-' + text, duration: 1};
  };
  await e.enqueue(b.id, b.chapters.map(c => c.id));
  assert.ok(secondAnnotated, 'A 合成时 B 应已开始标注, events=' + JSON.stringify(events));
  assert(e.state.tasks.every(t => t.status === 'done'), '两章都应完成: ' + JSON.stringify(e.state.tasks.map(t => t.status)));
});

test('pause-during-synth-resumable: pause in synthesis lands paused and resumes to done', async () => {
  const {Engine} = require('../app/src/main/assets/core.js');
  const adapter = {saveState: async () => {}, request: async () => { throw Error('Unexpected request'); }, mergeAudio: async ids => ({id: 'merged.wav', duration: ids.length}), saveAudio: async () => ({id: 'sample.wav'}), readAudio: async () => ({base64: 'AA=='})};
  const e = new Engine(adapter);
  const b = await e.addBook('t', '甲。乙。');
  const c = b.chapters[0];
  c.segments = [{id: 0, text: '甲。', speaker: '旁白', emotion: '平静', confidence: 1, audio: null}, {id: 1, text: '乙。', speaker: '旁白', emotion: '平静', confidence: 1, audio: null}];
  let first = true;
  e.synthesize = async text => {
    if (first) { first = false; const t = e.state.tasks[0]; await e.pause(t.id); throw Error('任务已暂停'); }
    return {id: 'ok-' + text, duration: 1};
  };
  await e.enqueue(b.id, [c.id]);
  const t = e.state.tasks[0];
  assert.equal(t.status, 'paused', '合成中暂停应落已暂停而非卡死, got=' + t.status);
  await e.resume(t.id);
  assert.equal(e.state.tasks[0].status, 'done', '继续后应完成');
  assert.ok(c.segments.every(x => x.audio), '每句都应有音频');
});

test('last-playback-pointer: progress writes global pointer past completion', async () => {
  const {Engine} = require('../app/src/main/assets/core.js');
  const adapter = {saveState: async () => {}, request: async () => { throw Error('Unexpected request'); }, mergeAudio: async ids => ({id: 'merged.wav', duration: ids.length}), saveAudio: async () => ({id: 'sample.wav'}), readAudio: async () => ({base64: 'AA=='})};
  const e = new Engine(adapter);
  const b = await e.addBook('t', '第一章\n甲。\n第二章\n乙。\n第三章\n丙。');
  for (const c of b.chapters) { c.audio = 'a-' + c.id + '.wav'; c.duration = 60; }
  await e.updatePlaybackProgress(b.id, b.chapters[0].id, 60000, 60000, true);
  await e.updatePlaybackProgress(b.id, b.chapters[1].id, 60000, 60000, true);
  await e.updatePlaybackProgress(b.id, b.chapters[2].id, 10000, 60000, false);
  assert.equal(e.state.lastPlayback.chapterId, b.chapters[2].id, '上次指针应跟到最后播放章');
  assert.equal(b.lastPlayedChapterId, b.chapters[2].id, '书级指针应一致');
  assert.ok(b.chapters[0].listened && b.chapters[1].listened, '前两章应已完播');
  assert.equal(b.chapters.filter(c => c.listened).length, 2, '完播数2');
});

test('paused-task-policy: paused in active tab, crash-running recovers', async () => {
  const {Engine} = require('../app/src/main/assets/core.js');
  const io = {saveState: async () => {}};
  // 模拟"关软件时留下 running + 用户暂停的 paused"
  const e = new Engine(io, {books: [], voices: [], tasks: [
    {id: 't1', bookId: 'b', chapterId: 'c1', status: 'running', prio: 0, created: 1},
    {id: 't2', bookId: 'b', chapterId: 'c2', status: 'paused', pauseRequested: true, prio: 0, created: 2},
    {id: 't3', bookId: 'b', chapterId: 'c3', status: 'waiting', prio: 0, created: 3},
    {id: 't4', bookId: 'b', chapterId: 'c4', status: 'failed', prio: 0, created: 4},
  ], settings: {}});
  // 1. 崩溃残留的 running 被收成 paused（可续，不丢）
  const t1 = e.state.tasks.find(t => t.id === 't1');
  assert.equal(t1.status, 'queued', 'interrupted running task automatically queues');
  // 2. paused 归执行中、待确认只剩 waiting+failed
  const isActive = t => ['running','queued','paused'].includes(t.status);
  const isAttention = t => ['waiting','failed'].includes(t.status);
  assert.ok(isActive(e.state.tasks.find(t => t.id === 't2')), 'paused 应在执行中');
  assert.equal(e.state.tasks.filter(isAttention).length, 2, '待确认只剩 waiting+failed');
  // 3. resume 不需要确认直接回队列
  e.chapter = () => { throw Error('no chapter'); };
  e.book = () => { throw Error('no book'); };
  e.kick = async () => {};
  await e.resume('t2');
  assert.equal(e.state.tasks.find(t => t.id === 't2').status, 'queued', 'paused 可直接续');
});

test('llm-marks-ad: 模型判广告则跳过、不标角色情感', async () => {
  const {Engine} = require('../app/src/main/assets/core.js');
  const io = {saveState: async () => {}, request: async () => ({
    choices: [{message: {content: JSON.stringify({
      characters: [],
      lines: [
        {id: 0, speaker: '旁白', emotion: '自然叙述', confidence: 1},
        {id: 1, speaker: '广告', emotion: '', confidence: 1},
        {id: 2, speaker: '广告', emotion: '', confidence: 1},
      ],
      summary: '广告测试',
    })}}],
  })};
  const e = new Engine(io);
  const b = await e.addBook('t', '正文第一句。\n另外\n诡天行-（舵主）');
  const c = await e.analyze(b.id, b.chapters[0].id);
  assert.equal(c.segments.length, 3);
  assert.equal(c.segments[0].speaker, '旁白');
  for (const s of c.segments.slice(1)) {
    assert.equal(s.speaker, '广告', '模型判广告应落定');
    assert.equal(s.emotion, '', '广告不标情感');
    assert.equal(s.audio, 'skip', '广告直接skip');
    assert.ok(s.isAd && s.skip, '广告标记');
  }
  assert.ok(!b.characters.some(r => r.name === '广告'), '广告不建档');
});

test('clearExpiredAudio uses chapter producedAt instead of book created time', async () => {
  let clock = 1_700_000_000_000;
  const deleted = [];
  let lastHeader = null;
  const adapter = {
    ...io(),
    now: () => clock,
    deleteAudio: async ids => { deleted.push(...ids); return { count: ids.length, freedBytes: 1024 }; },
    saveSnapshot: async header => { lastHeader = JSON.parse(header); }
  };
  const e = new Engine(adapter);
  const b = await e.addBook('老书', '第1章 新做\n甲。\n第2章 过期\n乙。\n第3章 历史无时间戳\n丙。\n第4章 已听过期\n丁。');
  b.created = clock - 30 * 86400000;
  const [fresh, expired, legacy, listenedOld] = b.chapters;
  fresh.segments = [{ id: 0, text: '甲。', speaker: '旁白', emotion: '平静', confidence: 1, audio: null }];
  e.synthesize = async () => ({ id: 'fresh-seg.wav', duration: 1 });
  await e.enqueue(b.id, [fresh.id]);
  assert.equal(fresh.producedAt, clock, '合成完成时记录 producedAt');
  assert.equal(lastHeader.books[0].chapters[0].producedAt, clock, '章节头快照保留 producedAt');

  expired.audio = 'expired.wav';
  expired.producedAt = clock - 8 * 86400000;
  legacy.audio = 'legacy.wav';
  listenedOld.audio = 'listened.wav';
  listenedOld.listened = true;
  listenedOld.producedAt = clock - 10 * 86400000;

  assert.equal(e.isExpiredUnlistened(fresh, 7), false);
  assert.equal(e.isExpiredUnlistened(expired, 7), true);
  assert.equal(e.isExpiredUnlistened(legacy, 7), false, '缺少时间戳的历史章节不误回退到导书时间');
  assert.equal(e.isExpiredUnlistened(listenedOld, 7), false);

  const res = await e.clearExpiredAudio(7);
  assert.equal(res.clearedCount, 1);
  assert.equal(fresh.audio, 'merged.wav', '刚制作的章节不被误删');
  assert.equal(expired.audio, null, '超过 7 天的未听章节被清理');
  assert.equal(expired.producedAt, undefined);
  assert.equal(legacy.audio, 'legacy.wav', '未知制作时间的历史章节不误删');
  assert.equal(listenedOld.audio, 'listened.wav', '已听章节不在清理范围');
  assert.deepEqual(deleted, ['expired.wav']);
});

test('batchEnqueue delegates to enqueue with full task metadata and skips ready chapters', async () => {
  const e = new Engine(io());
  e.kick = async () => {};
  const b = await e.addBook('区间测试', '第1章 一\n甲。\n第2章 二\n乙。\n第3章 三\n丙。');
  b.chapters[0].audio = 'ready.wav';
  const added = await e.batchEnqueue(b.id, 0, 2);
  assert.equal(added.length, 2);
  assert.deepEqual(added.map(c => c.id), [b.chapters[1].id, b.chapters[2].id]);
  assert.equal(e.state.tasks.length, 2);
  for (const t of e.state.tasks) {
    assert.ok(typeof t.id === 'string' && t.id.length > 0, 'task must have id');
    assert.equal(t.status, 'queued');
    assert.equal(t.phase, '等待开始');
    assert.equal(t.done, 0);
    assert.equal(t.total, 0);
    assert.equal(t.pauseRequested, false);
  }
});

test('compactAudioArtifacts removes raw retry leftovers and superseded chapter audio while preserving ready playback', async () => {
  const deleted = [];
  const adapter = {
    ...io(),
    deleteAudio: async ids => { deleted.push(...ids); return { count: ids.length, freedBytes: ids.length * 1024 * 1024, freedMb: ids.length }; }
  };
  const e = new Engine(adapter);
  const b = await e.addBook('瘦身测试', '第1章 完成\n甲。\n第2章 制作中\n乙。');
  const [readyCh, activeCh] = b.chapters;
  readyCh.status = 'ready';
  readyCh.audio = 'ch1-final.wav';
  readyCh.originalAudio = 'ch1-old.wav';
  readyCh.segments = [{ id: 0, text: '甲。', speaker: '旁白', audio: 'seg1-final.wav', originalAudio: 'seg1-old.wav', rawAudioIds: ['seg1-raw1.wav', 'seg1-raw2.wav', 'seg1-final.wav'] }];
  activeCh.status = 'ready';
  activeCh.audio = 'ch2-final.wav';
  activeCh.originalAudio = 'ch2-old.wav';
  activeCh.segments = [{ id: 0, text: '乙。', speaker: '旁白', audio: 'seg2-final.wav', rawAudioIds: ['seg2-raw.wav'] }];
  e.state.tasks.push({ id: 't-active', bookId: b.id, chapterId: activeCh.id, status: 'running' });

  const ids = e.collectCompactableAudioIds();
  assert.deepEqual(ids.sort(), ['ch1-old.wav', 'seg1-old.wav', 'seg1-raw1.wav', 'seg1-raw2.wav']);
  const res = await e.compactAudioArtifacts();
  assert.equal(res.deletedCount, 4);
  assert.equal(readyCh.audio, 'ch1-final.wav', '整章成品保留');
  assert.equal(readyCh.originalAudio, undefined, '旧版整章音频已清理');
  assert.equal(readyCh.segments[0].audio, 'seg1-final.wav', '当前单句音频保留');
  assert.deepEqual(readyCh.segments[0].rawAudioIds, [], '已完成章节的原始/重试残留已清理');
  assert.equal(activeCh.originalAudio, 'ch2-old.wav', '运行中任务所在章节不被改动');
  assert.deepEqual(activeCh.segments[0].rawAudioIds, ['seg2-raw.wav']);
});
