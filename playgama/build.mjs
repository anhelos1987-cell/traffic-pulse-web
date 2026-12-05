import fs from 'node:fs/promises';
import path from 'node:path';
import {Script} from 'node:vm';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.resolve(root,'dist-playgama');
function transformApp(s){
  const one=(a,b)=>{if(!s.includes(a)||s.indexOf(a)!==s.lastIndexOf(a))throw Error("Missing/ambiguous patch: "+a.slice(0,100));s=s.replace(a,b);};
  const section=(a,b,replacement)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);if(i<0||j<0)throw Error("Missing section: "+a);s=s.slice(0,i)+replacement+s.slice(j);};
  one("  'use strict';","  'use strict';\n  const PG=globalThis.TrafficPulsePlaygama;");
  one("const BUILD_VERSION = 'M223-VKGAMES-INTERACTIVE-TRAINING'","const BUILD_VERSION = 'M223-PG01'");
  one("const PLATFORM_TARGET = 'vkgames'; // VK Games / VK Mini Apps, not VK Play","const PLATFORM_TARGET = 'playgama';");
  one("const SAVE_KEY = 'traffic_pulse_vk_games_save_v1'","const SAVE_KEY = 'traffic_pulse_pg_save_v1'");
  one("const OLD_SAVE_KEYS = ['traffic_pulse_save_v3','traffic_pulse_save_v2','traffic_pulse_save_v1']","const OLD_SAVE_KEYS = []");
  s=s.replaceAll("localStorage","PG.store");
  s=s.replace(/try\{const k=\x27tp_rc_storage_probe\x27;PG\.store\.setItem\(k,\x271\x27\);PG\.store\.removeItem\(k\);e\.storage=\x27ok\x27;\}catch\(err\)\{e\.storage=\x27failed\x27;e\.storageError=String\(err\?\.name\|\|\x27storage error\x27\)\.slice\(0,80\);\}/,"e.storage=PG.status===\x27unavailable\x27?\x27failed\x27:\x27ok\x27;");
  section("  // VK Games: native VK Bridge","  // VK Games deliberately has no VK Play billing/backend transport.",`  const normalizePlatformLanguage=(raw)=>/^ru(?:[_-]|$)/i.test(String(raw||''))?'ru':'en';
  const platform={
    target:PLATFORM_TARGET,ready:false,booting:true,pausedByPlatform:PG.state.paused,hostAudioEnabled:PG.state.audio,browserPaused:Boolean(document.hidden),adPaused:false,adBusy:false,purchaseBusy:false,paymentPaused:false,gameplayActive:false,cloudReady:false,cloudDirty:false,cloudTimer:0,cloudFlushRequested:false,
    noteActiveGameplay(){},noteCampaignCompletion(){},noteRewardedExposure(){},
    async init(){
      platformLang=normalizePlatformLanguage(PG.language);
      applyResolvedLanguage();
      PG.callbacks.pause=v=>{this.pausedByPlatform=v;syncExternalPauseState();};
      PG.callbacks.audio=v=>{this.hostAudioEnabled=v;if(!v)AudioFx.suspend();else AudioFx.recoverAfterExternalResume();};
      this.ready=true;this.booting=false;this.cloudReady=PG.status!=='unavailable';
      YandexAudit.state.sdk='playgama-bridge-ready';YandexAudit.state.lang=lang;
      startApp();PG.gameReady();if(PG.status==='unavailable')toast(vkCloudStatusText());
    },
    async recoverCloudAfterReconnect(){return PG.flush();},
    queueCloudSave(){return PG.flush();},
    async flushCloud(){return PG.flush();},
    leaderboardStarsScore(){return safeInt(save?.totalStars,0,999999,0);},leaderboardMasteryScore(){return encodeLeaderboardScore(save);},leaderboardAuthorized(){return false;},leaderboardSupported(){return false;},queueLeaderboardSync(){return false;},async submitLeaderboardScores(){return false;},async getLeaderboardEntries(){return{supported:false,authorized:false,entries:[],userRank:0,error:'unsupported',mode:'mastery'};},async authorizeForLeaderboard(){return false;},
    now(){return Date.now();},
    gameplayStart(){if(this.gameplayActive)return;this.gameplayActive=true;},
    gameplayStop(){if(!this.gameplayActive)return;this.gameplayActive=false;},
    shouldRequestFullscreen(){return Game.level>3&&PG.supported('interstitial');},
    async showFullscreen(){return this.requestAd('interstitial','level_completed');},
    async showRewarded(placement='double_reward'){return this.requestAd('rewarded',placement);},
    async requestAd(kind,placement){
      if(this.adBusy||!PG.supported(kind))return false;
      this.adBusy=true;this.adPaused=true;syncExternalPauseState();
      try{return await PG.showAd(kind,placement);}finally{this.adPaused=false;this.adBusy=false;syncExternalPauseState();}
    },
    async showBanner(){return false;},async hideBanner(){return false;}
  };

`);
  section("  function vkCloudStatusText(){","  const EMBEDDED_AUDIO_SAMPLES",`  function vkCloudStatusText(){
    const states={saved:['Прогресс сохранён','Progress saved'],saving:['Сохраняем прогресс…','Saving progress…'],retry:['Не удалось сохранить. Повтори синхронизацию.','Save failed. Try syncing again.'],unavailable:['Сохранение недоступно. Прогресс этой сессии может быть потерян.','Saving is unavailable. Progress this session may be lost.']};
    return states[PG.status][lang==='ru'?0:1];
  }
  cloudSaveHook=null;
  function persistCheckpoint(){persist();void PG.flush();}
  const VKPurchases=Object.freeze({busy:false,enabled:false,hasAllMaps:()=>false});
  
`);
  section("  function showVkDataPanel(","  function showDeveloperInfo(","");
  section("  function appendMapsPurchase(","  function showCampaignMap(","  function appendMapsPurchase(){}\n");
  one("{text:lang==='ru'?'☁ Синхронизировать VK':'☁ Sync VK',fn:async()=>{await VKGames.sync();toast(vkCloudStatusText());}},{text:lang==='ru'?'🔐 Данные игры':'🔐 Game data',fn:()=>showVkDataPanel('pause')},","{text:lang==='ru'?'☁ Синхронизировать':'☁ Sync progress',fn:async()=>{await PG.flush();toast(vkCloudStatusText());}},");
  s=s.replaceAll("VKGames.sync()","PG.flush()");
  one("  window.addEventListener('resize',()=>{if(platform.ready)void VKGames.showAdaptiveBanner();},{passive:true});","");
  one("playbackBlocked(){return Boolean(platform.pausedByPlatform","playbackBlocked(){return Boolean(!platform.hostAudioEnabled||platform.pausedByPlatform");
  one("action.append(buy,ad);","action.append(buy);if(PG.supported('rewarded'))action.append(ad);");
  one("if(rewardedBonus>0&&!Game.rewardedWinClaimed)","if(PG.supported('rewarded')&&rewardedBonus>0&&!Game.rewardedWinClaimed)");
  one("adDoubleCoins:'🎬 Получить ещё'","adDoubleCoins:'🎬 Смотреть рекламу'");
  one("adDoubleCoins:'🎬 Get extra'","adDoubleCoins:'🎬 Watch ad'");
  one("const rewarded=await platform.showRewarded();if(!rewarded){toast(T.adUnavailable);return false;}\n    if(ownedStyleIds().includes(id))","const rewarded=await platform.showRewarded('unlock_car');if(!rewarded){toast(T.adUnavailable);return false;}\n    if(ownedStyleIds().includes(id))");
  one("if(e.key==='Escape'){if(Game.userPaused)Game.resume();else if(!overlayVisible())Game.pause();return;}","if(platform.adBusy||e.key==='Escape')return;");
  one("b.onclick=()=>it.fn?.(b);","b.onclick=()=>{if(!platform.adBusy&&!platform.pausedByPlatform)it.fn?.(b);};");
  one("const rawDt=Math.max(0,Math.min(.25,(ts-(this.lastTs||ts))/1000)); this.lastTs=ts;\n      const active=this.state==='playing'&&!this.externalPaused&&!this.userPaused;","const rawDt=Math.max(0,Math.min(.25,(ts-(this.lastTs||ts))/1000)); this.lastTs=ts;\n      const active=this.state==='playing'&&!this.externalPaused&&!this.userPaused;\n      PG.frame(ts,active);");
  one("if(this.mode==='campaign')persist();","if(this.mode==='campaign')PG.message('level_started',{world:'campaign',level:String(Math.min(1000000,this.level))});");
  one("lesson.stage='complete';save.trainingCompleted=true;","lesson.stage='complete';save.trainingCompleted=true;PG.event('tutorial_completed');");
  one("this.state='failed'; const crashAudio","this.state='failed'; if(this.mode==='campaign')PG.message('level_failed',{world:'campaign',level:String(this.level)}); const crashAudio");
  one("this.state='won'; platform.gameplayStop(); AudioFx.win();","this.state='won'; if(this.mode==='campaign')PG.message('level_completed',{world:'campaign',level:String(this.level)}); platform.gameplayStop(); AudioFx.win();");
  one("save.sessions=(save.sessions||0)+1;persist();Game.startLevel","save.sessions=(save.sessions||0)+1;Game.startLevel");
  one("  applyLanguage(); void platform.init();","  applyResolvedLanguage(); void platform.init();");
  if(/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|VKGames\./.test(s))throw Error("Forbidden storage / VK runtime reference");
  return s;
}
function transformHTML(s){
  const a=s.indexOf("<main id=\"app\""),b=s.indexOf("<script src=\"vkbridge.min.js");
  if(a<0||b<a)throw Error("unexpected index markup");
  const body=s.slice(a,b).trim().replace(' aria-keyshortcuts="Escape"','');
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover,user-scalable=no">
<meta name="theme-color" content="#0b1324">
<title>Traffic Pulse</title>
<script src="https://bridge.playgama.com/v2/stable/playgama-bridge.js"></script>
</head><body>
<template id="game-template">
${body}
</template>
<script src="bridge-adapter.js"></script>
<script src="loader.js"></script>
</body></html>\n`;
}
await fs.rm(out,{recursive:true,force:true});
await fs.mkdir(out,{recursive:true});
const app=transformApp(await fs.readFile(path.join(root,'app.js'),'utf8'));
new Script(app,{filename:'app.js'});
await fs.writeFile(path.join(out,'app.js'),app);
await fs.writeFile(path.join(out,'index.html'),transformHTML(await fs.readFile(path.join(root,'index.html'),'utf8')));
for(const name of ['style.css','progress-core.js','campaign-access.js','player-guidance-core.js'])await fs.copyFile(path.join(root,name),path.join(out,name));
for(const name of ['bridge-adapter.js','loader.js','playgama-bridge-config.json'])await fs.copyFile(path.join(root,'playgama',name),path.join(out,name));
for(const name of await fs.readdir(out))if(name.endsWith('.js'))new Script(await fs.readFile(path.join(out,name),'utf8'),{filename:name});
console.log('Playgama package assembled; JS syntax PASS. Runtime and platform QA still required.');
