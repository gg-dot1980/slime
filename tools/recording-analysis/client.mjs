#!/usr/bin/env node
import {createPrivateKey, createPublicKey, randomBytes, sign} from 'node:crypto';
import {closeSync, linkSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {parseArgs} from 'node:util';

const defaultSite = 'https://slime-arena.audihsu.chatgpt.site';
const help = `Slime 記錄讀取程式（Node.js 22+，OpenSSL 3）
  node slime-recordings.mjs init --key reader.pem
  node slime-recordings.mjs public --key reader.pem
  node slime-recordings.mjs export --key reader.pem --out recordings.json
init 建立加密 Ed25519 私鑰。public 僅輸出一筆公開 JWK。
export 可選 --site https://… --limit 100 --version v2.22 --label 標籤
           --result clear --from YYYY-MM-DD --to YYYY-MM-DD
           --video-dir videos （同時下載各局影片，和 JSON 在離線分析頁一起開啟）
日期採台北時間，含起迄日。目的檔必須尚未存在。`;

function openssl(args, output = 'pipe') {
  const run = spawnSync('openssl', args, {stdio: ['inherit', output, 'inherit'], windowsHide: false});
  if (run.error) throw new Error(run.error.code === 'ENOENT' ? '請安裝 OpenSSL 3 並將 openssl 加入 PATH。' : run.error.message);
  if (run.status !== 0) throw new Error('OpenSSL 未完成，請確認檔案與密碼。');
  return run.stdout;
}

function generate(path) {
  const fd = openSync(path, 'wx', 0o600);
  try {
    openssl(['genpkey', '-algorithm', 'Ed25519', '-aes-256-cbc'], fd);
  } catch (err) {
    closeSync(fd);
    rmSync(path);
    throw err;
  }
  closeSync(fd);
  console.error('已建立加密私鑰。使用 public 指令取得公鑰。');
}
function publicJwk(key) {
  const {kty, crv, x} = key.export({format: 'jwk'});
  if (kty !== 'OKP' || crv !== 'Ed25519') throw new Error('請使用 Ed25519 金鑰。');
  return {kty, crv, x};
}
function publicOf(path) {
  const der = openssl(['pkey', '-in', path, '-pubout', '-outform', 'DER']);
  return publicJwk(createPublicKey({key: der, format: 'der', type: 'spki'}));
}
function readSigner(path) {
  // OpenSSL reads the passphrase from the local terminal. The decrypted output
  // is piped directly into this process, never via a file or a shell argument.
  const pem = openssl(['pkey', '-in', path, '-outform', 'PEM']);
  try {
    const privateKey = createPrivateKey(pem);
    return {privateKey, x: publicJwk(createPublicKey(privateKey)).x};
  } finally {
    pem.fill(0);
  }
}
async function signedGet(url, signer, binary = false) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(16).toString('base64url');
  const message = ['slime-recordings-v1', 'GET', url.origin, url.pathname + url.search, signer.x, timestamp, nonce].join('\n');
  const signature = sign(null, Buffer.from(message, 'utf8'), signer.privateKey).toString('base64url');
  const response = await fetch(url, {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(binary ? 120000 : 30000),
    headers: {'X-Slime-Key': signer.x, 'X-Slime-Time': timestamp, 'X-Slime-Nonce': nonce, 'X-Slime-Signature': signature}
  });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403
    ? '讀取遭拒，請確認此公鑰已生效，並核對本機時間。' : '讀取失敗，HTTP ' + response.status);
  return binary ? response : response.json();
}
function taipeiDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('日期請使用 YYYY-MM-DD。');
  const ms = Date.parse(value + 'T00:00:00+08:00');
  if (!Number.isFinite(ms) || new Date(ms + 28800000).toISOString().slice(0, 10) !== value) throw new Error('日期無效。');
  return ms;
}
async function saveVideo(directory, site, detail, signer) {
  const meta = detail.video;
  if (!meta) return;
  const ext = {'video/mp4': 'mp4', 'video/webm': 'webm'}[meta.mimeType?.split(';')[0]];
  if (!ext || !Number.isSafeInteger(meta.bytes) || meta.bytes <= 0 || meta.bytes > 64 * 1024 * 1024)
    throw new Error('影片格式或大小無效。');
  const response = await signedGet(new URL('/api/recordings/' + detail.id + '/video', site), signer, true);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length !== meta.bytes) throw new Error('下載的影片不完整。');
  mkdirSync(directory, {recursive: true, mode: 0o700});
  const name = detail.id + '.' + ext;
  const target = join(directory, name);
  const temp = mkdtempSync(join(directory, '.slime-video-'));
  try {
    const part = join(temp, 'part');
    writeFileSync(part, bytes, {flag: 'wx', mode: 0o600});
    try { linkSync(part, target); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (!readFileSync(target).equals(bytes)) throw new Error('目標資料夾已有不同內容的同名影片。');
    }
    meta.fileName = name;
  } finally { rmSync(temp, {recursive: true, force: true}); }
}

