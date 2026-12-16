import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ORIGIN } from '../track-page-changes.mjs';

const index = ORIGIN + '/sitemap.xml';
const { parse } = createRequire(import.meta.url)('next/dist/compiled/node-html-parser');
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

// Inspect the initial HTML, without counting Next's serialized props or alternate language links.
export function pageContent(url, html) {
  const doc = parse(html);
  for (const node of doc.querySelectorAll('script, style, template, noscript, svg, [hidden], .hidden')) node.remove();
  const links = new Set();
  for (const a of doc.querySelectorAll('a[href]')) {
    if (/\b(alternate|nofollow)\b/i.test(a.getAttribute('rel') || '')) continue;
    const target = new URL(a.getAttribute('href'), url);
    if (target.origin !== ORIGIN) continue;
    target.hash = '';
    if (target.href !== url) links.add(target.href);
  }
  const main = doc.querySelector('main');
  const heading = main?.querySelector('h1')?.text.trim();
  for (const node of main?.querySelectorAll('h1, nav') || []) node.remove();
  return { title: doc.querySelector('title')?.text.trim(), heading, hasBody: Boolean(main?.text.trim()), links };
}

export function discoveryIssues(pages) {
  const issues = [];
  const titles = new Map();
  for (const [url, { title, heading, hasBody }] of pages) {
    if (!heading || !hasBody) issues.push('Missing heading or body: ' + url);
    if (!title) issues.push('Missing title: ' + url);
    else if (titles.has(title)) issues.push('Duplicate title: ' + titles.get(title) + ' and ' + url);
    else titles.set(title, url);
  }

  // Start at the two localized landing pages. Counting inbound links alone misses isolated cycles.
  const reached = new Set();
  for (const locale of ['en', 'zh']) {
    const pending = [ORIGIN + '/' + locale + '/games'];
    while (pending.length) {
      const url = pending.pop();
      if (!pages.has(url) || reached.has(url)) continue;
      reached.add(url);
      for (const link of pages.get(url).links) {
        const language = new URL(link).pathname.split('/')[1].split('-')[0];
        if (language === locale) pending.push(link);
      }
    }
  }
  for (const url of pages.keys()) {
    if (!reached.has(url)) issues.push('Unreachable through HTML links: ' + url);
  }
  return issues;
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
  const content = new Map();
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
          const html = await res.text();
          const problem = checkPage(url, html, res.headers);
          if (problem) throw Error(problem);
          if (values.built) content.set(url, pageContent(url, html));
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
  if (values.built && !failures) {
    const issues = discoveryIssues(content);
    for (const issue of issues) console.error(issue);
    failures += issues.length;
  }
  console.log({ mode, listed: pages.size, checked: selected.length, failures });
  if (failures) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 2; });
}
