// Pure text segmentation, chapter splitting, speech pacing and subtitle timeline helpers.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.BajiaoTextUtils=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';

const SEGMENT_PACING_VERSION=2;
const SEGMENT_BREATH_MS=300;
const PAUSE_POLICY={sentence:350,ellipsis:450,semicolon:220,colon:180,comma:120};

const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const normalize=s=>String(s).replace(/\s/g,'');

function units(text){
 if(typeof text!=='string')throw Error('章节文本缺失，请重新导入书籍');
 const out=[];let buf='',quote='';
 const close={'“':'”','「':'」','『':'』','"':'"'};
 const flush=()=>{if(buf.trim())out.push(buf.trim());buf='';};
 for(const c of text){
  if(!quote&&close[c]){flush();quote=close[c];buf=c;continue;}
  buf+=c;
  if(quote&&c===quote){quote='';flush();}
  else if(!quote&&(/[。！？!?\n；;]/.test(c)||buf.length>=240))flush();
 }
 flush();
 if(normalize(out.join(''))!==normalize(text))throw Error('文本分句校验失败');
 return out.map((text,id)=>({id,text}));
}

// Split speech within a labelled dialogue without changing its speaker or source text.
function speechParts(text){
 const parts=[];let start=0;
 for(let i=0;i<text.length;i++){
  if(!/[。！？!?]/.test(text[i]))continue;
  while(i+1<text.length&&/[。！？!?”」』"\s]/.test(text[i+1]))i++;
  if(text.slice(i+1).replace(/[”」』"\s]/g,'')){parts.push(text.slice(start,i+1));start=i+1;}
 }
 if(start<text.length)parts.push(text.slice(start));
 return parts;
}

function boundedSpeechParts(text,limit=600){
 const out=[];
 for(const sentence of speechParts(text)){
  let chars=Array.from(sentence);
  while(chars.length>limit){
   let at=limit;
   for(let i=limit-1;i>limit/2;i--)if(/[，,；;：:\s]/.test(chars[i])){at=i+1;break;}
   out.push(chars.slice(0,at).join(''));
   chars=chars.slice(at);
  }
  if(chars.length)out.push(chars.join(''));
 }
 return out;
}

function pauseAfter(text){
 const end=String(text).trim().replace(/[”」』"）)\]]+$/g,'');
 if(/[。！？!?]$/.test(end))return PAUSE_POLICY.sentence;
 if(/(?:……|\.\.\.)$/.test(end))return PAUSE_POLICY.ellipsis;
 if(/[；;]$/.test(end))return PAUSE_POLICY.semicolon;
 if(/[：:]$/.test(end))return PAUSE_POLICY.colon;
 if(/[，,]$/.test(end))return PAUSE_POLICY.comma;
 return 0;
}

// 整句只有标点没有正文（如"……"）：不走 TTS，直接静默合理时长
function isPunctOnly(text){const t=String(text||'').trim();return t.length>0&&/^[\p{P}\p{S}\p{Z}\p{M}\s\p{Cf}]+$/u.test(t);}
function skipSymbolSegment(s){if(!s.audio&&isPunctOnly(s.text)){Object.assign(s,{speaker:'旁白',emotion:'',confidence:1,isAd:false,skip:true,audio:'skip',annotationStatus:'complete',skipReason:'symbols'});delete s.annotationError;return true;}return false;}
function punctSilenceMs(text){const t=String(text||'').trim();if(/(?:…|\.\.\.|。{3,}|—{2,}|——)$/.test(t))return 800;if(/[？！?!]$/.test(t))return 500;return 300;}
function pausesFor(texts){return texts.map((text,i)=>i===texts.length-1?0:pauseAfter(text));}
function segmentPauseAfter(text){return Math.max(SEGMENT_BREATH_MS,pauseAfter(text));}
function segmentPausesFor(texts){return texts.map((text,i)=>i===texts.length-1?0:segmentPauseAfter(text));}

// Duration is a diagnostic estimate; anomalies require content verification.
function expectedSpeechSec(text){const n=String(text||'').replace(/\s/g,'').length;return Math.max(1,n/280*60);}
function isAudioTooLong(text,durationSec){if(!(durationSec>0))return false;const exp=expectedSpeechSec(text);return durationSec>Math.max(8,exp*3+5);}

// Keep free-form direction in the user message, never infer tags from substrings.
function styleTagOf(){return '';}
function tagTextOf(text){return text;}

const CHAPTER_RULES=[
 {id:'chapter_cn',re:/^\s*\u3000{0,2}(\u7b2c[\u96f6\u3007\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u767e\u5343\u4e07\u4ebf\d\uFF10-\uFF19\s\u00b7\uFF61\uFF0C,\u3001-]{1,12}[\u7ae0\u56de\u8282\u96c6\u5377\u90e8\u7bc7\u62db\u5e55\u6bb5])([ \t\u3000:\uFF1A\u2014\u2013\-\.\uFF61]{0,3}[^\n]{0,40})?$/},
 {id:'volume_cn',re:/^\s*(\u7b2c[\u96f6\u3007\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u767e\u5343\u4e07\u4ebf\d\uFF10-\uFF19]{1,8}[\u5377\u7bc7\u90e8])([ \t\u3000:\uFF1A\u2014\u2013\-\.\uFF61]{0,3}[^\n]{0,40})?$/},
 {id:'special_cn',re:/^\s*[#*\u3000 ]{0,3}(\u5e8f\u7ae0|\u5e8f\u8a00|\u5e8f\u5e55|\u6954\u5b50|\u5f15\u5b50|\u524d\u8a00|\u5f00\u7bc7|\u756a\u5916(?:\u7bc7)?|\u5916\u4f20|\u540e\u8bb0|\u9644\u5f55|\u7ec8\u7ae0|\u81f4\u8c22|\u7ed3\u8bed|\u81f4\u8bfb\u8005|\u4ee3\u5e8f|\u5377\u9996\u8bed|\u5185\u5bb9\u7b80\u4ecb)([ \t\u3000:\uFF1A\u2014\u2013\-\.\uFF61]{0,3}[^\n]{0,40})?$/},
 {id:'chapter_en',re:/^\s*(chapter|section|part|prologue|epilogue|volume|book)\s+[ivxlcdm\d]+([:\-\.\s].{0,40})?$/i},
 {id:'number_dot',re:/^\s*\d{1,4}[\u3001.\uFF61:\uFF1A\s][^\n]{1,40}$/},
 {id:'num_chapter',re:/^\s*\u7b2c[\d\uFF10-\uFF19]{1,5}[ \t\u3000]+[^\n]{1,40}$/},
 {id:'paren_num',re:/^\s*[\(\[\{\uFF08\u3010]\s*\d{1,4}\s*[\)\]\}\uFF09\u3011][^\n]{0,40}$/},
 {id:'bare_num',re:/^[\s\u3000]*[\d\uFF10-\uFF19]{1,4}[\s\u3000]*$/},
 {id:'bare_cn_num',re:/^[\s\u3000]*[\u96f6\u3007\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u767e\u5343]{1,6}[\s\u3000]*$/}
];

// Each heading is keyed by its source line, never by its (possibly repeated) title.
function buildChapters(text,titles){
 const lines=text.split('\n'),byLine=new Map(titles.map(t=>[t.index,t])),chapters=[];
 let title='正文',sourceHeading=false,buf=[];
 const push=()=>{const body=buf.join('\n').trim();if(body||sourceHeading)chapters.push({id:uid(),title,text:body,sourceHeading,status:'raw',segments:[]});buf=[];};
 lines.forEach((line,index)=>{const hit=byLine.get(index);if(hit){push();title=hit.title;sourceHeading=true;}else buf.push(line);});
 push();
 return chapters;
}
function headingText(line){return line.trim().replace(/^(?:#{1,6}\s*|={2,}\s*|【\s*|\[\s*)/,'').replace(/(?:\s*={2,}|\s*】|\s*\])$/,'').trim();}
function titleCandidates(text,rule){
 return text.split('\n').flatMap((line,index)=>{
  const title=rule.id==='custom'?line.trim():headingText(line);rule.re.lastIndex=0;if(!rule.re.test(title)||title.length>60)return [];
  if(rule.id!=='custom'&&/[，。；;]$/.test(title))return [];
  if(['chapter_cn','volume_cn','special_cn'].includes(rule.id)){
   const boundary=rule.id==='special_cn'?/^(?:序章|序言|序幕|楔子|引子|前言|开篇|番外(?:篇)?|外传|后记|附录|终章|致谢|结语|致读者|代序|卷首语|内容简介)/:/^第[^章回节集卷部篇招幕段]{1,12}[章回节集卷部篇招幕段]/;
   const m=title.match(boundary);if(!m)return [];const tail=title.slice(m[0].length);
   // Padded Arabic chapter numbers also delimit titles without a separating space.
   const padded=/^第[0０][\d\uFF10-\uFF19]{2,}[章回节集卷部篇招幕段]/.test(m[0]);
   if(tail&&!/^[\s:：—–\-.｡]/.test(tail)&&!padded)return [];
  }
  return [{line,index,title:line.trim()}];
 });
}
function scoreSplit(titles,text){if(!titles.length)return -1e9;const lines=text.split('\n');const lengths=titles.map((t,i)=>(titles[i+1]?.index??lines.length)-t.index-1);return lengths.filter(n=>n>0).length/titles.length;}
function filterTitleLines(cands){return cands;}

function safeTitleRegex(src){
 let s=String(src||'').trim();
 if(!s)throw Error('自定义规则为空');
 if(s.indexOf('*')>=0){
  const parts=s.split('*').map(p=>p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const NUM='[\u96f6\u3007\u4e00\u4e8c\u4e24\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u767e\u5343\u4e07\\d\uFF10-\uFF19\\s\u00b7\uFF61\uFF0C,\u3001-]{1,12}';
  s=parts.join(NUM);
 }
 if(s.length>300)throw Error('自定义规则过长');
 try{return new RegExp('^\\s*'+s+'([^\\n]{0,40})?$');}
 catch(e){throw Error('标题规则无效，请检查括号或使用第*章这样的模板');}
}

function splitChapters(text,opts={}){
 text=String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 if(!text.trim())throw Error('书籍内容为空');
 let titles=[],ruleId='none',candidates=[];
 const forced=opts.ruleId&&opts.ruleId!=='auto';
 if(forced){
  const rule=opts.ruleId==='custom'&&opts.customPattern?{id:'custom',re:safeTitleRegex(opts.customPattern)}:CHAPTER_RULES.find(r=>r.id===opts.ruleId);
  if(!rule)throw Error('切章规则不存在');
  titles=titleCandidates(text,rule);ruleId=rule.id;
 }else{
  const strong=['wrapped','chapter_cn','volume_cn','special_cn','chapter_en','num_chapter'];
  candidates=CHAPTER_RULES.map(rule=>({ruleId:rule.id,titles:titleCandidates(text,rule)}));
  candidates.unshift({ruleId:'wrapped',titles:text.split('\n').flatMap((line,index)=>/^\s*={2,}\s*\S.{0,120}={2,}\s*$/.test(line)?[{line,index,title:line.trim()}]:[])});
  const wrapped=candidates.find(x=>x.ruleId==='wrapped');
  const primary=wrapped.titles.length>=2?[wrapped]:candidates.filter(x=>strong.includes(x.ruleId)&&x.titles.length);
  if(primary.length){
   const hits=new Map();for(const item of primary)for(const t of item.titles)hits.set(t.index,t);
   titles=[...hits.values()].sort((a,b)=>a.index-b.index);
   ruleId=primary[0].ruleId+(primary.length>1?'+mixed':'');
  }else{
   // Numbered lists cannot silently become chapters. Weak formats need substantial bodies
   // and a blank line boundary; explicitly selected numeric rules remain available.
   const lines=text.split('\n');
   const weak=candidates.filter(x=>x.titles.length>=2&&text.length/x.titles.length>=120&&x.titles.every(t=>t.index===0||!lines[t.index-1].trim())).sort((a,b)=>b.titles.length-a.titles.length);
   if(weak.length){titles=weak[0].titles;ruleId=weak[0].ruleId;}
  }
 }
 const chapters=buildChapters(text,titles),recovered=chapters.map(c=>(c.sourceHeading?c.title+'\n':'')+c.text).join('\n');
 const complete=normalize(recovered)===normalize(text);
 if(!complete)throw Error('切章校验失败：原文未完整保留，请更换规则');
 return {chapters,report:{ruleId,count:titles.length,auto:!forced,failed:!titles.length,singleChapter:!forced&&!titles.length,sourceCharacters:normalize(text).length,preservedCharacters:normalize(recovered).length,sourceCoverage:1,emptyChapters:chapters.filter(c=>!c.text.trim()).length,candidates:candidates.map(x=>({ruleId:x.ruleId,count:x.titles.length,score:scoreSplit(x.titles,text)}))}};
}
function splitBook(text,opts){return splitChapters(text,opts).chapters;}

function chapterWarnings(chapters){
 const seen=new Set(),duplicates=new Set();
 for(const c of chapters){
  const n=c.title.match(/^第(\d+)(?:章|[ \t])/);
  if(!n)continue;
  const key=Number(n[1]);
  if(seen.has(key))duplicates.add(key);
  seen.add(key);
 }
 const warnings=[];
 if(duplicates.size)warnings.push('原文含重复章节编号：'+[...duplicates].join('、')+'；已按文件顺序保留。');
 if(seen.size>1){
  const max=Math.max(...seen),min=Math.min(...seen),missing=[];
  if(max-min<10000)for(let i=min;i<=max;i++)if(!seen.has(i))missing.push(i);
  if(missing.length)warnings.push('原文章节编号不连续，缺少：'+missing.slice(0,20).join('、')+(missing.length>20?'等':'')+'；请核对来源文件。');
 }
 return warnings;
}

function timelineMatches(segments,timeline,audio){
 const audible=(segments||[]).filter(s=>!s.skip&&!s.isAd&&s.audio!=='skip');
 if(!timeline||timeline.version!==1||!timeline.audio||audio&&timeline.audio!==audio||!Array.isArray(timeline.parts)||timeline.parts.length!==audible.length||!audible.length)return false;
 let end=0;
 return timeline.parts.every((p,i)=>{
  const valid=p.id===audible[i].id&&p.audio===audible[i].audio&&Number.isFinite(p.startMs)&&Number.isFinite(p.endMs)&&p.startMs>=end&&p.endMs>p.startMs;
  end=p.endMs;
  return valid;
 });
}
function makeAudioTimeline(segments,result){
 if(!result?.id||!Array.isArray(result.parts)||!(result.duration>0))return null;
 const audible=(segments||[]).filter(s=>!s.skip&&!s.isAd&&s.audio!=='skip');
 const timeline={version:1,audio:result.id,parts:result.parts.map((p,i)=>({...p,id:audible[i]?.id}))};
 return timelineMatches(segments,timeline,result.id)&&Math.abs(timeline.parts.at(-1).endMs-result.duration*1000)<1?timeline:null;
}
function computeSegmentTimestamps(segments,totalDurationSec,timeline,audio){
 if(!segments||!segments.length)return [];
 if(timelineMatches(segments,timeline,audio)){
  let at=0,end=0;
  return segments.map(s=>{
   if(s.skip||s.isAd||s.audio==='skip')return {...s,startMs:end,endMs:end,isSkip:true};
   const p=timeline.parts[at++];end=p.endMs;
   return {...s,startMs:p.startMs,endMs:p.endMs,isSkip:false};
  });
 }
 const audible=segments.filter(s=>!s.skip&&!s.isAd&&s.audio!=='skip');
 const durSec=Number(totalDurationSec)||0;
 if(!audible.length||durSec<=0){
  return segments.map((s,i)=>({...s,startMs:i*2500,endMs:(i+1)*2500,isSkip:!!(s.skip||s.isAd||s.audio==='skip')}));
 }
 const totalMs=durSec*1000;
 let totalWeight=0;
 const weights=audible.map(s=>{
  const p=pauseAfter(s.text)||300;
  const w=s.durMs>0?s.durMs:Math.max(1,(s.text||'').length*220+p);
  totalWeight+=w;
  return w;
 });
 let curMs=0,aIdx=0;
 return segments.map(s=>{
  if(s.skip||s.isAd||s.audio==='skip')return {...s,startMs:Math.round(curMs),endMs:Math.round(curMs),isSkip:true};
  const w=weights[aIdx++];
  const segDur=(w/totalWeight)*totalMs;
  const startMs=Math.round(curMs);
  curMs+=segDur;
  const endMs=Math.round(curMs);
  return {...s,startMs,endMs,isSkip:false};
 });
}

return {uid,normalize,SEGMENT_PACING_VERSION,SEGMENT_BREATH_MS,PAUSE_POLICY,units,speechParts,boundedSpeechParts,pauseAfter,pausesFor,segmentPauseAfter,segmentPausesFor,isPunctOnly,skipSymbolSegment,punctSilenceMs,expectedSpeechSec,isAudioTooLong,styleTagOf,tagTextOf,CHAPTER_RULES,buildChapters,headingText,titleCandidates,scoreSplit,filterTitleLines,splitChapters,splitBook,safeTitleRegex,chapterWarnings,timelineMatches,makeAudioTimeline,computeSegmentTimestamps};
});
