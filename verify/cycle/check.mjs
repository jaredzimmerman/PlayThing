import { spawn } from 'node:child_process'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
const HERE=path.dirname(fileURLToPath(import.meta.url)), ROOT=path.join(HERE,'..','..'), PORT=4218, BASE=`http://127.0.0.1:${PORT}`
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const before=process.argv.includes('--before')
let passed=0; const failures=[]
const check=(n,ok,d='')=>{console.log(`${ok?'PASS':'FAIL'} ${n}${d?` [${d}]`:''}`); if(ok)passed++;else failures.push(n)}
const server=spawn(process.execPath,[path.join(ROOT,'node_modules/vite/bin/vite.js'),'--config','verify/gestures/vite.config.ts','--port',String(PORT),'--host','127.0.0.1','--strictPort'],{stdio:'ignore',cwd:ROOT})
try{
 for(let i=0;i<40;i++){try{if((await fetch(BASE)).ok)break}catch{/* server not up yet */} await wait(500)}
 const browser=await puppeteer.launch({executablePath:process.env.CHROMIUM_PATH??'/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio','--overscroll-history-navigation=0']})
 const page=await browser.newPage(); await page.setViewport({width:1920,height:1280,hasTouch:true})
 page.on('pageerror',e=>check('no page errors',false,String(e)))
 await page.goto(`${BASE}/verify/gestures/`,{waitUntil:'networkidle0'}); await wait(700)
 const cdp=await page.createCDPSession()
 const send=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts})
 async function two(dx,dy,x=850,y=360,dx2=dx,dy2=dy){
   const a={x,y,id:1},b={x:x+180,y:y+120,id:2}
   await send('touchStart',[a]); await wait(40); await send('touchStart',[a,b])
   for(let i=1;i<=10;i++){await send('touchMove',[{x:a.x+dx*i/10,y:a.y+dy*i/10,id:1},{x:b.x+dx2*i/10,y:b.y+dy2*i/10,id:2}]); await wait(14)}
   await send('touchEnd',[]); await wait(120)
 }
 async function one(x1,y1,x2,y2){await send('touchStart',[{x:x1,y:y1,id:1}]);for(let i=1;i<=10;i++){await send('touchMove',[{x:x1+(x2-x1)*i/10,y:y1+(y2-y1)*i/10,id:1}]);await wait(14)}await send('touchEnd',[]);await wait(200)}
 const st=()=>page.evaluate(()=>{const g=window.__gestures,s=g.stores.settings;return{...g.state(),bg:s.backgroundOption,text:s.textOption,manual:s.manualTextOverride??null,layers:document.querySelectorAll('.background-layer').length,maxTouch:navigator.maxTouchPoints}})
 const playing=async()=>{await page.evaluate(()=>{const g=window.__gestures;g.stores.settings.backgroundOption='spotlight';g.stores.settings.textOption='medium';if('manualTextOverride' in g.stores.settings)g.stores.settings.manualTextOverride=null;g.playing('medium',true)});await wait(1800)}
 const about=async name=>{await page.evaluate(()=>window.__gestures.router.push('/settings'));await wait(500);await page.evaluate(()=>document.querySelector('.credit-section')?.scrollIntoView());await wait(300);await page.screenshot({path:path.join(HERE,name)});return page.evaluate(()=>document.querySelector('.credit-section')?.textContent||'')}
 await playing()
 if(before){await page.screenshot({path:path.join(HERE,'before-cycle.png')});console.log('before state',JSON.stringify(await st()));console.log('before credits',await about('before-credits.png'));await browser.close()}
 else{
  let s=await st(); console.log('start',JSON.stringify(s))
  await two(280,0); s=await st(); check('two right Spotlight wraps to Black, crossfade layers, no skip/overlay',s.bg==='black-oled'&&s.layers===2&&!s.actions.length&&!s.recents,JSON.stringify(s)); await page.screenshot({path:path.join(HERE,'mid-cycle.png')}); await wait(1000)
  await two(280,0); await wait(1000); s=await st(); check('two right Black to Match',s.bg==='match'&&!s.actions.length,JSON.stringify(s)); await page.screenshot({path:path.join(HERE,'after-cycle.png')})
  await two(-280,0); await wait(1000); s=await st(); check('two left Match to Black',s.bg==='black-oled')
  await two(-280,0); await wait(1000); s=await st(); check('two left Black wraps Spotlight restored',s.bg==='spotlight'&&!s.actions.length)
  await two(280,0,850,360,-280,0); s=await st(); check('pinch/opposite fingers do nothing',s.bg==='spotlight'&&!s.actions.length,JSON.stringify(s))
  await two(0,240); await wait(700); s=await st(); check('two down text medium to large persisted store',s.text==='large'&&s.layout==='large'&&!s.recents&&!s.actions.length,JSON.stringify(s))
  await page.evaluate(()=>window.__gestures.stores.presence.reportTier('close')); await wait(300); s=await st(); check('same presence tier repeat keeps manual text',s.layout==='large',JSON.stringify(s))
  await two(0,-240); await wait(700); s=await st(); check('two up text large to medium, no Settings',s.text==='medium'&&s.layout==='medium'&&!s.settingsButton,JSON.stringify(s))
  await one(960,300,960,580); await wait(600); s=await st(); check('one down still Recents',s.recents)
  await two(280,0); s=await st(); check('two finger in Recents does nothing',s.recents&&s.bg==='spotlight'&&!s.actions.length,JSON.stringify(s))
  await one(300,900,300,620); await wait(600)
  await page.evaluate(()=>window.__gestures.stores.app.showSpeakerPicker=true); await wait(400); await two(280,0); s=await st(); check('two finger in picker does nothing',s.picker&&s.bg==='spotlight'&&!s.actions.length,JSON.stringify(s))
  await page.evaluate(()=>window.__gestures.idle()); await wait(500); await two(280,0); s=await st(); check('two finger idle does not change hidden mode',s.bg==='spotlight'&&!s.actions.length)
  const credits=await about('after-credits.png'); check('credits name Nowify and Jared only',/Jon Ashcroft/.test(credits)&&/Jared Zimmerman/.test(credits)&&!/based on Nowify by [^.]* and /i.test(credits),credits)
  await browser.close(); console.log(`\n${passed} passed, ${failures.length} failed`); if(failures.length)process.exitCode=1
 }
}finally{server.kill()}
