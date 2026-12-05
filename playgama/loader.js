(async function(){
  const pg=globalThis.TrafficPulsePlaygama;
  const loadScript=src=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(new Error('Cannot load '+src));document.body.append(s);});
  const loadStyle=()=>new Promise((resolve,reject)=>{const l=document.createElement('link');l.rel='stylesheet';l.href='style.css';l.onload=resolve;l.onerror=reject;document.head.append(l);});
  try{
    await pg.initialize(globalThis.bridge);
    await loadStyle();
    document.body.append(document.getElementById('game-template').content.cloneNode(true));
    for(const [i,src] of ['progress-core.js','campaign-access.js','player-guidance-core.js','app.js'].entries()){
      pg.progress(35+i*15);await loadScript(src);
    }
  }catch(_){
    const note=document.createElement('p');note.textContent='Unable to start the game. Please reload. / Не удалось запустить игру. Обновите страницу.';
    const retry=document.createElement('button');retry.type='button';retry.textContent='Reload / Обновить';retry.onclick=()=>location.reload();
    document.body.replaceChildren(note,retry);
  }
})();
