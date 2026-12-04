// A background progress tick patches the current page in place instead of rebuilding it.
// Prints per-tick cost so the change can be compared on a 4x CPU-throttled page.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const V=require('../app/src/main/assets/core.js');
(async()=>{
 const root=path.resolve('app/src/main/assets');
 const state=V.makeState();state.settings.autoProduceUpcoming=false;
 const segments=Array.from({length:60},(_,i)=>({id:i,text:'这是第'+(i+1)+'句，用于验证后台进度更新时页面不重建。',speaker:i%3?'旁白':'顾青',confidence:1,audio:null}));
 state.books=[{id:'book',name:'进度更新验证',characters:[{name:'旁白',voice:'preset:白桦'},{name:'顾青',voice:'preset:白桦'}],chapters:Array.from({length:40},(_,i)=>({id:'c'+i,title:'第'+(i+1)+'章 验证章节',text:'章节内容。',segments:i<8?segments.map(s=>({...s})):[],status:'annotated'}))}];
 state.tasks=Array.from({length:8},(_,i)=>({id:'task'+i,bookId:'book',chapterId:'c'+i,status:'paused',prio:8-i,created:i,phase:'合成语音',done:0,total:60}));
 const server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+(req.url==='/'?'/index.html':req.url.split('?')[0]));if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return res.writeHead(404).end();res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(f));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:393,height:873}});page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.exposeFunction('nativeCall',async(id,action)=>{let result=true;if(action==='load')result={state,llmConfigured:false,ttsConfigured:false};else if(action==='playbackState')result={id:'',playing:false,position:0};else if(action==='request')return;/* never answer: no paid requests leave the fixture */await page.evaluate(value=>window.nativeResult(value),{id,result});});
  await page.addInitScript(()=>{window.Native={call:(...args)=>window.nativeCall(...args)};});
  await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.bajiaoEngine);
  const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  const results={};
  for(const target of ['tasks','detail']){
   await page.evaluate(t=>{const e=window.bajiaoEngine;if(t==='detail'){window.__go?.('detail');}},target);
   if(target==='tasks')await page.locator('[data-act="go:tasks"]').first().click();
   else{await page.locator('[data-act="go:shelf"]').first().click();await page.locator('[data-act^="book:"]').first().click();}
   await page.locator(`main[data-page="${target}"]`).waitFor();
   results[target]=await page.evaluate(async()=>{
    const e=window.bajiaoEngine,task=e.state.tasks[0],main=document.querySelector('main');
    const firstCard=document.querySelector('[data-task-id],[data-chapter-id]');
    let added=0,svgs=0;const observer=new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes){if(n.nodeType!==1)continue;added++;svgs+=n.matches('svg')?1:0;svgs+=n.querySelectorAll?.('svg').length||0;}});
    observer.observe(document.getElementById('screen'),{childList:true,subtree:true});
    const times=[];
    for(let i=1;i<=20;i++){task.done=i;const t0=performance.now();window.renderApp();times.push(performance.now()-t0);await new Promise(r=>requestAnimationFrame(r));}
    observer.disconnect();times.sort((a,b)=>a-b);
    return {page:document.querySelector('main').dataset.page,taskCards:document.querySelectorAll('[data-task-id]').length,medianMs:+times[10].toFixed(2),addedElementsPerTick:+(added/20).toFixed(1),svgsCreatedPerTick:+(svgs/20).toFixed(1),mainKept:main===document.querySelector('main'),cardKept:!firstCard||firstCard.isConnected};
   });
  }
  console.log(JSON.stringify(results));
  if(process.env.BAJIAO_RENDER_BASELINE!=='1'){
   for(const [name,r] of Object.entries(results)){
    assert(r.mainKept,name+': the page root survives a progress tick');
    assert(r.cardKept,name+': list rows survive a progress tick');
    assert(r.svgsCreatedPerTick<2,name+': icons are not rebuilt on every tick');
   }
  }
  assert.deepEqual(errors,[]);console.log('PASS progress ticks patch the page in place');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
