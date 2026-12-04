(() => {
  const prefix = 'claude-fin:history:v1:';
  const blockSize = 64;
  const pageSize = 30;
  const dateFormat = new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    second: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Taipei'
  });
  const keyFor = (id, suffix) => `${prefix}${id}:${suffix}`;
  const shown = value => value == null || value === '' ? '—' : String(value);
  function range(first, last) {
    return shown(first) === shown(last) ? shown(first) : `${shown(first)} → ${shown(last)}`;
  }

  function create(doc, storage) {
    const runs = new Map();
    // Holds only unpersisted blocks. Committed blocks can be read on demand when paging.
    const pending = new Map();
    const tables = {};
    const note = doc.getElementById('fin-storage-note');
    let active = null, block = null, writable = Boolean(storage), dirty = false;
    let savedAt = -Infinity, renderedAt = -Infinity, transitionAt = -Infinity;
    let lastStamp = 0;
    function stamp() {
      lastStamp = Math.max(Date.now(), lastStamp + 0.001);
      return lastStamp;
    }
    function warn(message) {
      note.hidden = false;
      note.textContent = message;
    }
    function read(key) {
      try {
        const value = storage?.getItem(key);
        return value ? JSON.parse(value) : null;
      } catch {
        warn('部分本機紀錄無法讀取。');
        return null;
      }
    }
    function accept(key, run) {
      if (run && typeof run.id === 'string' && key === keyFor(run.id, 'run') &&
          typeof run.version === 'string' && Number.isFinite(run.startedAt) &&
          Number.isSafeInteger(run.count) && run.count >= 0) runs.set(run.id, run);
    }
    if (storage) {
      try {
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key?.startsWith(prefix) && key.endsWith(':run')) accept(key, read(key));
        }
      } catch {
        warn('部分本機紀錄無法讀取。');
      }
    } else {
      warn('瀏覽器未提供本機儲存，本次新增的紀錄只保留在此頁。');
    }

    function save() {
      if (!active || !dirty || !writable) return;
      try {
        for (const [key, rows] of pending) storage.setItem(key, JSON.stringify(rows));
        // Publish the count after its blocks are available to readers in other tabs.
        storage.setItem(keyFor(active.id, 'run'), JSON.stringify(active));
        pending.clear();
        dirty = false;
      } catch {
        writable = false;
        warn('瀏覽器無法儲存新紀錄，本次未儲存的資料只保留在此頁。');
      }
    }
    function blockAt(run, number) {
      const key = keyFor(run.id, 'decisions:' + number);
      const rows = pending.get(key) || (run === active && block?.number === number ? block.rows : read(key));
      return Array.isArray(rows) ? rows : [];
    }
    function resultPage(skip) {
      const settled = [...runs.values()].filter(run => run.result)
        .sort((a, b) => b.settledAt - a.settledAt || b.id.localeCompare(a.id));
      return settled.slice(skip, skip + pageSize + 1).map(run => {
        const {title, elapsed, size, eaten} = run.result;
        return [dateFormat.format(run.startedAt), run.version, title, elapsed, size, eaten];
      });
    }
    function decisionPage(skip) {
      // Merge newest groups across concurrent rounds, loading a block only when reached.
      const cursors = [...runs.values()].filter(run => run.count > 0).map(run => ({
        run, index: run.count - 1, at: run.lastGroupAt, number: -1, rows: []
      }));
      const compare = (a, b) => a.at - b.at || a.run.id.localeCompare(b.run.id);
      cursors.sort(compare);
      const output = [];
      while (cursors.length && output.length <= pageSize) {
        const cursor = cursors.pop();
        const {run} = cursor;
        const get = () => {
          const number = Math.floor(cursor.index / blockSize);
          if (number !== cursor.number) {
            cursor.number = number;
            cursor.rows = blockAt(run, number);
          }
          return cursor.rows[cursor.index % blockSize];
        };
        const group = get();
        if (group) {
          if (skip > 0) skip--;
          else output.push([dateFormat.format(run.startedAt), run.version, range(group.clock, group.endClock),
            group.action, group.direction, range(group.size, group.endSize),
            range(group.threats, group.endThreats), group.count]);
        }
        cursor.index--;
        // A missing or partially written block must not hide older, readable blocks.
        let previous;
        while (cursor.index >= 0 && !(previous = get())) cursor.index--;
        if (previous) {
          cursor.at = previous.at;
          let i = cursors.length;
          while (i && compare(cursors[i - 1], cursor) > 0) i--;
          cursors.splice(i, 0, cursor);
        }
      }
      return output;
    }
    function render(name) {
      const table = tables[name];
      if (!table.visible) {
        table.stale = true;
        return;
      }
      table.stale = false;
      const values = (name === 'results' ? resultPage : decisionPage)(table.page * pageSize);
      if (!values.length && table.page) {
        table.page = 0;
        render(name);
        return;
      }
      const nextRows = new Map();
      const rows = values.slice(0, pageSize).map(fields => {
        const signature = JSON.stringify(fields);
        let row = table.rowCache.get(signature)?.shift();
        if (!row) {
          row = doc.createElement('tr');
          for (const value of fields) {
            const cell = doc.createElement('td');
            cell.textContent = shown(value);
            row.append(cell);
          }
        }
        if (!nextRows.has(signature)) nextRows.set(signature, []);
        nextRows.get(signature).push(row);
        return row;
      });
      table.rowCache = nextRows;
      if (table.rows.length !== rows.length || rows.some((row, i) => row !== table.rows[i])) {
        table.body.replaceChildren(...rows);
        table.rows = rows;
      }
      table.empty.hidden = rows.length > 0;
      table.hasMore = values.length > pageSize;
      table.more.hidden = !table.hasMore;
      table.latest.hidden = table.page === 0;
    }
    const observer = typeof globalThis.IntersectionObserver === 'function'
      ? new globalThis.IntersectionObserver(entries => {
        for (const entry of entries) {
          const table = Object.values(tables).find(t => t.section === entry.target);
          if (!table) continue;
          table.visible = entry.isIntersecting;
          if (table.visible && table.stale) render(table.name);
        }
      }) : null;
    for (const name of ['results', 'decisions']) {
      const id = `fin-${name}`;
      const table = tables[name] = {name, page: 0, visible: true, rows: [], rowCache: new Map(),
        body: doc.getElementById(id), empty: doc.getElementById(id + '-empty'),
        more: doc.getElementById(id + '-more'), latest: doc.getElementById(id + '-latest')};
      table.section = table.body.closest?.('section');
      if (observer && table.section) observer.observe(table.section);
      table.more.onclick = () => {
        if (table.hasMore) table.page++;
        render(name);
      };
      table.latest.onclick = () => {
        table.page = 0;
        render(name);
      };
      render(name);
    }
    globalThis.addEventListener?.('storage', event => {
      if (event.storageArea && event.storageArea !== storage) return;
      const key = event.key;
      if (key === null) {
        runs.clear(); pending.clear();
        block = null; dirty = false; writable = Boolean(storage);
        if (active?.result) active = null;
        if (active) {
          // Keep controlling the current game; start a fresh log at the next observation.
          active.count = 0; active.lastGroupAt = null;
          runs.set(active.id, active);
        }
        for (const table of Object.values(tables)) {
          table.page = 0; table.rows = []; table.rowCache.clear();
          table.body.replaceChildren(); render(table.name);
        }
        if (writable) { note.hidden = true; note.textContent = ''; }
        return;
      }
      if (!key?.startsWith(prefix) || !key.endsWith(':run') || active && key === keyFor(active.id, 'run')) return;
      if (event.newValue == null) runs.delete(key.slice(prefix.length, -4));
      else accept(key, read(key));
      render('results'); render('decisions');
    });
    function flush() {
      save();
      render('decisions');
    }
    function begin(version) {
      save();
      const startedAt = stamp();
      const id = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
      active = {id, startedAt, version, count: 0, lastGroupAt: null, result: null};
      runs.set(id, active);
      block = null; dirty = true;
      transitionAt = renderedAt = savedAt = -Infinity;
      tables.decisions.page = 0;
      save();
    }
    function decision({clock, action, direction, size, threats}) {
      if (!active || active.result) return;
      const prior = block?.rows[block.rows.length - 1];
      const changed = !prior || prior.action !== action || prior.direction !== direction;
      if (changed) {
        if (active.count % blockSize === 0) block = {number: active.count / blockSize, rows: []};
        const at = stamp();
        block.rows.push({at, clock, endClock: clock, action, direction, size, endSize: size,
          threats, endThreats: threats, count: 1});
        active.count++; active.lastGroupAt = at;
      } else {
        prior.endClock = clock; prior.endSize = size; prior.endThreats = threats; prior.count++;
      }
      pending.set(keyFor(active.id, 'decisions:' + block.number), block.rows);
      dirty = true;
      const now = performance.now();
      if (now - savedAt >= 1000) { save(); savedAt = now; }
      if ((changed && now - transitionAt >= 350) || now - renderedAt >= 1000) {
        if (!tables.decisions.page) render('decisions');
        renderedAt = now;
        if (changed) transitionAt = now;
      }
    }
    function settle({title, size, elapsed, eaten}) {
      if (!active || active.result) return;
      active.result = {title, size, elapsed, eaten}; active.settledAt = stamp();
      dirty = true;
      tables.results.page = 0;
      flush(); render('results');
    }
    return {begin, decision, settle, flush};
  }
  globalThis.ClaudeFinHistory = {create};
})();
