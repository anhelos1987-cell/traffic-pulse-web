import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const source=await fs.readFile(new URL('./bridge-adapter.js',import.meta.url),'utf8');
async function fixture({failRead=false,failWrite=false,reward=true}={}){
  const events={},writes=[],messages=[],analytics=[],loading=[],document={hidden:false,addEventListener(){}};
  const context={setTimeout,clearTimeout,document};
  vm.createContext(context);vm.runInContext(source,context);
  const on=(event,callback)=>{events[event]=callback;};
  const sdk={
    initialize:async()=>{},
    setGameLoadingProgress:n=>loading.push(n),
    EVENT_NAME:{PAUSE_STATE_CHANGED:'pause',AUDIO_STATE_CHANGED:'audio',INTERSTITIAL_STATE_CHANGED:'interstitial',REWARDED_STATE_CHANGED:'rewarded'},
    platform:{language:'en',isAudioEnabled:false,on,sendMessage:(...args)=>messages.push(args)},
    storage:{get:async keys=>{if(failRead)throw Error('offline');return keys.map((_,i)=>i===0?'{"coins":50}':null);},set:async(keys,vals)=>{writes.push([Array.from(keys),Array.from(vals)]);if(failWrite)throw Error('offline');}},
    advertisement:{on,isRewardedSupported:reward,isInterstitialSupported:true,rewardedState:'closed',interstitialState:'closed',showRewarded(){},showInterstitial(){}},
    analytics:{send:(...args)=>analytics.push(args)}
  };
  const pg=context.TrafficPulsePlaygama;await pg.initialize(sdk);
  return {pg,events,writes,messages,analytics,loading,sdk,document};
}
test('batch storage restoration, changed keys and duplicate suppression',async()=>{
  const {pg,writes}=await fixture();assert.equal(pg.store.getItem('traffic_pulse_pg_save_v1'),'{"coins":50}');
  pg.store.setItem('traffic_pulse_pg_save_v1','{"coins":51}');
  pg.store.setItem('traffic_pulse_pb_live_v1','0');
  await pg.flush();assert.equal(writes.length,1);assert.equal(writes[0][0].length,2);
  pg.store.setItem('traffic_pulse_pg_save_v1','{"coins":51}');await pg.flush();assert.equal(writes.length,1);
});
test('failed cloud read never overwrites unknown profile',async()=>{
  const {pg,writes}=await fixture({failRead:true});pg.store.setItem('traffic_pulse_pg_save_v1','{}');assert.equal(await pg.flush(),false);assert.equal(writes.length,0);assert.equal(pg.status,'unavailable');
});
test('failed writes retain pending data and surface error',async()=>{
  const {pg,writes}=await fixture({failWrite:true});pg.store.setItem('traffic_pulse_pg_save_v1','{"coins":99}');assert.equal(await pg.flush(),false);assert.equal(pg.status,'retry');assert.equal(await pg.flush(),false);assert.equal(writes.length,2);
});
test('reward only on rewarded event, closed alone does not grant',async()=>{
  const {pg,events}=await fixture();let p=pg.showAd('rewarded','double_reward');events.rewarded('opened');events.rewarded('closed');assert.equal(await p,false);
  p=pg.showAd('rewarded','double_reward');events.rewarded('opened');events.rewarded('rewarded');events.rewarded('rewarded');assert.equal(await p,true);
});
test('unsupported reward, concurrent ad, failed interstitial',async()=>{
  const {pg,events}=await fixture({reward:false});assert.equal(await pg.showAd('rewarded'),false);
  const p=pg.showAd('interstitial','level_completed');assert.equal(await pg.showAd('interstitial'),false);events.interstitial('failed');assert.equal(await p,false);
});
test('host audio and pause, single game_ready',async()=>{
  const {pg,events,messages,loading}=await fixture();assert.equal(pg.state.audio,false);let paused;
  pg.callbacks.pause=v=>paused=v;events.pause(true);assert.equal(paused,true);assert.equal(await pg.showAd('interstitial'),false);
  events.pause(false);events.audio(true);assert.equal(pg.state.audio,true);
  pg.gameReady();pg.gameReady();assert.equal(messages.filter(x=>x[0]==='game_ready').length,1);assert.equal(loading.at(-1),100);
});
test('telemetry aggregates only active visible frames',async()=>{
  const {pg,analytics,document}=await fixture();for(let i=0;i<1000;i++)pg.frame(i*16.7,true);
  document.hidden=true;pg.frame(100000,true);document.hidden=false;
  for(let i=0;i<900;i++)pg.frame(100001+i*16.7,true);
  const data=analytics.find(x=>x[0]==='performance_sample')?.[1];assert.ok(data);assert.ok(data.fps_avg>59&&data.fps_avg<61);assert.ok(data.frame_time_max_ms<18);assert.equal(data.frames_over_1000ms,0);
});
