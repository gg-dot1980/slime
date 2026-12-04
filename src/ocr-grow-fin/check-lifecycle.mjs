import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const ui = await readFile(new URL('./ui.js', import.meta.url), 'utf8');
const historySource = await readFile(new URL('./history.js', import.meta.url), 'utf8');
const template = await readFile(new URL('./template.html', import.meta.url), 'utf8');

class Element {
  constructor() {
    this.children = [];
    this.hidden = false;
    this.dataset = {};
    this.listeners = new Map();
  }
  get textContent() {
    return this.children.map(child => typeof child === 'string' ? child : child.textContent).join('');
  }
  set textContent(text) { this.replaceChildren(String(text)); }
  replaceChildren(...children) { this.children = children; }
  append(...children) { this.children.push(...children); }
  appendChild(child) { this.append(child); return child; }
  addEventListener(type, callback) { this.listeners.set(type, callback); }
  click() {
    if (this.disabled) return;
    this.onclick?.();
    this.listeners.get('click')?.();
  }
}

function browserStorage() {
  const data = new Map();
  return {
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
    key(index) { return Array.from(data.keys())[index] ?? null; },
    get length() { return data.size; }
  };
}

async function openRound({ storage = browserStorage(), startRound = true } = {}) {
  const page = Object.fromEntries(
    Array.from(template.matchAll(/\bid="([^"]+)"/g), ([, id]) => [id, new Element()])
  );
  const select = page.edition;
  select.options = [];
  select.add = option => select.options.push(option);
  Object.defineProperty(select, 'length', { get: () => select.options.length });

  const game = {
    paused: false, ending: false, overlay: false,
    starts: 0, pauses: 0, decisions: 0, keys: new Set(),
    size: { textContent: '25' }, time: { textContent: '05:00' }, mix: { textContent: '' },
    eaten: { textContent: '0' },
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
  const windowListeners = new Map();
  const context = {
    document: { getElementById: id => page[id], createElement: () => new Element() },
    localStorage: storage,
    fetch: async () => ({ ok: true, json: async () => ({ versions: [{ version: 'v2.13' }, { version: 'v2.22' }] }) }),
    Option: class { constructor(label, value) { this.text = label; this.value = value; } },
    performance: { now: () => now },
    addEventListener(type, callback) { windowListeners.set(type, callback); },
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
        return { x: 1, y: 0, name: '右', threats: 0, reason: game.reason || 'food-and-exploration' };
      }
    }
  };
  context.window = context;
  vm.runInNewContext(historySource + '\n' + ui, context);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(page.start.disabled, false, 'version manifest must enable start');
  if (startRound) {
    page.start.onclick();
    assert.equal(page.game.src, '/v2.13');
    page.game.onload();
    assert.equal(game.starts, 1);
    assert.ok(game.keys.has('ArrowRight'));
  }
  return {
    page, game, timers, storage,
    hidePage() { windowListeners.get('pagehide')?.({ persisted: false }); },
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

function tableRows(page, id) {
  return page[id].children.map(row => row.children.map(cell => cell.textContent));
}

function nativeDescription(textContent, elapsed, eaten) {
  return {
    textContent,
    querySelectorAll(selector) {
      return selector === 'b' ? [elapsed, eaten].map(value => ({ textContent: value })) : [];
    }
  };
}

test('history separates runs, collapses repeated decisions, and retains a native result after reload', async () => {
  const { page, game, storage, timers, tick, hidePage, loadFreshGame } = await openRound();
  const decisions = () => tableRows(page, 'fin-decisions');
  const results = () => tableRows(page, 'fin-results');
  const [initialDecision] = decisions();
  assert.equal(decisions().length, 1);
  assert.equal(initialDecision[1], 'v2.13');
  assert.equal(initialDecision[4], '右');
  assert.equal(initialDecision[6], '0');
  assert.equal(results().length, 0);

  game.time.textContent = '04:59';
  for (let i = 0; i < 10; i++) tick();
  assert.equal(decisions().length, 1, 'identical control ticks must share a decision row');

  game.paused = true;
  tick();
  const rowsAtPause = decisions().length;
  for (let i = 0; i < 10; i++) tick();
  assert.equal(decisions().length, rowsAtPause, 'holding a pause must not add rows');
  game.paused = false;
  game.reason = 'escape';
  tick();
  assert.ok(decisions().length > rowsAtPause, 'a changed decision must be visible');

  // The native result contains the play time and eaten count in its first two bold elements.
  game.title.textContent = '被大史萊姆吞掉了';
  game.size.textContent = '37';
  game.eaten.textContent = '7';
  game.description = nativeDescription('你被更大的史萊姆吞掉了。遊玩時間 1:13 · 吞食 7 個。', '1:13', '7');
  game.ending = true;
  const oldCallback = [...timers.values()][0].callback;
  tick();
  game.ending = false;
  game.start.textContent = '再玩一次';
  game.overlay = true;
  oldCallback();
  const [result] = results();
  assert.equal(results().length, 1, 'the animation and the later replay overlay represent one result');
  assert.equal(result[1], 'v2.13');
  assert.match(result[2], /吞/);
  assert.match(result[3], /1:13/);
  assert.match(result[4], /37/);
  assert.match(result[5], /7/);
  const firstRunRows = decisions();
  assert.ok(firstRunRows.some(row => Number(row[7]) >= 11), 'the collapsed row must retain its tick count');

  page.edition.value = 'v2.22';
  game.start.click();
  loadFreshGame();
  const secondRunRows = decisions().filter(row => row[1] === 'v2.22');
  assert.equal(secondRunRows.length, 1, 'the first decision of the next run gets a separate row');
  assert.equal(secondRunRows[0][7], '1');
  assert.deepEqual(decisions().filter(row => row[1] === 'v2.13'), firstRunRows);
  assert.equal(results().length, 1, 'an active game is not a settlement');

  hidePage();
  const reload = await openRound({ storage, startRound: false });
  assert.equal(reload.game.starts, 0);
  assert.deepEqual(tableRows(reload.page, 'fin-results'), [result], 'an interrupted run has no native result');
  assert.deepEqual(tableRows(reload.page, 'fin-decisions'), decisions(), 'history survives reloading');
});

for (const [title, description] of [
  ['時間到！未達成目標', '5 分鐘倒數結束，最終體型 173／200。遊玩時間 5:00 · 吞食 31 個。'],
  ["Time's up!", 'Time is up. Final size: 173/200. Play time 5:00 · Eaten 31']
]) {
  test('two native results survive reload and use settlement data: ' + title, async () => {
    const { page, game, storage, tick, loadFreshGame, hidePage } = await openRound();
    game.title.textContent = title;
    game.description = nativeDescription(description, '5:00', '31');
    game.size.textContent = '168'; // HUD has not painted the final change.
    game.eaten.textContent = '29';
    game.ending = true;
    tick();
    page.edition.value = 'v2.22';
    page.start.click();
    loadFreshGame();
    game.title.textContent = 'You win!';
    game.description = nativeDescription('You reached size 200 and survived! Play time 2:52 · Eaten 40', '2:52', '40');
    game.size.textContent = '196';
    game.ending = true;
    tick();
    const rows = tableRows(page, 'fin-results');
    assert.equal(rows.length, 2);
    const timeout = rows.find(row => row[1] === 'v2.13');
    assert.deepEqual(timeout.slice(2), [title, '5:00', '173', '31']);
    const success = rows.find(row => row[1] === 'v2.22');
    assert.deepEqual(success.slice(2), ['You win!', '2:52', '≥200', '40']);
    hidePage();
    const reload = await openRound({ storage, startRound: false });
    assert.deepEqual(tableRows(reload.page, 'fin-results'), rows);
  });
}

test('earlier decisions remain available through history pagination after reload', async () => {
  const { game, storage, tick, hidePage } = await openRound();
  for (let index = 1; index <= 75; index++) {
    const remaining = 300 - index;
    game.time.textContent = String(Math.floor(remaining / 60)).padStart(2, '0') + ':' +
      String(remaining % 60).padStart(2, '0');
    game.reason = index % 2 ? 'escape' : 'food-and-exploration';
    tick();
  }
  hidePage();
  const { page } = await openRound({ storage, startRound: false });
  const earlierButton = page['fin-decisions-more'];
  const latestButton = page['fin-decisions-latest'];
  const latest = tableRows(page, 'fin-decisions');
  assert.equal(latest.length, 30);
  assert.ok(latest.some(row => row[2].includes('03:45')));
  assert.equal(earlierButton.hidden, false);
  assert.equal(latestButton.hidden, true);
  earlierButton.click();
  const middle = tableRows(page, 'fin-decisions');
  assert.equal(earlierButton.hidden, false);
  assert.equal(latestButton.hidden, false);
  latestButton.click();
  assert.deepEqual(tableRows(page, 'fin-decisions'), latest);
  earlierButton.click();
  earlierButton.click();
  const earliest = tableRows(page, 'fin-decisions');
  assert.equal(middle.length, 30);
  assert.equal(earliest.length, 16);
  assert.ok(earliest.some(row => row[2].includes('05:00')));
  assert.equal(new Set([...latest, ...middle, ...earliest].map(row => row[2])).size, 76);
  assert.equal(earlierButton.hidden, true);
  assert.equal(latestButton.hidden, false);
  latestButton.click();
  assert.deepEqual(tableRows(page, 'fin-decisions'), latest);
  assert.equal(latestButton.hidden, true);
});
