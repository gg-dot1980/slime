import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const profile = JSON.parse(await readFile('deploy/profile.json', 'utf8'));
if (!/^[\p{L}\p{N}][\p{L}\p{N} -]{1,47}$/u.test(profile.siteName) ||
    /原色史萊姆競技場|slime arena/i.test(profile.siteName)) throw Error('Set a distinct siteName in deploy/profile.json.');
const mediaPath = 'media/slime-demo-v2.mp4';
const video = await readFile(mediaPath);
const original = await readFile('dist/server/index.js', 'utf8');
console.log('Public release Worker SHA-256', createHash('sha256').update(original).digest('hex'));
const marker = 'const DEMO_VIDEO = ' + JSON.stringify(video.toString('base64')) + ';';
if (!original.includes(marker)) throw Error('Demo embedding changed. Review the static asset mapping.');
await mkdir('dist/assets/demo', {recursive: true});
await copyFile(mediaPath, 'dist/assets/demo/slime-demo-v2.mp4');

const gameVideoLoader = 'function demoVideo(request){demoBytes??=Uint8Array.from(atob(DEMO_VIDEO),c=>c.charCodeAt(0));';
const loader = `async function demoVideo(request, env) {
  if (!demoBytes) {
    const asset = await env.ASSETS.fetch(new URL('/demo/slime-demo-v2.mp4', request.url));
    if (!asset.ok) return new Response(null, {status: 503});
    demoBytes = new Uint8Array(await asset.arrayBuffer());
  }`;
if (!original.includes(gameVideoLoader) || !original.includes('return demoVideo(request);')) {
  throw Error('Review the demo video loader before packaging.');
}
const portable = original.replace(marker, '').replace(gameVideoLoader, loader)
  .replace('return demoVideo(request);', 'return demoVideo(request, env);');
await writeFile('dist/server/portable.mjs', portable);
