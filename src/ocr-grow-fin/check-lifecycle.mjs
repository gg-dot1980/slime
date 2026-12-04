import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const ui = await readFile(new URL('./ui.js', import.meta.url), 'utf8');

async function openRound() {
  const page = Object.fromEntries(
    ['game', 'edition', 'start', 'analysis', 'cover', 'status', 'metrics', 'action', 'readout']
      .map(id => [id, { hidden: false, textContent: '', addEventListener() {} }])
  );
  const select = page.edition;
  select.options = [];
  select.add = option => select.options.push(option);
  Object.defineProperty(select, 'length', { get: () => select.options.length });

  const game = {
    paused: false, ending: false, overlay: false,
    starts: 0, pauses: 0, decisions: 0, keys: new Set(),
    size: { textContent: '25' }, time: { textContent: '05:00' }, mix: { textContent: '' },
    title: { textContent: '吃得巧，活得久。' }
  };
  function nativeStartButton() {
    const listeners = [];
    return {
      textContent: '開始遊戲',
      addEventListener(type, callback, capture) {
        if (type === 'click' && capture) listeners.push(callback);
      },
      click() {
        let stopped = false;
        const event = { preventDefault() {}, stopImmediatePropagation() { stopped = true; } };
        for (const callback of listeners) {
          callback(event);
          if (stopped) return;
        }
        game.starts++;
      }
    };
  }
  game.start = nativeStartButton();
  page.start.click = () => { if (!page.start.disabled) page.start.onclick(); };
  game.pauseButton = { click() { game.pauses++; game.paused = true; } };
  const overlay = { querySelector: selector => selector === '#start' ? game.start : null };
  page.game.contentDocument = {
    getElementById: id => game[id] || null,
    contains: node => node === game.start,
    querySelector(selector) {
      switch (selector) {
        case 'canvas': return {};
        case '#pauseScreen.open': return game.paused ? {} : null;
        case '#gameEnding.visible': return game.ending ? {} : null;
        case '#overlay:not(.hidden)': return game.overlay ? overlay : null;
        default: return null;
      }
    }
  };
  page.game.contentWindow = {
    focus() {},
    KeyboardEvent: class {
      constructor(type, { key }) { this.type = type; this.key = key; }
    },
    dispatchEvent({ type, key }) {
      if (type === 'keydown') game.keys.add(key);
      if (type === 'keyup') game.keys.delete(key);
    }
  };
  let now = 0;
  let timerId = 0;
  const timers = new Map();
  vm.runInNewContext(ui, {
    document: { getElementById: id => page[id] },
    fetch: async () => ({ ok: true, json: async () => ({ versions: [{ version: 'v2.13' }] }) }),
    Option: class { constructor(label, value) { this.text = label; this.value = value; } },
    performance: { now: () => now },
    addEventListener() {},
    setTimeout(callback, delay) { timers.set(++timerId, { callback, delay }); return timerId; },
    clearTimeout: id => timers.delete(id),
    GrowFin: {
      reset() {}, hudSpeed: () => 100,
      readImage() {
        if (game.unreadable) throw Error('Frame temporarily unreadable');
        return { objects: [], map: {}, velocity: { x: 0, y: 0 } };
      },
      chooseRoute() {
        game.decisions++;
        return { x: 1, y: 0, reason: 'food-and-exploration' };
      }
    }
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(page.start.disabled, false, 'version manifest must enable start');
  page.start.onclick();
  assert.equal(page.game.src, '/v2.13');
  page.game.onload();
  assert.equal(game.starts, 1);
  assert.ok(game.keys.has('ArrowRight'));
  return {
    page, game, timers,
    loadFreshGame() {
      game.start = nativeStartButton();
      game.ending = false;
      game.overlay = false;
      game.time.textContent = '05:00';
      game.size.textContent = '25';
      page.game.onload();
    },
    tick(milliseconds = 100) {
      assert.equal(timers.size, 1, 'one control tick must be pending');
      const [[id, { callback, delay }]] = timers;
      assert.ok(delay < 1000, 'the pending timer must be the control tick');
      timers.delete(id);
      now += milliseconds;
      callback();
    }
  };
}

test('the controller keeps playing across the research cutoff and waits for a native result', async () => {
  const { page, game, tick } = await openRound();
  for (const [time, elapsed] of [['02:31', 149000], ['02:30', 1000], ['02:29', 1000], ['00:00', 149000]]) {
    game.time.textContent = time;
    const before = game.decisions;
    tick(elapsed);
    assert.equal(game.pauses, 0, 'controller paused the game at HUD time ' + time);
    assert.equal(game.decisions, before + 1, 'controller stopped at HUD time ' + time);
    assert.ok(game.keys.has('ArrowRight'));
    assert.equal(page.start.disabled, true);
    assert.equal(game.starts, 1);
  }
});

test('native pause releases the keys and native resume continues the same round', async () => {
  const { page, game, tick } = await openRound();
  const decisions = game.decisions;
  game.paused = true;
  tick();
  assert.equal(game.keys.size, 0);
  assert.equal(game.decisions, decisions);
  assert.equal(page.start.disabled, true);
  game.paused = false;
  tick();
  assert.equal(game.decisions, decisions + 1);
  assert.ok(game.keys.has('ArrowRight'));
  assert.equal(game.starts, 1);
});

test('a transient image error releases inputs and retries the same round', async () => {
  const { page, game, tick } = await openRound();
  const decisions = game.decisions;
  game.unreadable = true;
  tick();
  assert.equal(game.keys.size, 0);
  assert.equal(game.decisions, decisions);
  assert.equal(page.start.disabled, true);
  game.unreadable = false;
  tick();
  assert.equal(game.decisions, decisions + 1);
  assert.ok(game.keys.has('ArrowRight'));
  assert.equal(game.starts, 1);
});

const results = [
  ['成功過關！', '200', 'animation'],
  ['被大史萊姆吞掉了', '38', 'animation'],
  ['時間到！未達成目標', '173', '再玩一次'],
  ['You were eaten!', '38', 'Play again']
];
for (const [title, size, signal] of results) {
  test('native settlement releases all keys and leaves replay manual: ' + title, async () => {
    const { page, game, timers, tick } = await openRound();
    game.title.textContent = title;
    game.size.textContent = size;
    game.ending = signal === 'animation';
    game.overlay = !game.ending;
    game.start.textContent = game.ending ? '再玩一次' : signal;
    const decisions = game.decisions;
    tick();
    assert.equal(game.keys.size, 0);
    assert.equal(game.decisions, decisions);
    assert.equal(page.start.disabled, false);
    assert.equal(page.edition.disabled, false);
    assert.equal(page.cover.hidden, true, 'native result must remain visible in the frame');
    assert.ok([page.status.textContent, page.action.textContent].some(text => text.includes(title)));
    assert.equal(timers.size, 0, 'no automatic restart or polling after settlement');
    assert.equal(game.starts, 1);
    assert.equal(game.pauses, 0);
  });
}

test('a manual native replay launches a fresh controller-managed round', async () => {
  const { page, game, timers, tick, loadFreshGame } = await openRound();
  game.overlay = true;
  game.start.textContent = '再玩一次';
  game.title.textContent = '被大史萊姆吞掉了';
  tick();
  assert.equal(game.starts, 1);
  assert.equal(timers.size, 0);
  const decisions = game.decisions;
  game.start.click();
  assert.equal(game.starts, 1, 'old game must not start an unmanaged round');
  assert.equal(page.start.disabled, true, 'controller must own the new launch');
  loadFreshGame();
  assert.equal(game.starts, 2);
  assert.equal(game.decisions, decisions + 1);
  assert.ok(game.keys.has('ArrowRight'));
});
