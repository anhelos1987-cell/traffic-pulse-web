/* Playgama Bridge v2 platform boundary. No direct browser persistence. */
(function(root){
  'use strict';
  const keys=['traffic_pulse_pg_save_v1','traffic_pulse_challenge_traces_v1','traffic_pulse_pb_live_v1'];
  const values=new Map(),dirty=new Map();
  let api,loaded=false,writeAllowed=false,writing=null,timer=0,lastError=false,adAttempt=null,readySent=false;
  const callbacks={pause:()=>{},audio:()=>{}};
  const state={paused:false,audio:true};
  const known=k=>keys.includes(k);
  function schedule(){
    if(!writeAllowed||timer||writing||!dirty.size)return;
    timer=setTimeout(()=>{timer=0;void flush();},180);
  }
  const store={
    getItem:k=>values.get(k)??null,
    setItem(k,v){
      if(!known(k))return;
      v=String(v);
      if(values.get(k)===v)return;
      values.set(k,v);
      if(writeAllowed){dirty.set(k,v);schedule();}
    }
  };
  async function flush(){
    if(timer){clearTimeout(timer);timer=0;}
    if(writing)return writing;
    if(!writeAllowed)return false;
    if(!dirty.size)return true;
    const entries=[...dirty.entries()];
    writing=(async()=>{
      try{
        await api.storage.set(entries.map(x=>x[0]),entries.map(x=>x[1]));
        for(const [k,v] of entries)if(dirty.get(k)===v)dirty.delete(k);
        lastError=false;return true;
      }catch(_){lastError=true;return false;}
    })();
    const success=await writing;writing=null;
    if(success&&dirty.size)schedule();
    return success;
  }
  async function initialize(bridge){
    api=bridge;
    if(!api||typeof api.initialize!=='function')throw new Error('Playgama Bridge unavailable');
    await api.initialize();
    api.setGameLoadingProgress(5);
    state.audio=api.platform.isAudioEnabled!==false;
    api.platform.on(api.EVENT_NAME.PAUSE_STATE_CHANGED,v=>{state.paused=v===true;previousFrame=null;callbacks.pause(state.paused);});
    api.platform.on(api.EVENT_NAME.AUDIO_STATE_CHANGED,v=>{state.audio=v!==false;callbacks.audio(state.audio);});
    const ad=api.advertisement;
    ad.on(api.EVENT_NAME.INTERSTITIAL_STATE_CHANGED,s=>adState('interstitial',s));
    ad.on(api.EVENT_NAME.REWARDED_STATE_CHANGED,s=>adState('rewarded',s));
    try{
      const data=await api.storage.get(keys);
      if(!Array.isArray(data)||data.length!==keys.length)throw new Error('Unexpected storage response');
      for(let i=0;i<keys.length;i++){if(data[i]!=null)values.set(keys[i],typeof data[i]==='string'?data[i]:JSON.stringify(data[i]));}
      writeAllowed=true;lastError=false;
    }catch(_){
      // A failed read is not an empty profile. Never overwrite unknown remote progress.
      lastError=true;writeAllowed=false;
    }
    if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{previousFrame=null;});
    loaded=true;api.setGameLoadingProgress(20);
    return writeAllowed;
  }
  function finishAd(attempt,ok){
    if(adAttempt!==attempt)return;
    clearTimeout(attempt.timeout);clearTimeout(attempt.closeTimer);
    adAttempt=null;attempt.resolve(ok);
  }
  function adState(kind,s){
    const a=adAttempt;
    if(!a||a.kind!==kind)return;
    if(s==='opened')a.opened=true;
    if(s==='rewarded'&&kind==='rewarded'){a.rewarded=true;finishAd(a,true);}
    if(s==='failed')finishAd(a,false);
    if(s==='closed'){
      if(kind==='interstitial')finishAd(a,true);
      else if(!a.closeTimer)a.closeTimer=setTimeout(()=>finishAd(a,a.rewarded===true),300);
    }
  }
  function supported(kind){
    if(!loaded)return false;
    return kind==='rewarded'?api.advertisement.isRewardedSupported===true:api.advertisement.isInterstitialSupported===true;
  }
  function showAd(kind,placement){
    if(adAttempt||state.paused||!supported(kind))return Promise.resolve(false);
    const ad=api.advertisement;
    if(['loading','opened'].includes(ad.rewardedState)||['loading','opened'].includes(ad.interstitialState))return Promise.resolve(false);
    return new Promise(resolve=>{
      const a={kind,resolve,opened:false,rewarded:false,closeTimer:0,timeout:0};
      adAttempt=a;a.timeout=setTimeout(()=>finishAd(a,false),120000);
      try{
        const result=kind==='rewarded'?ad.showRewarded(placement):ad.showInterstitial(placement);
        if(result&&typeof result.catch==='function')result.catch(()=>finishAd(a,false));
      }catch(_){finishAd(a,false);}
    });
  }
  function message(name,data){try{api.platform.sendMessage(name,data);}catch(_){}}
  function event(name,data){try{api.analytics.send(name,data);}catch(_){}}
  function gameReady(){if(readySent)return;readySent=true;api.setGameLoadingProgress(100);message('game_ready');}
  let previousFrame=null,windowStart=0,activeMs=0,frames=[];
  function frame(ts,active){
    if(!active||document.hidden){previousFrame=null;return;}
    if(previousFrame===null){previousFrame=ts;if(!frames.length)windowStart=ts;return;}
    const dt=ts-previousFrame;previousFrame=ts;
    if(!(dt>0&&Number.isFinite(dt)))return;
    frames.push(dt);activeMs+=dt;
    if(activeMs<30000&&frames.length<3600)return;
    const sorted=frames.slice().sort((a,b)=>a-b),n=sorted.length;
    const quantile=q=>sorted[Math.min(n-1,Math.floor((n-1)*q))];
    const over=ms=>frames.reduce((a,v)=>a+Number(v>ms),0);
    event('performance_sample',{target_fps:60,window_ms:Math.round(ts-windowStart),active_ms:Math.round(activeMs),frame_count:n,fps_avg:1000*n/activeMs,fps_p10:1000/quantile(.9),frame_time_p50_ms:quantile(.5),frame_time_p95_ms:quantile(.95),frame_time_p99_ms:quantile(.99),frame_time_max_ms:sorted[n-1],frames_over_50ms:over(50),frames_over_100ms:over(100),frames_over_250ms:over(250),frames_over_500ms:over(500),frames_over_1000ms:over(1000),build_version:'M223-PG01'});
    frames=[];activeMs=0;windowStart=ts;
  }
  root.TrafficPulsePlaygama={initialize,store,flush,showAd,supported,gameReady,message,event,frame,state,callbacks,
    get language(){return api?.platform?.language||'en';},
    get status(){return !writeAllowed?'unavailable':lastError?'retry':dirty.size||writing?'saving':'saved';},
    get ready(){return loaded;},
    progress:p=>api.setGameLoadingProgress(p)};
})(globalThis);
