/* Settings forms own drafts; none of their controls mutate the engine directly. */
(()=>{
'use strict';
const S=BajiaoSettings,Tts=globalThis.BajiaoTtsAdapters,E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TITLES={llm:'语言模型',mimo:'语音引擎',productionmode:'制作模式与识别',voicepolicy:'音色分配',productionpolicy:'网络与并发',quality:'失败与重试',playbackpolicy:'播放设置',readerpolicy:'阅读显示',importpolicy:'新书导入',storagepolicy:'音频存储'};
const SPLITS=[['auto','自动识别'],['chapter_cn','第 X 章／节／回'],['volume_cn','第 X 卷'],['special_cn','楔子／番外／序章'],['chapter_en','Chapter N'],['number_dot','数字点标题'],['paren_num','括号序号'],['bare_num','纯数字行'],['bare_cn_num','纯汉字数字'],['num_chapter','第 N＋空格＋标题'],['custom','自定义模板']];
const CHOICES={ttsContentRejectedMode:[['skip','直接跳过'],['review','用户确认']],promptMode:[['fast','快速模式'],['director','导演模式']],speakerUncertaintyMode:[['narrator','使用旁白继续'],['review','等待人工确认']],roleMergeMode:[['auto','自动合并'],['review','人工确认']],voiceAdoptionMode:[['auto','自动采用'],['review','先试听确认']],taskParallel:[1,2,3].map(n=>[n,n+' 章']),ttsParallel:[1,2,3,4].map(n=>[n,n+' 个请求']),autoProduceCount:[1,2,3].map(n=>[n,'提前 '+n+' 章']),keepRecentCount:[0,1,2,3].map(n=>[n,n?'保留 '+n+' 章':'不保留']),readerFontSize:[16,18,20,22,24].map(n=>[n,n+' px']),readerLineHeight:[[1.6,'紧凑'],[1.9,'适中'],[2.2,'宽松']],appTheme:[['system','跟随系统'],['light','浅色'],['dark','夜读']],llmProtocol:S.PROTOCOLS,ttsProtocol:S.TTS_PROTOCOLS,splitRule:SPLITS};
CHOICES.llmProvider=S.PROVIDERS.map(p=>[p.id,p.name]);
CHOICES.ttsProvider=S.TTS_PROVIDERS.map(p=>[p.id,p.name]);
const HELP=BajiaoSettingsHelp.TOPICS;
const PROJECT_URL='https://github.com/xiaguanxi/bajiao';
function create(ctx){
 let draft=null,overlay=null,overlayClose=null,showKey=false,helpTopic=null;const expanded=new Set(),expandedHelp=new Set();
 const engine=()=>ctx.engine(),isPage=p=>Object.hasOwn(TITLES,p);
 const ttsProviderState=id=>{
  const c=ctx.configured(),entry=c.ttsProviders?.[id];
  if(entry)return {configured:!!entry.configured,keyConfigured:!!entry.keyConfigured,headers:entry.headers||[],base:entry.base||''};
  if(id==='mimo')return {configured:!!c.ttsConfigured,keyConfigured:!!c.ttsConfigured,headers:[],base:S.ttsProviderMeta('mimo').base};
  return {configured:false,keyConfigured:false,headers:[],base:S.ttsProviderMeta(id).base};
 };
 const get=p=>{
  if(!draft||draft.page!==p){
   const s=engine().state.settings;
   const initHeaders=p==='llm'?(ctx.configured().llmHeaders||[]):p==='mimo'?ttsProviderState(s.ttsProvider||'mimo').headers:[];
   draft=new S.Draft(p,s,initHeaders);showKey=false;expanded.clear();
  }
  return draft;
 };
 const fieldId=key=>({llmRetries:'productionLlmRetries',ttsRetries:'productionTtsRetries',wifiOnlyProduction:'productionWifiOnly',usePresets:'productionPresets',splitCustom:'productionSplitCustom'}[key]||'setting-'+key.replace('.','-'));
 const read=key=>key.startsWith('defaultVoices.')?draft.value.defaultVoices[key.split('.')[1]]:draft.value[key];
 const voiceLabel=id=>id===null?'按通用规则匹配':id?.startsWith('preset:')?(Tts?Tts.presetDisplayName(id):id.slice(7)):engine().state.voices.find(v=>v.id===id)?.name||'音色已失效 · 请重新选择';
 const choiceLabel=key=>key.startsWith('defaultVoices.')?voiceLabel(read(key)):(CHOICES[key]||[]).find(([id])=>String(id)===String(read(key)))?.[1]??String(read(key));
 function error(key){return `<small class="settings-field-error" id="error-${E(fieldId(key))}" role="alert">${E(draft.errors[key]||'')}</small>`;}
 function pick(key,label,help='') {return `<div class="settings-field"><button type="button" class="settings-choice" id="${E(fieldId(key))}" data-act="settingspick:${E(key)}" aria-haspopup="dialog" aria-describedby="error-${E(fieldId(key))}"><span><strong>${E(label)}</strong>${help?`<small>${E(help)}</small>`:''}</span><span class="settings-current">${E(choiceLabel(key))}${ctx.icon('chevron-right')}</span></button>${error(key)}</div>`;}
 function toggle(key,label,help=''){return `<div class="settings-field"><label class="settings-choice" for="${fieldId(key)}"><span><strong>${E(label)}</strong>${help?`<small>${E(help)}</small>`:''}</span><input type="checkbox" class="production-switch settings-switch" id="${fieldId(key)}" data-setting="${key}" ${read(key)?'checked':''}></label></div>`;}
 function input(key,label,{numeric=false,help='',placeholder=''}={}){const id=['llmBase','llmModel','ttsBase','ttsModel'].includes(key)?key:fieldId(key);return `<div class="settings-field settings-input"><label for="${id}">${E(label)}</label><input id="${id}" data-setting="${key}" type="text" ${numeric?'inputmode="decimal"':''} value="${E(read(key))}" placeholder="${E(placeholder)}" autocomplete="off" aria-describedby="error-${fieldId(key)}" ${draft.errors[key]?'aria-invalid="true"':''}>${help?`<small>${E(help)}</small>`:''}${error(key)}</div>`;}
 function group(title,html){return `<section class="settings-section">${title?`<h3>${E(title)}</h3>`:''}<div class="settings-card">${html}</div></section>`;}
 function advanced(html){return `<details class="settings-advanced" data-settings-details="advanced" ${expanded.has('advanced')?'open':''}><summary>高级设置</summary>${html}</details>`;}
 function credentials(p){
  const isLlm=p==='llm',ttsId=draft.value.ttsProvider||'mimo',ttsInfo=ttsProviderState(ttsId);
  const configured=isLlm?(ctx.configured().llmKeyConfigured??ctx.configured().llmConfigured):ttsInfo.keyConfigured;
  const id=isLlm?'llmKey':'ttsKey',op=draft.credential.operation;
  const note=isLlm?'':`<small>按提供商独立加密保存，切换引擎不会丢失其他引擎的密钥。</small>`;
  return `<div class="settings-field settings-input"><label for="${id}">API Key <span class="settings-key-status">${op==='clear'?'保存后清除':configured?'已配置':'未配置'}</span></label><div class="settings-key-input"><input id="${id}" data-credential="true" type="${showKey?'text':'password'}" value="${E(draft.credential.key)}" placeholder="${configured?'留空保留已保存的密钥':'填写 API Key'}" autocomplete="off" spellcheck="false"><button type="button" class="vc-icon" data-act="settingskeyvisibility" aria-label="${showKey?'隐藏':'显示'}密钥">${ctx.icon(showKey?'eye-off':'eye')}</button></div>${note}${configured||op==='clear'?`<button type="button" class="settings-text-button" data-act="settingskeyclear">${op==='clear'?'撤销清除':'清除已保存的密钥'}</button>`:''}${error('credential')}</div>`;
 }
 function preview(){const s=draft.value;return `<div class="settings-reader-preview" style="font-size:${s.readerFontSize}px;line-height:${s.readerLineHeight}"><small>阅读预览</small><p>雨停了，山雾渐散。翻过一页，故事仍在继续。</p></div>`;}
 function headers(){const rows=draft.credential.headers||[];return group('自定义 Headers',`<div class="settings-model-block">${rows.map((row,i)=>`<div class="settings-header-row"><input id="settings-header-name-${i}" data-header="${i}" data-header-part="name" aria-label="Header 名称 ${i+1}" placeholder="Header 名称" value="${E(row.name)}" autocomplete="off" spellcheck="false"><input id="settings-header-value-${i}" data-header="${i}" data-header-part="value" aria-label="Header 值 ${i+1}" placeholder="Header 值" type="${showKey?'text':'password'}" value="${E(row.value)}" autocomplete="off" spellcheck="false"><button type="button" class="vc-icon" data-act="settingsheaderremove:${i}" aria-label="删除 Header ${i+1}">${ctx.icon('x')}</button></div>`).join('')}<button type="button" class="settings-text-button" data-act="settingsheaderadd" ${rows.length>=64?'disabled':''}>${ctx.icon('plus')} 添加</button>${error('headers')}<p class="settings-note">自定义值会覆盖同名默认 Header，可用于网关认证。与当前提供商 API Key 一起加密保存。</p></div>`);}
 function models(){const s=draft.value;return group('模型',input('llmModel','当前模型 ID',{placeholder:'填写模型 ID，或从下方选择'})+`<div class="settings-model-block">${s.llmModels.map((id,i)=>`<div class="settings-model-row"><button type="button" data-act="settingsmodelselect:${i}" aria-pressed="${s.llmModel===id}" class="settings-model-option"><span>${ctx.icon(s.llmModel===id?'circle-check':'circle')}${E(id)}</span>${s.llmModel===id?'<small>当前使用</small>':''}</button><button type="button" class="vc-icon" data-act="settingsmodelremove:${i}" aria-label="删除模型 ${E(id)}">${ctx.icon('x')}</button></div>`).join('')}${draft.addingModel?`<div class="settings-model-add"><label for="settings-new-model">模型 ID</label><input id="settings-new-model" placeholder="服务商提供的模型 ID" value="${E(draft.newModel||'')}" autocomplete="off" spellcheck="false"><button type="button" class="settings-text-button" data-act="settingsmodelconfirm">确认添加</button><button type="button" class="settings-text-button" data-act="settingsmodelcancel">取消</button></div>`:''}<div class="settings-model-actions"><button type="button" class="settings-text-button" data-act="settingsmodeladd">${ctx.icon('plus')} 添加</button><button type="button" class="settings-text-button" data-act="settingsmodelfetch" ${draft.fetching?'disabled':''}>${draft.fetching?'正在获取…':'自动获取'}</button></div>${draft.modelMessage?`<p class="settings-note" role="status">${E(draft.modelMessage)}</p>`:''}</div>`);}
 function ttsModels(){
  const s=draft.value,list=s.ttsModels||[];
  return group('语音模型',input('ttsModel','当前语音模型',{placeholder:'例如 speech-2.8-hd'})+`<div class="settings-model-block">${list.map((id,i)=>`<div class="settings-model-row"><button type="button" data-act="settingsttsmodelselect:${i}" aria-pressed="${s.ttsModel===id}" class="settings-model-option"><span>${ctx.icon(s.ttsModel===id?'circle-check':'circle')}${E(id)}</span>${s.ttsModel===id?'<small>当前使用</small>':''}</button><button type="button" class="vc-icon" data-act="settingsttsmodelremove:${i}" aria-label="删除模型 ${E(id)}">${ctx.icon('x')}</button></div>`).join('')}${draft.addingModel?`<div class="settings-model-add"><label for="settings-new-model">语音模型 ID</label><input id="settings-new-model" placeholder="服务商提供的语音模型 ID" value="${E(draft.newModel||'')}" autocomplete="off" spellcheck="false"><button type="button" class="settings-text-button" data-act="settingsttsmodelconfirm">确认添加</button><button type="button" class="settings-text-button" data-act="settingsmodelcancel">取消</button></div>`:''}<div class="settings-model-actions"><button type="button" class="settings-text-button" data-act="settingsmodeladd">${ctx.icon('plus')} 添加模型</button></div></div>`);
 }
 function render(p){
  get(p);let body='';
  if(p==='llm')body=group('',pick('llmProvider','提供商')+(draft.value.llmProvider==='other'?input('llmProviderName','提供商名称',{placeholder:'输入提供商名称'}):'')+pick('llmProtocol','API 格式')+input('llmBase','接口地址',{placeholder:'https://api.example.com/v1',help:'填写 API 基础地址，也可粘贴完整请求地址。'})+credentials(p))+headers()+models();
  if(p==='mimo'){
   const ttsAdapter=Tts?Tts.adapterFor(draft.value):null,caps=ttsAdapter?ttsAdapter.capabilities(draft.value):{supportsCustomBase:false,supportsModelSelect:false};
   const providerId=draft.value.ttsProvider||'mimo';
   const baseField=caps.supportsCustomBase?input('ttsBase','接口地址',{placeholder:S.ttsProviderMeta(providerId).base,help:providerId==='minimax'?'国内版默认 https://api.minimaxi.com/v1，海外版可填 https://api.minimax.io/v1。':'填写 HTTPS 服务基础地址。'}):'';
   const guideBtn=providerId==='mimo'
    ?'<button type="button" class="settings-text-button settings-key-guide" data-act="settingshelp:mimo">没有 MiMo API Key？免费获取 '+ctx.icon('arrow-up-right')+'</button>'
    :'<button type="button" class="settings-text-button settings-key-guide" data-act="settingshelp:mimo">如何获取 MiniMax API Key？查看指引 '+ctx.icon('arrow-up-right')+'</button>';
   body=group('',pick('ttsProvider','提供商')+baseField+credentials(p))+(caps.supportsModelSelect?ttsModels():'')+(caps.supportsCustomBase?advanced(headers()):'')+guideBtn;
  }
  if(p==='productionmode')body=group('',pick('promptMode','制作模式','新的章节标注使用此模式。')+pick('speakerUncertaintyMode','说话人不确定时'))+advanced(group('',input('speakerThreshold','说话人置信度阈值',{numeric:true,help:'0–1，越高越严格。'})+pick('roleMergeMode','角色别名合并')));
  if(p==='voicepolicy'){const ttsName=S.ttsProviderMeta(engine().state.settings.ttsProvider||'mimo').name;body=group('',pick('voiceAdoptionMode','匹配与设计音色确认')+toggle('usePresets','允许自动匹配 '+ttsName+' 预设'))+group('新书默认音色（'+ttsName+'）',pick('defaultVoices.narrator','旁白')+pick('defaultVoices.maleLead','男主')+pick('defaultVoices.femaleLead','女主'))+'<p class="settings-note">只影响之后导入的新书；切换语音引擎时会保留各引擎独立的默认方案。</p>';}
  if(p==='productionpolicy')body=group('',toggle('wifiOnlyProduction','仅 Wi-Fi 下制作')+pick('taskParallel','同时制作章节')+pick('ttsParallel','语音请求总并发'))+advanced(group('',input('connectTimeoutSeconds','连接超时（秒）',{numeric:true,help:'5–120 秒。'})+input('responseTimeoutSeconds','响应超时（秒）',{numeric:true,help:'30–600 秒。'})));
  if(p==='quality')body=group('',pick('ttsContentRejectedMode','TTS 句子审核不通过时','直接跳过：保留原文，不生成本句音频并继续制作。用户确认：转为待处理，可重新合成或手动跳过。')+input('llmRetries','语言模型（LLM）追加重试次数',{numeric:true})+input('ttsRetries','语音服务（TTS）追加重试次数',{numeric:true}))+'<p class="settings-note">仅在发生可重试的异常时自动重试；次数用尽或异常不可重试时，转人工处理；TTS 句子审核不通过时按上方选项处理。首次请求不计入次数，0 表示不自动重试。</p>';
  if(p==='playbackpolicy')body=group('',input('playbackSpeed','播放倍速',{numeric:true,help:'0.5–3 倍。'})+toggle('autoProduceUpcoming','听书时自动预制作')+pick('autoProduceCount','提前制作章数'));
  if(p==='readerpolicy')body=group('外观',pick('appTheme','主题','跟随系统时，随手机深色模式切换'))+group('阅读',pick('readerFontSize','字号')+pick('readerLineHeight','行距'))+preview();
  if(p==='importpolicy')body=group('',pick('splitRule','默认切章规则')+(draft.value.splitRule==='custom'?input('splitCustom','自定义模板',{help:'* 代表章号，例如：第*章。'}):''));
  if(p==='storagepolicy')body=group('',toggle('autoDeletePlayed','完播自动释放音频','释放后再次收听需要重新制作。')+pick('keepRecentCount','保留已完播章节'))+`<button class="settings-choice settings-management" data-act="go:storage"><strong>管理音频</strong>${ctx.icon('chevron-right')}</button>`;
  const result=draft.result&&draft.result.revision===draft.revision?`<div class="settings-test-result${draft.result.ok?'':' is-error'}" role="status"><strong>${draft.result.ok?'测试成功':'测试失败'}</strong>${draft.result.error?`<p>${E(draft.result.error)}</p>`:''}${draft.result.audioId?'<button type="button" class="settings-text-button" data-act="settingstestplay">试听测试音频</button>':''}</div>`:draft.result?'<p class="settings-note" role="status">配置已修改，请重新测试。</p>':'';
  const test=['llm','mimo'].includes(p)?`<div class="settings-test"><button type="button" class="vc-btn secondary" data-act="settingstest" ${draft.testing?'disabled':''}>${draft.testing?'正在测试…':p==='llm'?'测试连接':'测试合成'}</button><small>会调用服务并产生用量。</small></div>${result}`:'';
  return `<div class="settings-editor"><header class="settings-header"><button class="vc-icon" data-act="back" aria-label="返回">${ctx.icon('arrow-left')}</button><h2>${E(TITLES[p])}</h2><button class="vc-icon" data-act="settingshelp:${p}" aria-label="${E(TITLES[p])}帮助">${ctx.icon('circle-help')}</button></header><fieldset class="settings-fields" ${draft.saving?'disabled':''}>${body}${test}<p class="settings-page-error" id="production-setting-error" role="alert">${E(draft.error)}</p>${!['llm','mimo'].includes(p)?'<button type="button" class="settings-reset settings-text-button" data-act="settingsreset">恢复本页默认值</button>':''}</fieldset><footer class="settings-save production-save"><span role="status">${draft.dirty?'有未保存的修改':''}</span><button type="button" class="vc-btn" data-act="settingssave" ${!draft.dirty||draft.saving?'disabled':''}>${draft.saving?'正在保存…':'保存设置'}</button></footer></div>`;
 }
 function home(){
  const s=engine().state.settings,c=ctx.configured(),row=(p,icon,summary)=>`<button type="button" class="settings-home-row vc-menu" data-act="go:${p}">${ctx.icon(icon)}<span><strong>${E(TITLES[p])}</strong><small>${E(summary)}</small></span>${ctx.icon('chevron-right')}</button>`;
  const ttsMeta=S.ttsProviderMeta(s.ttsProvider||'mimo'),ttsInfo=ttsProviderState(ttsMeta.id);
  const ttsSummary=ttsMeta.id==='mimo'
   ?(ttsMeta.name+' · '+(ttsInfo.configured?'已配置':'未配置'))
   :(ttsMeta.name+' · '+(s.ttsModel||ttsMeta.defaultModel)+' · '+(ttsInfo.configured?'已配置':'未配置'));
  return `<div class="settings-home"><h1>设置</h1>${group('模型服务',row('llm','brain-circuit',c.llmConfigured?'已配置 · '+(s.llmModel||'语言模型'):'未配置')+row('mimo','audio-lines',ttsSummary))}${group('制作',row('productionmode','clapperboard',(s.promptMode==='fast'?'快速模式':'导演模式')+' · '+(s.speakerUncertaintyMode==='narrator'?'不确定时使用旁白':'说话人待确认'))+row('voicepolicy','workflow',(s.voiceAdoptionMode==='auto'?'自动采用':'先试听确认')+' · '+(s.usePresets?'可匹配预设':'我的音色优先'))+row('productionpolicy','wifi',(s.wifiOnlyProduction?'仅 Wi-Fi':'不限网络')+' · 同时制作 '+s.taskParallel+' 章')+row('quality','refresh-cw','LLM '+s.llmRetries+' 次 · TTS '+s.ttsRetries+' 次'))}${group('阅读与播放',row('playbackpolicy','headphones',s.playbackSpeed+' 倍 · '+(s.autoProduceUpcoming?'提前制作 '+s.autoProduceCount+' 章':'自动预制作关闭'))+row('readerpolicy','type',(CHOICES.appTheme.find(([id])=>id===s.appTheme)?.[1]||'跟随系统')+' · '+s.readerFontSize+' px · '+(CHOICES.readerLineHeight.find(([n])=>n===s.readerLineHeight)?.[1]||s.readerLineHeight)+'行距'))}${group('导入与存储',row('importpolicy','book-open',SPLITS.find(([id])=>id===s.splitRule)?.[1]||'自动识别')+row('storagepolicy','hard-drive',s.autoDeletePlayed?'自动释放 · 保留 '+s.keepRecentCount+' 章':'自动释放关闭'))}<div class="settings-footer-links"><button class="settings-about-link" data-act="settingshelp:all">${ctx.icon('circle-help')}<span>帮助</span>${ctx.icon('chevron-right')}</button><button class="settings-about-link" data-act="go:about">${ctx.icon('info')}<span>关于</span>${ctx.icon('chevron-right')}</button></div></div>`;
 }
 const helpLink=id=>{const link=(BajiaoSettingsHelp.HELP_LINKS||BajiaoSettingsHelp.MIMO_LINKS)[id];return link?`<a class="settings-help-link" href="${E(link.url)}" data-act="settingshelplink:${id}"><strong>${E(link.label)}</strong><span>${E(link.url)}</span></a>`:'';};
 function mimoGuide(){return '<section class="settings-mimo-guide" aria-label="免费获取 MiMo API Key"><h3>MiMo：免费获取 API Key</h3><p>MiMo API Key 可在中国官网免费创建。芭蕉使用的语音合成、音色设计与声音克隆服务目前限时免费，具体以官网最新规则为准；其他模型的收费规则可能不同。</p>'+helpLink('keys')+'<ol class="settings-guide-steps">'+BajiaoSettingsHelp.MIMO_STEPS.map(step=>'<li><h4>'+E(step.title)+'</h4>'+BajiaoSettingsHelp.render(step.markdown)+(step.image?'<figure><img src="'+E(step.image)+'" alt="'+E(step.alt)+'" loading="lazy"><figcaption>'+E(step.caption)+'</figcaption></figure>':'')+'</li>').join('')+'</ol><details class="settings-guide-sources"><summary>MiMo 官网入口与说明</summary>'+helpLink('account')+helpLink('docs')+helpLink('pricing')+'<p>官网截图核对于 2026 年 11 月 4 日，页面样式可能更新。</p></details></section>';}
 function minimaxGuide(){return '<section class="settings-mimo-guide" aria-label="获取 MiniMax API Key"><h3>MiniMax：获取接口密钥</h3><p>MiniMax 语音合成（T2A v2）支持高质量中文多角色演绎、情感控制、声音复刻与音色设计。</p>'+helpLink('minimax_keys')+'<ol class="settings-guide-steps">'+(BajiaoSettingsHelp.MINIMAX_STEPS||[]).map(step=>'<li><h4>'+E(step.title)+'</h4>'+BajiaoSettingsHelp.render(step.markdown)+'</li>').join('')+'</ol><details class="settings-guide-sources"><summary>MiniMax 官网文档与计费</summary>'+helpLink('minimax_docs')+helpLink('minimax_pricing')+'</details></section>';}
 const helpBody=topic=>'<article class="settings-help-content">'+(topic===HELP.mimo?(draft?.page==='mimo'&&draft.value.ttsProvider==='minimax'?minimaxGuide()+mimoGuide():mimoGuide()+minimaxGuide()):'')+BajiaoSettingsHelp.render(topic.markdown)+'</article>';
 function aboutBrand(){return `<section class="settings-about-hero" aria-label="关于芭蕉"><div class="settings-about-icon"><img src="brand-icon.png" alt="芭蕉图标" width="88" height="88"></div><div class="settings-about-wordmark"><h1>芭蕉</h1><span>BAJIAO</span></div><p class="settings-about-tagline">把故事，读给你听。</p><span class="settings-version">v${E(ctx.configured().version||'开发版')}</span></section>`;}
 function projectLink(){return `<a class="settings-project-link" href="${PROJECT_URL}" data-act="settingsproject" aria-label="打开 GitHub 项目地址"><span class="settings-project-symbol">${ctx.icon('code-xml')}</span><span><strong>GitHub 项目</strong><small>${E(PROJECT_URL.replace('https://',''))}</small></span>${ctx.icon('arrow-up-right')}</a>`;}
 function about(){
  const updates=ctx.updates,state=updates.state,result=state.result,checking=state.status==='checking';
  const message={idle:'尚未检查更新',checking:'正在检查更新…',current:'当前已是最新版本。',empty:'暂无已发布的安装包。',available:'发现新版本 '+(result?.version||'')+(result?.prerelease?' · 预览版':'')}[state.status]||state.error;
  const checked=result?.checkedAt?'<small class="settings-update-time">上次检查：'+E(new Date(result.checkedAt).toLocaleString('zh-CN',{hour12:false}))+'</small>':'';
  const notes=state.status==='available'&&result?.notes?'<details class="settings-update-notes"><summary>更新内容</summary><article class="settings-help-content">'+BajiaoSettingsHelp.render(result.notes)+'</article></details>':'';
  return `<div class="settings-about"><header class="settings-header"><button class="vc-icon" data-act="back" aria-label="返回">${ctx.icon('arrow-left')}</button><h2>关于</h2><span></span></header>${aboutBrand()}<section class="settings-update-card${checking?' is-checking':''}"><div class="settings-update-heading"><span class="settings-update-symbol">${ctx.icon(state.status==='current'?'circle-check':state.status==='available'?'sparkles':'refresh-cw')}</span><div><h3>版本更新</h3><div class="settings-update-status${state.status==='error'?' is-error':''}" role="status" aria-live="polite">${E(message)}${checked}</div></div></div>${notes}<div class="settings-update-actions">${state.status==='available'?'<button type="button" class="vc-btn" data-act="settingsdownloadupdate">下载新版本</button>':''}<button type="button" class="vc-btn${state.status==='available'?' secondary':''}" data-act="settingscheckupdate" ${checking?'disabled':''}>${checking?'正在检查…':state.status==='available'?'重新检查':'检查更新'}</button></div><button type="button" class="settings-update-auto" role="switch" aria-label="自动检查更新" aria-checked="${updates.enabled}" data-act="settingsautoupdate" ${state.saving?'disabled':''}><span><strong>自动检查更新</strong><small>开启后，启动时为你留意新版本。</small></span><span class="settings-update-switch" aria-hidden="true"></span></button></section>${projectLink()}<p class="settings-about-footnote">文字成声，故事常在。</p></div>`;
 }
 function help(){const single=helpTopic&&HELP[helpTopic],topics=single?[[helpTopic,single]]:Object.entries(HELP);return `<div class="settings-help"><header class="settings-header"><button class="vc-icon" data-act="back" aria-label="返回">${ctx.icon('arrow-left')}</button><h2>帮助</h2><span></span></header>${single?'':'<p class="settings-help-intro">想了解哪一项？点开查看怎么选、怎么用。</p>'}${topics.map(([id,topic])=>single?`<section class="settings-help-topic"><h3>${E(topic.title)}</h3>${helpBody(topic)}</section>`:`<details class="settings-help-topic" data-help-topic="${id}" ${expandedHelp.has(id)?'open':''}><summary><span>${E(topic.title)}</span>${ctx.icon('chevron-down')}</summary>${helpBody(topic)}</details>`).join('')}</div>`;}
 function update(){if(!draft)return;document.querySelectorAll('[data-act="settingssave"]').forEach(el=>{el.disabled=!draft.dirty||draft.saving;});document.querySelectorAll('.settings-save [role=status]').forEach(el=>el.textContent=draft.dirty?'有未保存的修改':'');document.querySelectorAll('.settings-field-error').forEach(el=>el.textContent='');const err=document.querySelector('.settings-page-error');if(err)err.textContent=draft.error;const result=document.querySelector('.settings-test-result');if(result&&draft.result?.revision!==draft.revision){result.className='settings-test-result';result.textContent='配置已修改，请重新测试。';}}
 function changed(event){const el=event.target;if(!draft)return;if(el.id==='settings-new-model'){draft.newModel=el.value;return;}if(el.dataset.header!==undefined){const rows=S.clone(draft.credential.headers||[]);rows[Number(el.dataset.header)][el.dataset.headerPart]=el.value;draft.setHeaders(rows);update();return;}if(el.dataset.credential){draft.setCredential(el.value?'replace':'keep',el.value);update();return;}const key=el.dataset.setting;if(!key)return;draft.set(key,el.type==='checkbox'?el.checked:el.value);el.removeAttribute('aria-invalid');update();}
 function closeOverlay(){if(!overlayClose)return false;overlayClose();return true;}
 function openPicker(key){
  const focus=document.activeElement;let choices=CHOICES[key]||[],label=focus?.querySelector('strong')?.textContent||'选择';
  if(key.startsWith('defaultVoices.')){
   const presets=engine().ttsPresets?engine().ttsPresets().map(p=>[p.fullId,p.name]):Bajiao.PRESETS.map(name=>['preset:'+name,name]);
   choices=(key.endsWith('.narrator')?[]:[[null,'按通用规则匹配']]).concat(presets,engine().state.voices.filter(v=>v.sample).map(v=>[v.id,v.name]));
  }
  if(key==='availableModel'){choices=(draft.availableModels||[]).map(id=>[id,id]);label='选择要添加的模型';}
  const current=read(key);
  const el=document.createElement('div');el.className='vc-modal-overlay settings-picker-overlay';el.innerHTML=`<section class="vc-dialog settings-picker" role="dialog" aria-modal="true" aria-labelledby="settings-picker-title"><header><h3 id="settings-picker-title">${E(label)}</h3><button type="button" class="vc-icon" data-close aria-label="关闭">${ctx.icon('x')}</button></header><div class="settings-picker-options">${choices.map(([id,text],index)=>`<div class="settings-picker-row"><button type="button" data-choice="${index}" class="settings-picker-option${id===current?' selected':''}" aria-pressed="${id===current}"><span>${E(text)}</span>${id===current?ctx.icon('check'):''}</button>${key.startsWith('defaultVoices.')&&id!==null?`<button class="vc-icon" type="button" data-preview="${index}" aria-label="试听${E(text)}">${ctx.icon('play')}</button>`:''}</div>`).join('')}</div></section>`;
  const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeOverlay();}if(e.key==='Tab'){const bs=[...el.querySelectorAll('button')];if(e.shiftKey&&document.activeElement===bs[0]){e.preventDefault();bs.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===bs.at(-1)){e.preventDefault();bs[0].focus();}}};
  overlay=el;overlayClose=()=>{document.removeEventListener('keydown',onKey,true);el.remove();overlay=null;overlayClose=null;const button=document.getElementById(focus?.id);if(button)button.focus({preventScroll:true});};
  document.addEventListener('keydown',onKey,true);el.addEventListener('click',async e=>{if(e.target===el||e.target.closest('[data-close]')){closeOverlay();return;}const preview=e.target.closest('[data-preview]');if(preview){preview.disabled=true;try{await ctx.previewVoice(choices[Number(preview.dataset.preview)][0]);}catch(err){ctx.toast(err.message);}finally{preview.disabled=false;}return;}const b=e.target.closest('[data-choice]');if(b){const value=choices[Number(b.dataset.choice)][0];if(key==='availableModel')addModel(value);else if(key==='ttsProvider'){draft.switchTtsProvider(value,ttsProviderState(value).headers);draft.addingModel=false;draft.newModel='';}else{draft.set(key,value);if(key==='llmProvider'){const provider=S.PROVIDERS.find(p=>p.id===value);draft.set('llmProviderName',provider.id==='other'?'':provider.name);if(provider.id!=='other'){draft.set('llmBase',provider.base);draft.set('llmProtocol',provider.protocol);}}}closeOverlay();ctx.render();document.getElementById(focus?.id)?.focus({preventScroll:true});}});
  document.getElementById('app').appendChild(el);ctx.icons();el.querySelector('button').focus();
 }
 function addModel(id){id=String(id||'').trim();if(!id){ctx.toast('请填写模型 ID');return false;}draft.set('llmModels',[...new Set([...draft.value.llmModels,id])]);if(!draft.value.llmModel)draft.set('llmModel',id);draft.addingModel=false;draft.newModel='';return true;}
 function addTtsModel(id){id=String(id||'').trim();if(!id){ctx.toast('请填写语音模型 ID');return false;}draft.set('ttsModels',[...new Set([...(draft.value.ttsModels||[]),id])]);draft.set('ttsModel',id);draft.addingModel=false;draft.newModel='';return true;}
 function checkCredentials(current,checked){
  if(current.page==='llm'){
   const headerError=S.validateHeaders(current.credential.headers);if(headerError)current.errors.headers=headerError;
   const changed=checked.value.llmBase!==String(current.base.llmBase||'').replace(/\/+$/,'');
   const freshHeaders=!ctx.configured().llmConfigured&&current.credential.headers.length;
   if(changed&&current.credential.operation!=='replace'&&!(current.credential.operation==='clear'&&current.credential.headers.length)&&!freshHeaders)current.errors.credential='服务地址已改变，请填写对应密钥；仅用 Headers 认证时，请先清除旧密钥。';
  }
  if(current.page==='mimo'){
   const headerError=S.validateHeaders(current.credential.headers||[]);if(headerError)current.errors.headers=headerError;
   const ttsId=checked.value.ttsProvider||'mimo',info=ttsProviderState(ttsId);
   const savedBase=String(info.base||S.ttsProviderMeta(ttsId).base||'').replace(/\/+$/,'');
   const changed=info.configured&&savedBase&&checked.value.ttsBase!==savedBase;
   const freshHeaders=!info.configured&&(current.credential.headers||[]).length;
   if(changed&&current.credential.operation!=='replace'&&!(current.credential.operation==='clear'&&(current.credential.headers||[]).length)&&!freshHeaders)current.errors.credential='服务地址已改变，请填写对应密钥；仅用 Headers 认证时，请先清除旧密钥。';
  }
 }
 async function fetchModels(){
  const current=draft;if(!current||current.fetching)return;const checked=S.validate('llm',current.value,[],{requireModel:false});current.errors=checked.errors;checkCredentials(current,checked);
  if(Object.keys(current.errors).length){ctx.render();return;}const revision=current.revision;current.fetching=true;current.availableModels=null;current.modelMessage='';ctx.render();
  try{const ids=await ctx.listModels(checked.value,S.clone(current.credential));if(draft!==current)return;if(current.revision!==revision){current.modelMessage='配置已修改，请重新获取模型。';return;}current.availableModels=[...new Set(ids.filter(id=>typeof id==='string'&&id.trim()))];current.modelMessage=current.availableModels.length?'获取到 '+current.availableModels.length+' 个模型，选择后添加。':'服务未返回可用模型，可手动添加。';}
  catch(error){current.modelMessage=(error.message||'获取失败')+'；可手动添加模型。';}
  finally{current.fetching=false;if(draft===current){ctx.render();if(current.availableModels?.length&&current.revision===revision)openPicker('availableModel');}}
 }
 async function save(){
  if(!draft||draft.saving)return false;const current=draft,checked=S.validate(current.page,current.value,engine().state.voices);current.errors=checked.errors;
  if(['llm','mimo'].includes(current.page)){
   if(current.credential.operation==='replace'&&!current.credential.key.trim())current.errors.credential='请填写 API Key。';
   checkCredentials(current,checked);
  }
  if(Object.keys(current.errors).length){ctx.render();const key=Object.keys(current.errors)[0];document.getElementById(key.startsWith('llm')||key.startsWith('tts')?key:key==='credential'?current.page==='llm'?'llmKey':'ttsKey':fieldId(key))?.focus();return false;}
  if(current.page==='storagepolicy'&&checked.value.autoDeletePlayed&&(!engine().state.settings.autoDeletePlayed||checked.value.keepRecentCount<engine().state.settings.keepRecentCount)){
   const answer=await ctx.dialog('开启或扩大自动释放？',`<p>完播或切章时将释放保留范围外的已听音频，保留最近 ${checked.value.keepRecentCount} 章。原文与标注保留，再次收听需要重新制作。</p>`,[{id:'save',label:'确认并保存',primary:true},{id:'cancel',label:'继续编辑'}]);if(answer!=='save')return false;
  }
  current.value=checked.value;current.saving=true;ctx.render();
  try{
   await ctx.commit(current.page,current.changes(),current.credential);
   if(draft===current){
    const s=engine().state.settings;
    const savedHeaders=current.page==='llm'?(ctx.configured().llmHeaders||[]):current.page==='mimo'?ttsProviderState(s.ttsProvider||'mimo').headers:[];
    draft=new S.Draft(current.page,s,savedHeaders);
    draft.result=current.result?.revision===current.revision?{...current.result,revision:0}:null;
   }
   ctx.toast('设置已保存');return true;
  }
  catch(err){current.error=err.message||'保存失败，请重试。';return false;}
  finally{current.saving=false;ctx.render();}
 }
 async function test(){
  const current=draft;if(!current||current.testing)return;const checked=S.validate(current.page,current.value,engine().state.voices);current.errors=checked.errors;
  if(current.credential.operation==='clear'&&!(current.credential.headers||[]).length)current.errors.credential='清除密钥的草稿无法测试，请填写密钥或撤销清除。';
  checkCredentials(current,checked);
  if(Object.keys(current.errors).length){ctx.render();return;}const revision=current.revision;current.testing=true;ctx.render();
  try{const result=await ctx.test(current.page,checked.value,{...current.credential});current.result={ok:true,revision,...result};}
  catch(err){current.result={ok:false,revision,error:err.message||'测试失败'};}
  finally{current.testing=false;if(draft===current)ctx.render();}
 }
 async function action(a,x){
  if(draft?.saving&&a!=='settingshelp')return;
  if(a==='settingsheaderadd'){const rows=draft.credential.headers||[];if(rows.length<64){draft.setHeaders([...rows,{name:'',value:''}]);ctx.render();document.getElementById('settings-header-name-'+rows.length)?.focus();}return;}
  if(a==='settingsheaderremove'){draft.setHeaders((draft.credential.headers||[]).filter((_,i)=>i!==Number(x)));ctx.render();return;}
  if(a==='settingsmodeladd'){draft.addingModel=true;ctx.render();document.getElementById('settings-new-model')?.focus();return;}
  if(a==='settingsmodelconfirm'){if(addModel(draft.newModel))ctx.render();return;}
  if(a==='settingsttsmodelconfirm'){if(addTtsModel(draft.newModel))ctx.render();return;}
  if(a==='settingsmodelcancel'){draft.addingModel=false;draft.newModel='';ctx.render();return;}
  if(a==='settingsmodelselect'){draft.set('llmModel',draft.value.llmModels[Number(x)]);ctx.render();return;}
  if(a==='settingsmodelremove'){const id=draft.value.llmModels[Number(x)],ids=draft.value.llmModels.filter((_,i)=>i!==Number(x));draft.set('llmModels',ids);if(draft.value.llmModel===id)draft.set('llmModel',ids[0]||'');ctx.render();return;}
  if(a==='settingsttsmodelselect'){draft.set('ttsModel',(draft.value.ttsModels||[])[Number(x)]);ctx.render();return;}
  if(a==='settingsttsmodelremove'){const list=draft.value.ttsModels||[],id=list[Number(x)],ids=list.filter((_,i)=>i!==Number(x));draft.set('ttsModels',ids);if(draft.value.ttsModel===id)draft.set('ttsModel',ids[0]||'');ctx.render();return;}
  if(a==='settingsmodelfetch'){await fetchModels();return;}
  if(a==='settingshelplink'){const links=BajiaoSettingsHelp.HELP_LINKS||BajiaoSettingsHelp.MIMO_LINKS;if(!Object.hasOwn(links,x))return;try{await ctx.openHelpLink(x);}catch(error){ctx.toast(error.message||'无法打开官网，请复制说明中的网址到浏览器。');}return;}
  if(a==='settingsproject')await ctx.openProject();
  if(a==='settingsautoupdate')await ctx.updates.setEnabled(!ctx.updates.enabled);
  if(a==='settingscheckupdate')await ctx.updates.check();
  if(a==='settingsdownloadupdate')await ctx.updates.download();
  if(a==='settingshelp'){if(draft&&HELP[x]){await ctx.dialog(HELP[x].title,helpBody(HELP[x]),[{id:'close',label:'关闭',primary:true}],{kind:'help'});}else{helpTopic=x==='all'?null:x;ctx.go('settingshelp');}return;}
  if(a==='settingspick')openPicker(x);
  if(a==='settingssave')await save();
  if(a==='settingsreset'){draft.reset();ctx.render();}
  if(a==='settingskeyvisibility'){showKey=!showKey;document.querySelectorAll('[data-header-part="value"]').forEach(el=>el.type=showKey?'text':'password');const input=document.getElementById(draft.page==='llm'?'llmKey':'ttsKey');if(input){input.type=showKey?'text':'password';input.focus({preventScroll:true});}const button=document.querySelector('[data-act="settingskeyvisibility"]');if(button){button.setAttribute('aria-label',showKey?'隐藏':'显示'+'密钥');button.innerHTML=ctx.icon(showKey?'eye-off':'eye');ctx.icons();}}
  if(a==='settingskeyclear'){draft.setCredential(draft.credential.operation==='clear'?'keep':'clear');ctx.render();}
  if(a==='settingstest')await test();
  if(a==='settingstestplay'&&draft.result?.audioId)await ctx.previewAudio(draft.result.audioId);
 }
 function leave(continuation){if(draft?.saving){ctx.toast('正在保存，请稍候');return true;}if(!draft?.dirty)return false;ctx.dialog('配置尚未保存','<p>保存后此页修改才会生效。</p>',[{id:'save',label:'保存并离开',primary:true},{id:'discard',label:'放弃修改'},{id:'cancel',label:'继续编辑'}]).then(async result=>{if(result==='save'){if(await save()){draft=null;continuation();}}else if(result==='discard'){draft=null;continuation();}});return true;}
 function captureDetails(event){const el=event.target;if(el.matches?.('[data-settings-details]')){if(el.open)expanded.add(el.dataset.settingsDetails);else expanded.delete(el.dataset.settingsDetails);}if(el.isConnected&&el.matches?.('[data-help-topic]')){if(el.open)expandedHelp.add(el.dataset.helpTopic);else expandedHelp.delete(el.dataset.helpTopic);}}
 function revealFocused(){requestAnimationFrame(()=>{if(!draft)return;const input=document.activeElement;if(!input?.matches('.settings-fields input:not([type=checkbox])'))return;const footer=document.querySelector('.settings-save');if(!footer)return;const box=input.getBoundingClientRect(),bottom=footer.getBoundingClientRect().top-12;if(box.bottom>bottom)window.scrollBy(0,Math.ceil(box.bottom-bottom));else if(box.top<12)window.scrollBy(0,Math.floor(box.top-12));});}
 document.addEventListener('toggle',captureDetails,true);
 document.addEventListener('focusin',revealFocused);window.addEventListener('resize',revealFocused);
 return {isPage,render,home,help,about,get,changed,update,action,save,leave,closeOverlay,hasOverlay:()=>!!overlay,hasAction:a=>a.startsWith('settings'),clear:()=>{closeOverlay();draft=null;},get draft(){return draft;}};
}
window.BajiaoSettingsUI={create};
})();
