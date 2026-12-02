// Test-only shared virtual clock for deterministic controller runs (DET=1 in scripts/ocr-claude-batch.mjs).
// Installed as an init script in every frame. The top window owns one clock; same-origin child frames (the game
// iframe) delegate their timers, rAF, performance.now and Date.now to it, so the controller (top) and the game (child)
// see one timeline and their callbacks run in a fixed order (due time, then registration order).
// Modes: auto (before the run starts; a real 16 ms pump advances virtual time, but the game frame's
// animation frames wait (pages load; the game draws and simulates no frames, whatever the load time) and manual
// (the batch runner advances time with window.__vc.run(ms)). Never read by the controller or the game.
(() => {
  const W = window;
  let top = null;
  try { top = W.top; if (top !== W) void top.document; } catch (e) { top = null; }
  if (!top) return;
  if (top === W) {
    const real = {setTimeout: W.setTimeout.bind(W), setInterval: W.setInterval.bind(W), now: performance.now.bind(performance), dateNow: Date.now};
    const q = [];
    let seq = 0, t = 0, auto = true, base = 0, k = 1, nextFrame = 1000 / 60;
    const FR = 1000 / 60;
    const epoch = 1767225600000; // fixed Date origin (2026-01-01T00:00:00Z)
    const push = e => { e.seq = ++seq; q.push(e); return e.seq; };
    const vc = {
      now: () => t,
      dateNow: () => epoch + Math.floor(t),
      timeout(fn, ms, args, every) { return push({at: t + Math.max(0, Number(ms) || 0), fn, args, every: every ? Math.max(1, Number(ms) || 0) : 0}); },
      raf(fn, child) { return push({at: nextFrame, fn, raf: true, child: !!child}); },
      clear(id) { const i = q.findIndex(e => e.seq === id); if (i >= 0) q.splice(i, 1); },
      // Run every callback due within ms, in time order; one rAF batch per 1/60 s frame.
      run(ms) {
        const end = t + ms;
        for (;;) {
          let best = -1;
          for (let i = 0; i < q.length; i++) if (q[i].at <= end && !(auto && q[i].child) && (best < 0 || q[i].at < q[best].at || (q[i].at === q[best].at && q[i].seq < q[best].seq))) best = i;
          if (best < 0) break;
          const e = q[best];
          t = Math.max(t, e.at);
          if (e.raf) {
            const batch = q.filter(x => x.raf && x.at <= t && !(auto && x.child));
            for (const x of batch) q.splice(q.indexOf(x), 1);
            k = Math.floor((t - base) / FR + 1e-9) + 1; nextFrame = base + k * FR;
            for (const x of batch) { try { x.fn(t); } catch (err) { console.error(err); } }
            continue;
          }
          q.splice(best, 1);
          if (e.every) { e.at = t + e.every; q.push(e); }
          try { typeof e.fn === 'function' ? e.fn(...(e.args || [])) : (0, eval)(String(e.fn)); } catch (err) { console.error(err); }
        }
        t = end;
        if (nextFrame <= t) { k = Math.floor((t - base) / FR + 1e-9) + 1; nextFrame = base + k * FR; }
      },
      // Switch to manual at a fixed virtual time, so every run's game timeline has the same absolute timestamps.
      manual() { auto = false; const old = t; t = base = 1e5; k = 1; nextFrame = base + FR; for (const e of q) e.at = e.raf ? nextFrame : t + Math.max(0, e.at - old); },
      get auto() { return auto; },
      real
    };
    W.__vc = vc;
    real.setInterval(() => { if (auto) vc.run(16); }, 16);
  }
  const vc = () => top.__vc;
  if (!vc()) return;
  W.setTimeout = (fn, ms, ...args) => vc().timeout(fn, ms, args, false);
  W.setInterval = (fn, ms, ...args) => vc().timeout(fn, ms, args, true);
  W.clearTimeout = W.clearInterval = id => vc().clear(id);
  W.requestAnimationFrame = fn => vc().raf(fn, W !== top);
  W.cancelAnimationFrame = id => vc().clear(id);
  performance.now = () => vc().now();
  Date.now = () => vc().dateNow();
})();
