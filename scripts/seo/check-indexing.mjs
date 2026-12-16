import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ORIGIN } from '../track-page-changes.mjs';

const index = ORIGIN + '/sitemap.xml';
const mobile = 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

// Only follow Gallery's own public pages, including when parsing a remote sitemap or Location.
export function galleryUrl(value, base = ORIGIN) {
  const url = new URL(value, base);
  if (url.origin !== ORIGIN || url.username || url.password || url.search || url.hash ||
      !/^\/[a-z0-9_./-]*$/i.test(url.pathname) || /^\/(?:api|private)(\/|$)/i.test(url.pathname)) {
    throw Error('Unexpected Gallery URL: ' + value);
  }
  return url.href;
}

// This checks the exact XML format produced by generate-sitemap-rss.mjs.
export function locations(xml, kind) {
  const tag = kind === 'sitemapindex' ? 'sitemap' : 'url';
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());
  if (!xml.includes('<' + kind + ' ') || !xml.includes('</' + kind + '>') ||
      !locs.length || locs.length !== xml.split('<' + tag + '>').length - 1) {
    throw Error('Invalid or empty ' + kind);
  }
  for (const loc of locs) {
    if (galleryUrl(loc) !== loc) throw Error('Non-absolute or unnormalized loc: ' + loc);
  }
  if (new Set(locs).size !== locs.length) throw Error('Duplicate loc in ' + kind);
  return locs;
}

export function checkPage(url, html, headers) {
  if (headers.get('cf-mitigated') === 'challenge') return 'Cloudflare challenge';
  if (!headers.get('content-type')?.includes('text/html') || !/<main\b/i.test(html)) return 'Missing Gallery HTML';
  const robots = [headers.get('x-robots-tag'), ...Array.from(
    html.matchAll(/<meta name="(?:robots|googlebot)" content="([^"]+)"/gi), m => m[1])];
  if (robots.some(s => /\b(?:noindex|none)\b/i.test(s))) return 'Indexing disabled';
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
  if (canonical !== url) return 'Unexpected canonical: ' + (canonical ?? 'missing');
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { built: { type: 'boolean' }, 'bot-ua': { type: 'boolean' } }, allowPositionals: true,
  });
  if (values.built && (values['bot-ua'] || positionals.length)) throw Error('Run --built by itself after npm run build');
  const ua = values['bot-ua'] ? mobile + ' (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' : mobile;
  const mode = values.built ? 'build' : values['bot-ua'] ? 'simulated UA only' : 'mobile';
  async function get(url) {
    const path = new URL(galleryUrl(url)).pathname;
    if (values.built) {
      const file = path === '/robots.txt' ? '.next/server/app/robots.txt.body'
        : path.endsWith('.xml') ? 'public' + path : '.next/server/app' + path + '.html';
      return new Response(await readFile(file), { headers: { 'content-type': 'text/html' } });
    }
    await delay(350);
    return fetch(url, { headers: { 'User-Agent': ua }, redirect: 'manual', signal: AbortSignal.timeout(15000) });
  }
  function details(response) {
    const { headers, status } = response;
    return {
      status, ray: headers.get('cf-ray'), mitigated: headers.get('cf-mitigated'),
      cache: headers.get('cf-cache-status'), openNext: headers.get('x-opennext-cache'),
    };
  }
  async function metadata(url) {
    const res = await get(url);
    if (res.status !== 200 || res.headers.has('cf-mitigated')) throw Error(url + ' ' + JSON.stringify(details(res)));
    return res.text();
  }
  const robots = await metadata(ORIGIN + '/robots.txt');
  if (!robots.includes('Sitemap: ' + index) || /^Disallow:\s*\/\s*$/im.test(
    robots.split(/\r?\n\s*\r?\n/).filter(group => /^User-Agent:\s*(?:\*|Googlebot)\s*$/im.test(group)).join('\n')
  )) throw Error('Check the Gallery sitemap declaration and Googlebot access in robots.txt');

  const maps = locations(await metadata(index), 'sitemapindex');
  for (const lang of ['en', 'zh']) {
    if (!maps.includes(ORIGIN + '/sitemap-' + lang + '.xml')) throw Error('Missing sitemap for ' + lang);
  }
  const pages = new Set();
  const alternates = new Set();
  for (const map of maps) {
    const xml = await metadata(map);
    const urls = locations(xml, 'urlset');
    for (const [, href] of xml.matchAll(/<xhtml:link [^>]*href="([^"]+)"/g)) alternates.add(href);
    console.log(map, urls.length);
    for (const url of urls) {
      if (pages.has(url)) throw Error('Duplicate across sitemaps: ' + url);
      pages.add(url);
    }
  }
  for (const url of alternates) {
    if (!pages.has(url)) throw Error('Alternate outside sitemap: ' + url);
  }
  const selected = positionals.length ? positionals.map(path => galleryUrl(path)) : [...pages];
  let failures = 0;
  for (const start of selected) {
    const hops = [];
    try {
      let url = start;
      for (;;) {
        const res = await get(url);
        hops.push({ url, ...details(res) });
        if (![301, 302, 303, 307, 308].includes(res.status)) {
          if (res.status !== 200) throw Error('HTTP ' + res.status);
          const problem = checkPage(url, await res.text(), res.headers);
          if (problem) throw Error(problem);
          if (hops.length > 1 && pages.has(start)) throw Error('Sitemap URL redirects');
          break;
        }
        await res.body?.cancel();
        const target = res.headers.get('location');
        if (!target || hops.length > 5) throw Error('Invalid redirect chain');
        url = galleryUrl(target, url);
      }
      if (positionals.length) console.log(JSON.stringify(hops));
    } catch (error) {
      console.error(JSON.stringify({ start, hops, error: error.message }));
      failures++;
    }
  }
  console.log({ mode, listed: pages.size, checked: selected.length, failures });
  if (failures) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 2; });
}
