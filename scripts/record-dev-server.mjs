// Local test server for /record and /api/recordings with a small D1 shim on node:sqlite.
// Usage: npm run build && node scripts/record-dev-server.mjs [--port 4180] [--db /tmp/rec.sqlite]
// Other score APIs stay disabled exactly like scripts/preview.mjs. Never point this at production data.
import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const port = Number(arg('--port', process.env.PORT || 4180));
const sqlite = new DatabaseSync(arg('--db', ':memory:'));

function statement(sql, args = []) {
  return {
    bind: (...values) => statement(sql, values),
    async first() { return sqlite.prepare(sql).get(...args) ?? null; },
    async all() { return {results: sqlite.prepare(sql).all(...args), success: true}; },
    async run() { const info = sqlite.prepare(sql).run(...args); return {success: true, meta: {changes: Number(info.changes)}}; },
    exec() { return sqlite.prepare(sql).run(...args); }
  };
}
const DB = {
  prepare: sql => statement(sql),
  async batch(list) {
    sqlite.exec('BEGIN');
    try { const out = list.map(s => { const info = s.exec(); return {success: true, meta: {changes: Number(info.changes)}}; }); sqlite.exec('COMMIT'); return out; }
    catch (error) { sqlite.exec('ROLLBACK'); throw error; }
  }
};
const env = {DB, ...(process.env.RECORDING_READ_KEY ? {RECORDING_READ_KEY: process.env.RECORDING_READ_KEY} : {})};

http.createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/api/') && !req.url.startsWith('/api/versions') && !req.url.startsWith('/api/recordings')) {
      res.writeHead(503, {'content-type': 'application/json'}); res.end(JSON.stringify({error: 'Local validation: production scores disabled'})); return;
    }
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = chunks.length && !['GET', 'HEAD'].includes(req.method) ? Buffer.concat(chunks) : undefined;
    const origin = 'http://' + (req.headers.host || 'localhost:' + port);
    const result = await worker.fetch(new Request(origin + req.url, {method: req.method, headers: req.headers, body}), env, {});
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) { res.writeHead(500); res.end(String(error?.stack || error)); }
}).listen(port, '0.0.0.0', () => console.log(`record dev server http://localhost:${port}/record`));
