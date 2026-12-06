// Voice demographics, acoustic trait normalization, role/ensemble classification and similarity matching.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.BajiaoVoiceMatching=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';

const CN_DIGIT={'零':0,'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};

// Acoustic vocabulary is used only to derive a short display name and check polarity conflicts.
const VOICE_WORDS=/奶声奶气|中气十足|颗粒感|气泡音|气声|鼻音|胸腔共鸣|磁性|开朗|清朗|清亮|清脆|清晰|低沉|温润|温柔|温和|亲切|自然|沉稳|稳重|沙哑|嘶哑|粗粝|粗犷|苍老|稚嫩|甜美|甜软|柔软|柔和|柔媚|娇柔|浑厚|醇厚|洪亮|有力|细腻|明亮|尖细|尖锐|轻柔|轻盈|轻细|干净|清冷|冷淡|冷峻|平静|活泼|俏皮|爽朗|慵懒|干练|利落|严肃|慈祥|随性|热情|清越|空灵|通透|圆润|饱满|清澈|轻快|舒缓|缓慢|急促|紧凑|流畅|连贯|铿锵|低哑|中低音|中高音|低音|中音|高音|轻声|重音|气息感|气息充足|咬字清楚|吐字清晰|尾音上扬|尾音下沉|语速适中|语速较快|语速较慢|普通话|粤语|四川话|东北话|上海话|台湾腔|北京口音|英语|英文|中文|美式口音|英式口音/;
const VOICE_TRAITS=new RegExp('(?:(?:略带|略显|稍带|稍显|有些|有点|轻微|明显|较为|略|稍|偏|微|很|少量|不太|不够|没有|不|无))?(?:'+VOICE_WORDS.source+')','g');

function cnAgeNum(desc){
 const s=String(desc||'');
 const m=s.match(/[零一二两三四五六七八九十百\d]+(?=(?:多|余|几)?\s*岁)/);
 if(!m)return null;
 const t=m[0];
 if(/^\d+$/.test(t))return parseInt(t,10);
 if(t.includes('百'))return null;
 if(t.includes('十')){
  const parts=t.split('十');
  const tens=parts[0]===''||parts[0]==='一'?1:CN_DIGIT[parts[0]];
  const ones=parts[1]?CN_DIGIT[parts[1]]:0;
  if(tens==null||ones==null)return null;
  return tens*10+ones;
 }
 if(t.length>2)return null;
 if(t.length===2)return CN_DIGIT[t[0]]??null;
 return CN_DIGIT[t]??null;
}

function genderOf(desc){
 const s=String(desc||'');
 if(/女|姑娘|女孩|小姐|夫人|妻子|母亲|娘|姐|妹|公主|女王|婆|奶奶|师太|姑姑|嫂|\b(?:female|woman|girl)\b/i.test(s))return 'f';
 if(/男|汉|小伙|父亲|丈夫|兄弟|哥哥|弟弟|王子|国王|爷爷|大爷|老爷|公子|少爷|和尚|道士|\b(?:male|man|boy)\b/i.test(s))return 'm';
 return null;
}

function voiceAgeOf(description){
 const s=String(description||''),n=cnAgeNum(s)??Number(s.match(/\b(\d{1,3})\s*(?:[- ]year[- ]old|years?\s+old|yo\b)/i)?.[1]||NaN);
 if(Number.isFinite(n))return n<13?'child':n<40?'young':n<60?'middle':'old';
 if(/儿童|孩童|幼童|幼儿|小孩|孩子|小女孩|小男孩|童声|女童|男童|奶声奶气|\b(?:child|children|kid|infant|toddler)\b/i.test(s))return 'child';
 if(/老年|老人|老者|年迈|苍老|爷爷|奶奶|\b(?:old|elderly|senior)\b/i.test(s))return 'old';
 if(/中年|\bmiddle[- ]aged?\b/i.test(s))return 'middle';
 if(/少年|少女|青年|年轻|\b(?:young|youthful|teen|teenager|adolescent)\b/i.test(s))return 'young';
 return null;
}

// Descriptions are authoritative; older libraries can fall back to acoustic names.
function voiceDemographics(voice){
 const description=typeof voice==='string'?voice:voice?.description;
 const name=typeof voice==='object'?voice?.name:'';
 return {gender:genderOf(description)||genderOf(name)||'unknown',age:voiceAgeOf(description)||voiceAgeOf(name)||'unknown'};
}

function voiceMatchesTarget(voice,target){
 const attrs=voiceDemographics(voice);
 return (target.gender==='unknown'||attrs.gender===target.gender)&&(target.age==='unknown'||attrs.age===target.age);
}

function voiceConflict(a,b){
 const ga=genderOf(a),gb=genderOf(b);if(ga&&gb&&ga!==gb)return true;
 const englishTraits={hoarse:'沙哑',raspy:'沙哑',breathy:'气声',nasal:'鼻音',clear:'清晰',bright:'清亮',warm:'温暖',rough:'粗粝'};
 const polarity=s=>{
  const traits=new Map();
  for(const clause of String(s||'').split(/[，,。；;、]|\bbut\b|但是|而是|但/i)){
   for(const match of clause.matchAll(new RegExp(VOICE_WORDS.source+'|\\b(?:'+Object.keys(englishTraits).join('|')+')\\b','gi'))){
    const prefix=clause.slice(0,match.index),trait=englishTraits[match[0].toLowerCase()]||match[0];
    traits.set(trait,/(?:不|没有|无)\s*[^，,。；;、]{0,5}$|\b(?:not(?:\s+at\s+all)?|without|no)\s*$/i.test(prefix)?-1:1);
   }
  }
  return traits;
 };
 const A=polarity(a),B=polarity(b);
 for(const [trait,value] of A)if(B.has(trait)&&B.get(trait)!==value)return true;
 const accents=s=>[...new Set(String(s||'').match(/粤语|四川话|东北话|上海话|台湾腔|北京口音|湖南口音|河南口音|美式口音|英式口音|Cantonese|American accent|British accent/gi)||[])].map(x=>x.toLowerCase());
 const aa=accents(a),ab=accents(b);
 return aa.length>0&&ab.length>0&&!aa.some(x=>ab.includes(x));
}

function featSim(a,b){
 const clean=s=>String(s||'').replace(/[的了着呢吗是候很非常十分比较有点儿之与和及或、，。；：,.!？?「」『』“”''""（）()…—·\s]/g,'');
 const grams=s=>{const set=new Set();const t=clean(s);for(let i=0;i+1<t.length;i++)set.add(t.slice(i,i+2));return set;};
 const A=grams(a),Bs=grams(b);
 if(!A.size||!Bs.size)return 0;
 let inter=0;for(const g of A)if(Bs.has(g))inter++;
 return inter/Math.min(A.size,Bs.size);
}

function presetDesc(id,settings){
 const Tts=typeof module==='object'&&module.exports?require('./tts-adapters.js'):globalThis.BajiaoTtsAdapters;
 if(Tts){const desc=Tts.presetDescription(id,settings);if(desc)return desc;}
 if(id==='默认嗓音')return '随服务集群选择默认嗓音';
 const chinese={'冰糖':'中文青年女性','茉莉':'中文中年女性','苏打':'中文青年男性','白桦':'中文中年男性'};
 return chinese[id]||(['Mia','Chloe'].includes(id)?'英文女声':'英文男声');
}

function cleanVoiceDescription(description){
 return String(description||'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim();
}

function missingVoiceDescription(value){
 return !value||/^(?:自然(?:清晰)?(?:的)?声(?:音|线)|自然朗读|男声|女声|声音自然)[。！!\s]*$/.test(String(value).trim());
}

function shortVoiceName(description){
 const s=cleanVoiceDescription(description),age=cnAgeNum(s);
 const stage=age!=null?(age<13?'儿童':age<18?'少年':age<40?'青年':age<60?'中年':'老年'):(s.match(/儿童|少年|青年|中年|老年/)?.[0]||'');
 const gender=genderOf(s);
 const trait=((s.match(VOICE_TRAITS)||[]).find(x=>!['中文','英文','英语','普通话'].includes(x)&&!/^(不|无|没有)/.test(x))||'自然').match(VOICE_WORDS)?.[0]||'自然';
 return trait+stage+(gender==='f'?'女性':gender==='m'?'男性':'声音');
}

function normalizeVoice(v){
 v.description=cleanVoiceDescription(v.description);
 if(!v.name)v.name=shortVoiceName(v.description);
 return v;
}

const safeAliases=aliases=>(Array.isArray(aliases)?aliases:[]).filter(x=>typeof x==='string'&&x.length>=2&&x.length<=20&&!/^(青年|少年|少女|男子|女子|男人|女人|男孩|女孩|老人|孩子|女娃|两女娃)$/.test(x)).slice(0,12);

function isBitPart(name,bookChars){
 const s=String(name||'').trim();
 if(!s||s==='旁白'||s==='广告'||s==='未知角色'||s==='未识别角色')return false;
 if(bookChars&&bookChars.some(r=>r.name===s&&!r.bitPart))return false;
 if(/^某[\u4e00-\u9fa5a-zA-Z]$/.test(s))return true;
 if(/^(路人|群众|群演|龙套|围观|看客|人群|众人|大家|百姓|村民|士兵|侍卫|家丁|丫鬟|宫女|太监|喽啰|店小二|伙计|小厮|船夫|车夫|无名|佚名)([甲乙丙丁一二三四五六七八九十\dABab]*号?)?$/.test(s))return true;
 // 组织/帮派类集体名：黑莲十一人、青城七子、丐帮众人等，按集体建档
 if(/^[\u4e00-\u9fa5]{2,}(十一人|七子|八仙|十八罗汉|众人|诸人|等人|一行人|一伙人)$/.test(s))return true;
 if(/^(路人|群众|群演|龙套)[\u4e00-\u9fa5]{1,3}$/.test(s))return true;
 if(/^(路人|群众|群演|龙套)[甲乙丙丁ABab\d号]+$/.test(s))return true;
 return false;
}

function bitPartVoiceDesc(name){
 const s=String(name||'');
 const old=/老|爷爷|奶奶|婆婆|大爷|大妈|伯/.test(s);
 const female=/婶|妈|婆|奶奶|妪|姑|嫂|姐|妹|姑娘|小姐|女孩|女生|夫人|公主|宫女|丫鬟/.test(s);
 const male=/叔|爷|伯|公子|少爷|兄弟|哥哥|弟弟|先生|大哥|小哥|小伙|汉|和尚|道士|店小二|伙计|小厮|船夫|车夫|士兵|侍卫|家丁/.test(s);
 const child=/小孩|孩子|小娃|童|少年宫|小女孩|小男孩/.test(s);
 if(child)return female||/女孩/.test(s)?'六七岁的小女孩，说话奶声奶气':'七八岁的小男孩，说话清脆稚嫩';
 if(female)return old?'五十多岁的妇人，嗓音温和略带沙哑':'三十多岁的女子，声音亲切自然';
 if(male)return old?'六十多岁的老汉，嗓音苍老粗粝，中气十足':'三十多岁的男子，声音沉稳自然';
 return '声音自然清晰';
}

function splitEnsemble(name){
 const s=String(name||'').trim();
 if(!s||s==='旁白'||s==='广告'||s==='未知角色'||s==='未识别角色')return null;
 const t=s.replace(/(齐声(说道|说|道)?|异口同声(地)?(说|道)?|一起(说|道|说道|喊道)?|同时(说|道)?|[两二]人)$/,'').trim();
 if(!t||isBitPart(t))return null;
 let parts=t.split(/[、，,/\s+＋&×＼|｜]/).map(x=>x.trim()).filter(x=>x&&x!=='旁白'&&x!=='广告'&&x!=='未知角色'&&x!=='未识别角色');
 if(parts.length<2)parts=t.split(/(?:和|与|跟|同|及|以及|\+)/).map(x=>x.trim()).filter(x=>x&&x!=='旁白'&&x!=='广告'&&x!=='未知角色'&&x!=='未识别角色');
 if(parts.length<2||parts.some(p=>isBitPart(p)))return null;
 return parts;
}

return {CN_DIGIT,VOICE_WORDS,VOICE_TRAITS,cnAgeNum,genderOf,voiceAgeOf,voiceDemographics,voiceMatchesTarget,voiceConflict,featSim,presetDesc,cleanVoiceDescription,missingVoiceDescription,shortVoiceName,normalizeVoice,safeAliases,isBitPart,bitPartVoiceDesc,splitEnsemble};
});
