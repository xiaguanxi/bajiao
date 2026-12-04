// Listening while chapters are produced: the docked player shows production status, the transcript
// marks sentences that are not synthesized yet, and 接下来 lists upcoming chapters with their actions.
// Real assets with an in-memory native fixture; no model requests.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const V=require('../app/src/main/assets/core.js');
(async()=>{
 const root=path.resolve('app/src/main/assets'),out=path.resolve('artifacts/listen-queue');fs.mkdirSync(out,{recursive:true});
 const engine=new V.Engine({saveState:async()=>{}});
 engine.state.settings.autoProduceUpcoming=true;engine.state.settings.autoProduceCount=2;
 const lines=Array.from({length:12},(_,i)=>(i%3?'旁白讲述第'+(i+1)+'句，雨还在下。':'“这是第'+(i+1)+'句对白。”'));
 const book=await engine.addBook('接下来验证',Array.from({length:6},(_,i)=>`第${i+1}章 验证章节${i+1}\n${lines.join('\n')}`).join('\n'));
 book.characters=[{name:'旁白',voice:'preset:白桦'},{name:'顾青',voice:'preset:苏打'}];
 book.chapters.forEach((c,ci)=>{c.segments=V.units(c.text).map(u=>({...u,speaker:/对白/.test(u.text)?'顾青':'旁白',confidence:1,annotationStatus:'complete',durMs:3000,audio:ci===0||ci===1&&u.id<5?`a-${ci}-${u.id}.wav`:null}));c.status='annotated';});
 Object.assign(book.chapters[0],{audio:'c0.wav',duration:36,status:'ready'});
 const total=book.chapters[1].segments.length;
 const state=JSON.parse(JSON.stringify(engine.state));
 state.tasks=[
  {id:'t-stream',bookId:book.id,chapterId:book.chapters[1].id,status:'running',phase:'合成语音',done:5,total,created:1,prio:3},
  {id:'t-next',bookId:book.id,chapterId:book.chapters[2].id,status:'queued',phase:'等待制作',done:0,total,created:2,prio:2},
  {id:'t-other',bookId:book.id,chapterId:book.chapters[4].id,status:'queued',phase:'等待制作',done:0,total,created:3,prio:1},
  {id:'t-wait',bookId:book.id,chapterId:book.chapters[3].id,status:'waiting',message:'2 个新角色还没有配音',done:0,total,created:4,prio:0},
 ];
 let playback={id:'',playing:false,position:0};const errors=[],calls=[];
 const server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+(req.url==='/'?'/index.html':req.url.split('?')[0]));if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return res.writeHead(404).end();res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.woff2')?'font/woff2':'text/html');res.end(fs.readFileSync(f));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:393,height:873}});page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
  await page.exposeFunction('queueNative',async(id,action,raw)=>{
   const p=JSON.parse(raw||'{}');let result=true;calls.push(action);
   if(action==='load')result={state,llmConfigured:true,ttsConfigured:true};
   else if(action==='playbackState')result={...playback};
   else if(action==='networkState')result='wifi';
   else if(action==='audioDurations')result={};
   else if(action==='play')playback={id:p.id,playing:!p.startPaused,position:p.position||0};
   else if(action==='loadChapter')result=state.books.flatMap(b=>b.chapters).find(c=>c.id===p.chapterId);
   else if(action==='request')return;// never answered: no paid requests leave the fixture
   if(!page.isClosed())await page.evaluate(value=>window.nativeResult(value),{id,result}).catch(()=>{});
  });
  await page.addInitScript(()=>{window.Native={call:(...args)=>window.queueNative(...args)};});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.bajiaoEngine);
  const act=a=>page.locator(`[data-act="${a}"]`).first().click();
  await act('book:'+book.id);await act('read:'+book.chapters[1].id);await act('makeandlisten');await page.locator('main[data-page="listen"]').waitFor();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));

  // The reading mode switch sits in the header; nothing else is pinned under the player.
  assert.equal(await page.locator('.vc-slim-top .vc-modebar [data-act="go:listen"][aria-current="page"]').count(),1,'mode switch lives in the header');
  assert.equal(await page.locator('.vc-nav').count(),0,'no bottom bar below the player');
  const dock=await page.locator('.vc-dock').boundingBox();
  assert(Math.abs(dock.y+dock.height-873)<=1&&dock.x<=0.5&&Math.abs(dock.width-393)<=1,'player is docked to the bottom edge, full width: '+JSON.stringify(dock));
  assert.equal(await page.locator('.vc-dock .vc-ctlbar>[data-act]').evaluateAll(els=>els.map(el=>el.dataset.act).join(',')),'seekback,prevchapter,playchapter,nextchapter,seekforward');
  assert.equal(await page.locator('.vc-dock .vc-player-tools>[data-act]').evaluateAll(els=>els.map(el=>el.dataset.act).join(',')),'speedmodal,sleepmenu,playercatalog');
  assert.equal(await page.locator('.vc-listening-prod-banner').count(),0,'the old banner that jumped to the queue page is gone');

  // Status row: an upcoming chapter that needs confirmation wins over streaming progress.
  const status=page.locator('.vc-dock-status');
  assert.match(await status.innerText(),/第4章待确认 · 2 个新角色还没有配音/);
  assert(await status.evaluate(el=>el.classList.contains('is-warn')));
  // Without it the row reports this chapter's synthesis progress and the next chapter.
  await page.evaluate(()=>{const e=bajiaoEngine;e.state.tasks=e.state.tasks.filter(t=>t.id!=='t-wait');return e.persist();});
  await page.waitForFunction(()=>/边做边听 · 已合成 5\/12 句/.test(document.querySelector('.vc-dock-status')?.innerText||''));
  assert.match(await status.innerText(),/下一章排队/);
  // Synthesized-ahead audio shows as a buffer on the seek track.
  assert.equal(await page.locator('.vc-player-progress').evaluate(el=>el.style.getPropertyValue('--seek-buffer-position')),'42%');

  // Transcript: one divider before the first sentence without audio; later sentences are dimmed.
  const gap=page.locator('#transcriptPanel .vc-transcript-gap');
  assert.equal(await gap.count(),1);assert.equal(await gap.innerText(),'正在合成第 6 句，合成完自动接着播');
  assert.equal(await page.locator('#transcriptPanel .vc-transcript-line.is-pending').count(),7);
  assert.equal(await page.locator('#transcriptPanel .vc-transcript-gap+.vc-transcript-line').getAttribute('data-segstream'),'5');
  // Progress patches the same rows instead of rebuilding the transcript.
  const row=await page.locator('#transcriptPanel [data-segstream="5"]').elementHandle();
  await page.evaluate(()=>{const e=bajiaoEngine,c=e.state.books[0].chapters[1];c.segments[5].audio='a-1-5.wav';e.state.tasks.find(t=>t.id==='t-stream').done=6;e.touch(c);return e.persist();});
  await page.waitForFunction(()=>document.querySelector('#transcriptPanel .vc-transcript-gap')?.innerText==='正在合成第 7 句，合成完自动接着播');
  assert(await row.evaluate(el=>el.isConnected&&!el.classList.contains('is-pending')),'the newly synthesized row is kept and undimmed');

  // 接下来: current and upcoming chapters with their production state and actions, without leaving the player.
  await status.click();await page.locator('.vc-player-catalog.is-queue').waitFor();
  const rows=page.locator('.vc-queue-row');
  assert.equal(await rows.count(),4);
  assert.match(await rows.nth(0).innerText(),/第2章[\s\S]*正在播放 · 已合成 50%/);
  assert.match(await rows.nth(1).innerText(),/第3章[\s\S]*排队第 1 位/);
  assert.equal(await rows.nth(1).locator('[data-act^="tasktop:"]').count(),0,'first in line has no 优先');
  assert.match(await rows.nth(3).innerText(),/第5章[\s\S]*排队第 2 位/);
  assert.equal(await rows.nth(3).locator('[data-act="tasktop:t-other"]').count(),1);
  assert.equal(await rows.nth(2).locator('[data-act="producechapter:'+book.chapters[3].id+'"]').count(),1,'an unmade chapter can be added');
  assert.equal(await page.locator('.vc-queue-settings [data-act="autoproducesettings"]').count(),1);
  assert.equal(await page.locator('.vc-queue-settings [data-act="listensettings"]').count(),1);
  await page.screenshot({path:path.join(out,'queue.png'),animations:'disabled'});

  // ETA comes from observed throughput. Rows already seen: 5 then 6 sentences done.
  // One minute later 7 are done (2 per minute) and 5 remain ahead of 第3章: about 3 minutes.
  await page.evaluate(async()=>{
   const e=bajiaoEngine,real=Date.now,base=real();Date.now=()=>base+60000;
   e.state.tasks.find(x=>x.id==='t-stream').done=7;await e.persist();window.__restoreNow=()=>{Date.now=real;};
  });
  await page.waitForFunction(()=>/排队第 1 位 · /.test(document.querySelectorAll('.vc-queue-row')[1]?.innerText||''));
  assert.match(await rows.nth(1).innerText(),/排队第 1 位 · 预计约 3 分钟后开始/);
  await page.evaluate(()=>window.__restoreNow());
  // The sheet stays mounted while it updates (no restarted entrance animation).
  const sheet=await page.locator('.vc-player-catalog').elementHandle();
  await page.evaluate(()=>{const e=bajiaoEngine;e.state.tasks.find(t=>t.id==='t-stream').done=10;return e.persist();});
  await page.waitForFunction(()=>/已合成 83%/.test(document.querySelector('.vc-queue-row')?.innerText||''));
  assert(await sheet.evaluate(el=>el.isConnected),'open sheet is patched in place');

  // Tabs switch to the full catalog inside the same sheet.
  await act('playersheettab:chapters');await page.locator('#player-catalog-scroll .vc-chapter').first().waitFor();
  assert.equal(await page.locator('.vc-sheet-tabs [aria-selected="true"]').innerText(),'全部章节');
  // Dragging the sheet down by its header closes it.
  await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
  const tabs=await page.locator('.vc-player-catalog .vc-sheet-grab').boundingBox();
  await page.mouse.move(tabs.x+tabs.width/2,tabs.y+2);await page.mouse.down();for(let i=1;i<=8;i++){await page.mouse.move(tabs.x+tabs.width/2,tabs.y+2+i*20);await page.waitForTimeout(16);}await page.mouse.up();
  await page.waitForFunction(()=>!document.querySelector('.vc-player-catalog'));
  // Swiping the docked player up opens 接下来.
  const grab=await page.locator('.vc-dock-grab').boundingBox();
  await page.mouse.move(grab.x+grab.width/2,grab.y+2);await page.mouse.down();for(let i=1;i<=6;i++){await page.mouse.move(grab.x+grab.width/2,grab.y+2-i*15);await page.waitForTimeout(16);}await page.mouse.up();
  await page.locator('.vc-player-catalog.is-queue').waitFor();
  await act('closeplayercatalog');

  // 夜读: the appearance setting overrides the system and native mirrors it on the system bars.
  await page.evaluate(()=>{bajiaoEngine.state.settings.appTheme='dark';return bajiaoEngine.persist();});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(18, 22, 20)');
  assert(calls.includes('setAppearance'),'native is told about the theme');
  await page.screenshot({path:path.join(out,'listen-dark.png'),animations:'disabled'});
  await page.emulateMedia({colorScheme:'dark'});await page.evaluate(()=>{bajiaoEngine.state.settings.appTheme='light';return bajiaoEngine.persist();});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  assert.deepEqual(errors,[]);
  console.log('PASS docked player, production status row, pending transcript divider, 接下来 sheet with actions and ETA, sheet gestures, 夜读 override');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