async function exportRuns(opts) {
  const site = new URL(opts.site || defaultSite);
  if (site.protocol !== 'https:' || site.username || site.password || site.pathname !== '/' || site.search || site.hash)
    throw new Error('網站網址僅接受 HTTPS 來源。');
  const max = Number(opts.limit || 100);
  if (!Number.isInteger(max) || max < 1 || max > 5000) throw new Error('筆數必須為 1 至 5000 的整數。');
  if (!opts.out) throw new Error('請以 --out 指定新的 JSON 檔案。');
  const list = new URL('/api/recordings', site);
  for (const name of ['version','label','result']) if (opts[name]) list.searchParams.set(name, opts[name]);
  if (opts.from) list.searchParams.set('from', String(taipeiDay(opts.from)));
  if (opts.to) list.searchParams.set('to', String(taipeiDay(opts.to) + 86400000));
  const signer = readSigner(opts.key);
  const fd = openSync(opts.out, 'wx', 0o600);
  let count = 0, cursor = null;
  const seen = new Set();
  try {
    writeFileSync(fd, '{"format":"slime-rec-1","runs":[\n');
    do {
      list.searchParams.set('limit', String(Math.min(max - count, 100)));
      if (cursor !== null) list.searchParams.set('before', String(cursor));
      const page = await signedGet(list, signer);
      if (!Array.isArray(page.items)) throw new Error('清單格式錯誤。');
      for (const meta of page.items) {
        if (typeof meta.id !== 'string' || !/^[\da-f-]{36}$/i.test(meta.id)) throw new Error('記錄 ID 格式錯誤。');
        const detail = await signedGet(new URL('/api/recordings/' + meta.id, site), signer);
        if (detail.id !== meta.id || !Array.isArray(detail.events)) throw new Error('記錄格式錯誤。');
        if (opts['video-dir']) await saveVideo(opts['video-dir'], site, detail, signer);
        writeFileSync(fd, (count ? ',\n' : '') + JSON.stringify(detail));
        if (++count >= max) break;
      }
      cursor = page.next ?? null;
      if (cursor !== null && seen.has(cursor)) throw new Error('分頁游標重複。');
      seen.add(cursor);
      if (!page.items.length) break;
    } while (cursor !== null && count < max);
    writeFileSync(fd, '\n]}\n');
  } catch (err) {
    closeSync(fd);
    rmSync(opts.out);
    throw err;
  }
  closeSync(fd);
  console.error('已匯出 ' + count + ' 局。');
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === '--help' || command === 'help') { console.log(help); return; }
  const {values: opts} = parseArgs({args, options: Object.fromEntries(
    ['key','out','limit','version','label','result','from','to','site','video-dir'].map(k => [k, {type:'string'}]))});
  if (!opts.key) throw new Error('請以 --key 指定您的本機私鑰路徑。');
  if (command === 'init') return generate(opts.key);
  if (command === 'public') { console.log(JSON.stringify(publicOf(opts.key))); return; }
  if (command === 'export') return exportRuns(opts);
  throw new Error(help);
}

main().catch(err => { console.error(err.message); process.exitCode = 1; });
