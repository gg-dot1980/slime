import http from 'node:http';
import {Readable} from 'node:stream';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';

const sqlite = new DatabaseSync(':memory:');
function statement(sql, values = []) {
  return {
    bind: (...args) => statement(sql, args),
    first: () => sqlite.prepare(sql).get(...values) ?? null,
    run() {
      const result = sqlite.prepare(sql).run(...values);
      return {success: true, meta: {changes: Number(result.changes)}};
    }
  };
}
const DB = {
  prepare: sql => statement(sql),
  batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const results = statements.map(stmt => stmt.run());
      sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
};

// This process-local bucket implements the two operations used by the upload path.
const objects = new Map();
const BUCKET = {
  head: key => objects.get(key) ?? null,
  async put(key, body, {onlyIf, httpMetadata, customMetadata}) {
    const bytes = await new Response(body).arrayBuffer();
    if (onlyIf.get('If-None-Match') === '*' && objects.has(key)) return null;
    const object = {size: bytes.byteLength, bytes, httpMetadata, customMetadata};
    objects.set(key, object);
    return object;
  }
};
const portArg = process.argv.indexOf('--port');
const port = Number(process.env.PORT ?? (portArg >= 0 ? process.argv[portArg + 1] : 4173));

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + req.headers.host);
    if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/versions') &&
        !/^\/api\/recordings(?:\/|$)/.test(url.pathname)) {
      res.writeHead(503, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({error: 'Local validation: production scores disabled'}));
      return;
    }
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const request = new Request(url, {method: req.method, headers: req.headers,
      ...(hasBody ? {body: Readable.toWeb(req), duplex: 'half'} : {})});
    const response = await worker.fetch(request, {DB, BUCKET});
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch (error) {
    res.writeHead(500);
    res.end(String(error.message));
  }
}).listen(port, process.env.HOST || '0.0.0.0', function () {
  console.log('Preview: http://localhost:' + this.address().port);
});
