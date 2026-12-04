(() => {
  const el = id => document.getElementById(id);
  const frame = el('game'), selector = el('edition'), start = el('start');
  let storage;
  try { storage = globalThis.localStorage; } catch { /* Storage can be disabled in the browser. */ }
  const history = ClaudeFinHistory.create(document,storage);
  const pressed = new Set();
  let active = false, ticker, deadline, session = 0;
  const reasons = {escape:'避開威脅','intercept-growth':'攔截可吞食的獵物','scout-visible-dot':'接近小地圖白點','cap200-finish':'免疫後收尾','food-and-exploration':'覓食與探索'};
  function input(type, key) {
    const w = frame.contentWindow;
    w.dispatchEvent(new w.KeyboardEvent(type,{key,bubbles:true,cancelable:true}));
  }
  function steer(d) {
    const next = new Set();
    if (d && (d.x || d.y)) {
      next.add(' ');
      if (Math.abs(d.x)>.25) next.add(d.x>0?'ArrowRight':'ArrowLeft');
      if (Math.abs(d.y)>.25) next.add(d.y>0?'ArrowDown':'ArrowUp');
    }
    for (const k of pressed) if (!next.has(k)) {input('keyup',k);pressed.delete(k);}
    for (const k of next) if (!pressed.has(k)) {input('keydown',k);pressed.add(k);}
  }
  function finish(message, showNativeResult = false) {
    clearTimeout(ticker); clearTimeout(deadline); active=false; session++; steer(null);
    selector.disabled=false; start.disabled=false; start.textContent='再開單局';
    el('cover').hidden=showNativeResult; el('status').textContent=message;
    el('action').textContent=message;
  }
  function recordResult(doc, title, hudSize) {
    const description=doc.getElementById('description');
    const fields=description?.querySelectorAll('b');
    const finalSize=description?.textContent?.match(/(?:最終體型|Final size:)\s*(\d+)\s*[／/]\s*200/i);
    let size=hudSize>0 ? '最後畫面 '+hudSize : null;
    if(finalSize) size=finalSize[1];
    else if(/成功過關|You win/i.test(title)) size='≥200';
    history.settle({title, size, elapsed:fields?.[0]?.textContent.trim()||null,
      eaten:fields?.[1]?.textContent.trim()||null});
  }
  function tick(token) {
    if (!active || token!==session) return;
    const now=performance.now();
    let clock=null, size=null, action='重新辨識畫面', heading=null, threats=null;
    try {
      const doc=frame.contentDocument;
      size=Number(doc.getElementById('size')?.textContent)||null;
      if (doc.querySelector('#gameEnding.visible') || doc.querySelector('#overlay:not(.hidden)')?.querySelector('#start')?.textContent.match(/再玩|again/i)) {
        const title=doc.getElementById('title').textContent.trim();
        finish(size>0 ? title+' · 體型 '+size : title, true);
        recordResult(doc,title,size);
        return;
      }
      clock=doc.getElementById('time')?.textContent.trim()||null;
      if (doc.querySelector('#pauseScreen.open')) {
        steer(null); el('action').textContent='遊戲已暫停';
        action=el('action').textContent;
      } else if (size>0) {
        const d=ClaudeFin.step({canvas:doc.querySelector('canvas'),hud:size,mixText:doc.getElementById('mix')?.textContent||'',doc,now,moving:pressed.size>0});
        const stats=globalThis.claudeFinStats; stats.decisions++; if(!d)stats.unread++; else if(d.discard)stats.discards++; else if(d.mapStatus==='lost')stats.lost++;
        if (!d||d.discard||d.mapStatus==='lost') {steer(null);el('action').textContent=d?.discard?'本次決策逾時，重讀畫面':'重新辨識畫面';action=el('action').textContent;}
        else {
          steer(d);el('action').textContent=d.escaping?reasons.escape:(reasons[d.reason]||'選擇安全路線');
          action=el('action').textContent;
          heading=pressed.size ? d.name : null;
          threats=d.threats ?? null;
        }
        el('metrics').textContent=(d?.name||'')+'　體型 '+size+'　威脅 '+(d?.threats||0);
      } else {
        steer(null);
      }
    } catch {
      steer(null);
      el('action').textContent='重新辨識畫面';
    }
    history.decision({clock,action,direction:heading,size,threats});
    ticker=setTimeout(()=>tick(token),Math.max(0,100-(performance.now()-now)));
  }
  start.onclick=()=>{
    if (active) return;
    const token=++session;
    active=true; start.disabled=true; selector.disabled=true; el('cover').hidden=false;
    el('status').textContent='載入原版遊戲…';el('metrics').textContent='';
    ClaudeFin.reset(selector.value);
    globalThis.claudeFinStats={decisions:0,discards:0,unread:0,lost:0};
    frame.onload=()=>{
      if(token!==session || !active) return;
      const button=frame.contentDocument?.getElementById('start');
      if(!button){finish('找不到遊戲入口');return;}
      clearTimeout(deadline);frame.contentWindow.focus();
      // A phone may default to tilt control; switch the game to its on-screen joystick so tilt does not add input.
      [...frame.contentDocument.querySelectorAll('button')].find(b=>b.getClientRects().length&&/^(改用螢幕搖桿|Use joystick)$/i.test(b.textContent.trim()))?.click();
      button.click();
      history.begin(selector.value);
      // Route a manual replay on the native results screen through the controller, too.
      button.addEventListener('click',event=>{
        if(active || !frame.contentDocument?.contains(button))return;
        event.preventDefault();
        event.stopImmediatePropagation();
        start.click();
      },true);
      el('cover').hidden=true;tick(token);
    };
    deadline=setTimeout(()=>{if(token===session)finish('載入逾時，請重新開局');},20000);
    frame.src='/'+selector.value;
  };
  // Keep the native game focused when a pointer toggles the analysis panel.
  el('analysis').addEventListener('mousedown',e=>e.preventDefault());
  el('analysis').onchange=()=>{el('readout').hidden=!el('analysis').checked;};
  addEventListener('pagehide',()=>{active=false;session++;clearTimeout(ticker);clearTimeout(deadline);steer(null);history.flush();});
  async function initialize() {
    try {
      const response=await fetch('/api/versions');
      if(!response.ok) throw Error();
      const manifest=await response.json();
      for(const {version} of manifest.versions) if(/^v\d+\.\d+$/.test(version))selector.add(new Option(version,version));
      if(!selector.length)throw Error();
      selector.value=[...selector.options].some(o=>o.value==='v2.13')?'v2.13':selector.options[0].value;
      start.disabled=false;el('status').textContent='準備開始';
    } catch {el('status').textContent='版本清單載入失敗，請重新整理';}
  }
  initialize();
})();
