import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {execFileSync} from 'node:child_process';
import puppeteer from 'puppeteer-core';
const root=resolve('dist-playgama');
const mimes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json'};
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const target=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!target.startsWith(root+sep)){res.writeHead(403).end();return;}
    const bytes=await readFile(target);
    res.writeHead(200,{'Content-Type':mimes[extname(target)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
  }catch(_){if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
const executablePath=process.env.CHROME_BIN||execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim();
const mock = function(){
  const ev={},calls=[],writes=[];
  const on=(k,f)=>{ev[k]=f;};
  window.__pgQA={ev,calls,writes};
  window.bridge={
    EVENT_NAME:{PAUSE_STATE_CHANGED:'pause',AUDIO_STATE_CHANGED:'audio',INTERSTITIAL_STATE_CHANGED:'interstitial',REWARDED_STATE_CHANGED:'rewarded'},
    initialize:async()=>{calls.push('initialize');if(document.querySelector('#game'))throw Error('Game loaded before Bridge');},
    setGameLoadingProgress:n=>calls.push('progress:'+n),
    platform:{language:'en',isAudioEnabled:false,on,sendMessage:(name)=>calls.push(name)},
    storage:{get:async keys=>{calls.push('get:'+keys.length);return keys.map((k)=>k==='traffic_pulse_pg_save_v1'?JSON.stringify({schemaVersion:6,level:4,coins:321,trainingCompleted:true}):null);},set:async(keys,vals)=>{writes.push([keys,vals]);}},
    advertisement:{on,isRewardedSupported:false,isInterstitialSupported:true,rewardedState:'closed',interstitialState:'closed',showRewarded(){throw Error('Unsupported ad');},showInterstitial(){queueMicrotask(()=>ev.interstitial('failed'));}},
    analytics:{send(){}}
  };
};
const browser=await puppeteer.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
  await mkdir('artifacts/playgama-smoke',{recursive:true});
  for(const [name,width,height] of [['portrait',390,844],['landscape',844,390],['desktop',1280,720]]){
    const page=await browser.newPage();const errors=[];const outside=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.setViewport({width,height,isMobile:name!=='desktop',hasTouch:name!=='desktop'});
    await page.evaluateOnNewDocument(()=>{
      for(const key of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,key,{configurable:true,get(){throw Error('Direct persistence forbidden: '+key);}});
    });
    await page.setRequestInterception(true);
    page.on('request',req=>{
      if(req.url()==='https://bridge.playgama.com/v2/stable/playgama-bridge.js')return req.respond({status:200,contentType:'text/javascript',body:'('+mock.toString()+')();'});
      if(req.url().startsWith(url)||req.url().startsWith('data:')||req.url().startsWith('blob:'))return req.continue();
      outside.push(req.url());return req.abort();
    });
    await page.goto(url,{waitUntil:'networkidle2',timeout:30000});
    await page.waitForFunction(()=>window.__pgQA?.calls.includes('game_ready'),{timeout:15000});
    const snapshot=await page.evaluate(()=>({calls:window.__pgQA.calls,coins:document.getElementById('coins').textContent,lang:document.documentElement.lang,canvas:document.getElementById('game').getBoundingClientRect().toJSON(),width:document.documentElement.scrollWidth,inner:window.innerWidth}));
    assert.equal(snapshot.calls[0],'initialize');assert.equal(snapshot.calls.filter(x=>x==='game_ready').length,1);assert.ok(snapshot.calls.indexOf('get:3')<snapshot.calls.indexOf('game_ready'));
    assert.equal(snapshot.coins,'321');assert.equal(snapshot.lang,'en');assert.ok(snapshot.canvas.width>0&&snapshot.canvas.height>0);assert.ok(snapshot.width<=snapshot.inner+1);
    await page.click('#pause-btn');await page.waitForSelector('#overlay:not(.hidden)');
    assert.ok(!(await page.$eval('#modal-actions',el=>el.textContent)).includes('Sync VK'));
    await page.screenshot({path:'artifacts/playgama-smoke/'+name+'.png'});
    assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await page.close();
    console.log('PASS '+name+' Bridge mock, save restore, UI and isolation');
  }
}finally{await browser.close();await new Promise(r=>server.close(r));}
