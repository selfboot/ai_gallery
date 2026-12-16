import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPage, discoveryIssues, galleryUrl, locations, pageContent } from './check-indexing.mjs';
import { crawlerRanges, summarize } from './googlebot.mjs';

const page = 'https://gallery.selfboot.cn/zh/blog/mazegame';

test('initial HTML must contain a heading and content beyond navigation and hydration scripts', () => {
  const shell = pageContent(page, '<main><h1>Maze</h1><script>guide</script><nav>More</nav><div class="hidden">text</div></main>');
  assert.equal(shell.hasBody, false);
  assert.equal(shell.heading, 'Maze');
  assert.equal(pageContent(page, '<main><p>Guide</p></main>').heading, undefined);
});

test('discovery follows visible local links, reports duplicate titles and detects isolated cycles', () => {
  const home = galleryUrl('/zh/games');
  const tool = galleryUrl('/zh/tools');
  const record = (url, title, links) => pageContent(url,
    '<title>' + title + '</title><main><h1>' + title + '</h1><p>Guide</p>' + links + '</main>');
  const pages = new Map([
    [home, record(home, 'Games', '<a rel="alternate" href="/zh/tools">Tools</a><a class="hidden" href="/zh/blog/mazegame">Maze</a>')],
    [tool, record(tool, 'Tools', '<a href="/zh/blog/mazegame">Maze</a>')],
    [page, record(page, 'Tools', '<a href="/zh/tools">Back</a>')],
  ]);
  const issues = discoveryIssues(pages);
  assert.equal(issues.filter(issue => issue.startsWith('Unreachable')).length, 2);
  assert.ok(issues.some(issue => issue.startsWith('Duplicate title')));
  pages.set(home, record(home, 'Games', '<a href="tools#start">Tools</a>'));
  pages.set(page, record(page, 'Maze', ''));
  assert.deepEqual(discoveryIssues(pages), []);
});

test('only follows Gallery pages and refuses foreign redirects and private paths', () => {
  assert.equal(galleryUrl('/zh/blog/mazegame'), page);
  for (const target of ['//example.com', 'http://gallery.selfboot.cn', '/api/token', '/private/file', '/%2e%2e/api/']) {
    assert.throws(() => galleryUrl(target), /Unexpected/);
  }
});

test('matches sitemap loc entries, ignoring hreflang and rejecting duplicates and missing URLs', () => {
  const set = body => locations('<urlset xmlns="example">' + body + '</urlset>', 'urlset');
  const url = '<url><loc>' + page + '</loc><xhtml:link href="' + page + '"/></url>';
  assert.deepEqual(set(url), [page]);
  assert.throws(() => set(url + url), /Duplicate/);
  assert.throws(() => set(url + '<url></url>'), /Invalid/);
  assert.throws(() => set(url.replace(page, 'https://example.com/')), /Unexpected/);
  assert.throws(() => set('<html>Just a moment</html>'), /Invalid/);
});

test('a successful response must have the correct canonical and indexable Gallery HTML', () => {
  const html = '<link rel="canonical" href="' + page + '"/><main>Gallery</main>';
  const check = (body, headers) => checkPage(page, body, new Headers({ 'content-type': 'text/html', ...headers }));
  assert.equal(check(html), undefined);
  assert.match(check(html, { 'cf-mitigated': 'challenge' }), /challenge/);
  assert.match(check(html, { 'x-robots-tag': 'googlebot: noindex' }), /disabled/);
  assert.match(check('<meta name="googlebot" content="none"/>' + html), /disabled/);
  assert.match(check(html.replace(page, page + '/')), /canonical/);
  assert.match(check('<html>Access denied</html>'), /Missing/);
});

test('counts only Google crawler IPs and keeps security events separate from traffic totals', () => {
  const matches = crawlerRanges({ prefixes: [{ ipv4Prefix: '192.0.2.0/27' }, { ipv6Prefix: '2001:db8::/64' }] });
  const ok = { clientIP: '2001:db8::1', edgeResponseStatus: 200 };
  const denied = { clientIP: '192.0.2.31', edgeResponseStatus: 403, originResponseStatus: 0 };
  const other = { ...denied, clientIP: '192.0.2.32' };
  const row = dimensions => ({ count: 1, dimensions });
  const result = summarize([
    { traffic: [row(other), row(denied)], events: [denied, other] },
    { traffic: [row(ok), row(denied)], events: [ok] },
  ], matches);
  assert.deepEqual(result, { statuses: { 200: 1, 403: 2 }, blocks: [{ edgeResponseStatus: 403, originResponseStatus: 0 }] });
  assert.throws(() => summarize([{ traffic: [], events: Array(1000) }], matches), /limit/);
  assert.throws(() => crawlerRanges({ prefixes: [] }), /Empty/);
});
