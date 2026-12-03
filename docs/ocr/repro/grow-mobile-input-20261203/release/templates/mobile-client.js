(() => {
  const el = id => document.getElementById(id);
  const iframe = el('game'), selector = el('gameChoice'), start = el('go'), stop = el('stop');
  const status = el('status'), normalized = document.createElement('canvas');
  normalized.width = 384; normalized.height = 467;
  let doc = null, decide = null, timer = null, generation = 0;
  let lastBiteNode, action, lastInput = {x: 0, y: 0, boost: false}, stale = 0;
  const held = new Set();
  const edition = () => selector.value.slice(1);
  const bridge = () => doc?.defaultView.__growTouchBridge;
  window.ocrLabStatus = () => ({
    active: !!decide, held: [...held], strategy: '@@RELEASE@@', version: doc && edition(), action,
    input: bridge()?.analog ? 'browser-touch' : 'page-pointer',
    command: {...lastInput}
  });
  function resize() {
    const scale = Math.min(1, el('viewport').clientWidth / 384);
    iframe.style.transform = 'scale(' + scale + ')';
    el('viewport').style.height = (467 * scale) + 'px';
  }
  new ResizeObserver(resize).observe(el('viewport'));
  resize();

  // The page can move both on-screen controls on its own. Only the external
  // Chromium driver can deliver trusted platform touch events.
  function pointer(name, type, x, y) {
    const control = doc.getElementById(name), r = control.getBoundingClientRect();
    if (!r.width || !r.height) throw Error('找不到遊戲控制鈕 ' + name);
    const radius = Math.min(r.width, r.height) * .36;
    const event = new doc.defaultView.PointerEvent(type, {
      bubbles: true, cancelable: true, pointerType: 'touch', pointerId: name === 'joy' ? 101 : 102,
      isPrimary: name === 'joy', buttons: type === 'pointerup' ? 0 : 1,
      clientX: r.left + r.width/2 + x * radius, clientY: r.top + r.height/2 + y * radius
    });
    if (name !== 'joy' || type !== 'pointerdown') { control.dispatchEvent(event); return; }
    // The browser has no native pointer ID for this synchronous synthetic press.
    const descriptor = Object.getOwnPropertyDescriptor(control, 'setPointerCapture');
    try {
      Object.defineProperty(control, 'setPointerCapture', {configurable: true, value: undefined});
      control.dispatchEvent(event);
    } finally {
      if (descriptor) Object.defineProperty(control, 'setPointerCapture', descriptor);
      else delete control.setPointerCapture;
    }
  }
  function output(x, y, boost, deadline) {
    const n = Math.hypot(x, y);
    if (!Number.isFinite(n)) throw Error('搖桿方向無效');
    x = n ? x/n : 0; y = n ? y/n : 0;
    lastInput = {x, y, boost: !!boost};
    if (bridge()?.analog) { bridge().analog(x, y, !!boost, deadline === null ? null : performance.timeOrigin + deadline); return; }
    for (const name of ['joy', 'boost']) {
      const down = name === 'joy' ? n > 0 : !!boost;
      if (!down && held.delete(name)) pointer(name, 'pointerup', 0, 0);
      if (!down) continue;
      if (!held.has(name)) {
        pointer(name, 'pointerdown', name === 'joy' ? x : 0, name === 'joy' ? y : 0);
        held.add(name);
      } else if (name === 'joy') pointer(name, 'pointermove', x, y);
    }
  }
  const pursuit = createPursuitGuard(() => performance.now(), setTimeout, clearTimeout, output);
  function halt(message, pause) {
    generation++; clearTimeout(timer);
    if (doc) pursuit.release();
    decide = null; action = null;
    if (pause && doc && !doc.querySelector('#pauseScreen.open') && !doc.getElementById('pauseButton').disabled)
      doc.getElementById('pauseButton').click();
    start.disabled = !doc; stop.disabled = true; selector.disabled = false;
    status.textContent = message;
  }
  function tick(token) {
    if (!decide || generation !== token) return;
    try {
      if (doc.querySelector('#gameEnding.visible') || doc.getElementById('pauseButton').disabled) {
        halt('本局已結束', false); return;
      }
      if (doc.querySelector('#pauseScreen.open')) { halt('已暫停', false); return; }
      pursuit.beforeDecision();
      const begin = performance.now(), world = doc.getElementById('world');
      let source = world;
      if (world.width !== 384 || world.height !== 467) {
        normalized.getContext('2d').drawImage(world, 0, 0, 384, 467);
        source = normalized;
      }
      const toast = doc.getElementById('toast'), node = toast.firstChild;
      const bite = toast.classList.contains('show') && /^(?:吞下|Ate )/.test(toast.textContent);
      const size = Number(doc.getElementById('size').textContent);
      const d = decide(source, size, doc.getElementById('mix').textContent, bite, bite && node !== lastBiteNode, begin);
      lastBiteNode = node;
      const age = performance.now() - begin;
      if (age > 200) {
        pursuit.release(); stale++;
        if (stale >= 3 || age > 1000) { halt('連續辨識逾時，已暫停', true); return; }
        decide = createController(edition()); lastBiteNode = null;
      } else {
        stale = 0;
        pursuit.submit(d);
        action = d.action; status.textContent = edition() + ' · 體型 ' + size + ' · ' + doc.getElementById('time').textContent;
      }
      timer = setTimeout(() => tick(token), Math.max(0, 100 - (performance.now() - begin)));
    } catch(e) { halt('已停止 · ' + e.message, true); }
  }
  start.onclick = () => {
    if (!doc || decide || doc.querySelector('#gameEnding.visible')) return;
    if (doc.querySelector('#pauseScreen.open')) doc.getElementById('resumeButton').click();
    else if (doc.getElementById('pauseButton').disabled) doc.getElementById('start').click();
    decide = createController(edition()); lastBiteNode = null; stale = 0;
    start.disabled = true; stop.disabled = false; selector.disabled = true;
    const token = ++generation;
    timer = setTimeout(() => tick(token), 80);
  };
  stop.onclick = () => halt('已暫停', true);
  document.addEventListener('visibilitychange', () => { if (document.hidden && decide) halt('已暫停', true); });
  addEventListener('pagehide', () => { if (decide) halt('已停止', true); });
  function loadGame() {
    halt('正在載入 ' + edition(), true);
    doc = null; start.disabled = true;
    const selected = edition(), repoFile = selected === 'v2.13' ? 'game-v2.13.html' : 'game.html';
    const source = new URL('../../../../../src/' + repoFile, location.href).pathname;
    const paths = location.pathname.includes('/docs/ocr/repro/') ? [source, '/' + selected] : ['/' + selected, source];
    function next() {
      if (!paths.length) { status.textContent = '無法載入原版 ' + selected; return; }
      iframe.onload = () => {
        try {
          const candidate = iframe.contentDocument;
          if (candidate?.querySelector('.eyebrow')?.textContent.match(/v\d+\.\d+/)?.[0] !== selected ||
              !candidate.querySelector('#joy') || !candidate.querySelector('#boost') || !candidate.querySelector('#world')) { next(); return; }
          doc = candidate; start.disabled = false; status.textContent = selected + ' 已就緒';
        } catch { next(); }
      };
      const path = paths.shift();
      // Only the hosted OCR routes have the practice response. The game remains
      // byte-identical. The response's CSP blocks the online leaderboard.
      const inHostedOCR = /^\/(ocr4|ocr-all|ocr-gui-design)(?:\/|$)/.test(location.pathname);
      iframe.src = inHostedOCR && path === '/' + selected ? path + '?ocr-practice=1' : path;
    }
    next();
  }
  if (new URLSearchParams(location.search).get('game') === 'v2.13') selector.value = '/v2.13';
  selector.onchange = loadGame;
  loadGame();
})();
