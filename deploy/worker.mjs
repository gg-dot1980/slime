import arena from '../dist/server/portable.mjs';
import profile from './profile.json' with {type: 'json'};

const officialOrigin = 'https://slime.gameson.cc';
const recordPages = new Set(['/record', '/record/', '/record.html']);
const recordApi = /^\/api\/recordings(?:\/|$)/;
const gamePage = /^\/(?:v\d+\.\d+(?:\.html)?\/?)?$/;
const brand = text => text.replace(/原色史萊姆競技場|slime arena/gi, () => profile.siteName);

function recordingOperator(env) {
  const {OPERATOR_EMAIL: contact, OPERATOR_REGION: region, PUBLICATION_REPO: repository, PLAYER_POLICY_URL: policyUrl} = env;
  if (!contact || !region || !repository || !policyUrl ||
      !/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(contact) ||
      !/^[\p{L}\p{N} ()-]{1,80}$/u.test(region) ||
      !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repository) ||
      !/^https:\/\/[A-Za-z0-9./_%~-]+$/.test(policyUrl)) return null;
  return {contact, region, repository, policyUrl};
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (/^\/google[a-f\d]+\.html$/.test(url.pathname)) return new Response(null, {status: 404});
    const recording = (recordPages.has(url.pathname) || recordApi.test(url.pathname)) && recordingOperator(env);
    if (!recording && (recordPages.has(url.pathname) || recordApi.test(url.pathname))) {
      return new Response(request.method === 'HEAD' ? null : '此副本站尚未設定錄製營運者。', {status: 503, headers: {'Cache-Control': 'no-store'}});
    }
    const response = await arena.fetch(request, env, ctx);
    if (request.method !== 'GET' || !response.ok) return response;
    let body;
    if (url.pathname === '/robots.txt' || url.pathname === '/sitemap.xml') {
      body = (await response.text()).replaceAll(officialOrigin, url.origin);
    } else if (recordPages.has(url.pathname)) {
      const {contact, region, repository, policyUrl} = recording;
      body = (await response.text()).replaceAll('gg.dot1980@gmail.com', contact)
        .replace('台灣（Taiwan）', region)
        .replace('https://github.com/gg-dot1980/slime/blob/8d437daf64d080cb715db33e4303065a75308ad3/PLAYER-DATA.md', policyUrl)
        .replace('href="https://github.com/gg-dot1980/slime"', 'href="' + repository + '"');
    } else if (gamePage.test(url.pathname) || ['/demo','/demo/','/demo.html','/release','/release.html','/controller.html'].includes(url.pathname)) {
      body = brand(await response.text());
    } else {
      return response;
    }
    const headers = new Headers(response.headers);
    headers.delete('content-length');
    return new Response(body, {status: response.status, headers});
  }
};
