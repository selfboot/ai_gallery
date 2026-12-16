import { execFileSync } from 'node:child_process';
import { BlockList, isIP } from 'node:net';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { galleryUrl } from './check-indexing.mjs';

const host = 'gallery.selfboot.cn';
const rangesUrl = 'https://developers.google.com/static/crawling/ipranges/common-crawlers.json';
const query = `query Gallery($zone: string, $traffic: ZoneHttpRequestsAdaptiveGroupsFilter_InputObject,
                             $events: FirewallEventsAdaptiveFilter_InputObject) {
  viewer { zones(filter: {zoneTag: $zone}) {
    traffic: httpRequestsAdaptiveGroups(filter: $traffic, limit: 1000, orderBy: [count_DESC]) {
      count dimensions {clientIP edgeResponseStatus}
    }
    events: firewallEventsAdaptive(filter: $events, limit: 1000, orderBy: [datetime_DESC]) {
      datetime clientIP clientRequestPath action source description ruleId rayName edgeResponseStatus originResponseStatus
    }
  } }
}`;

// Match both IPv4 and IPv6 against Google's current common crawler list. Never trust the UA alone.
export function crawlerRanges({ prefixes }) {
  if (!prefixes?.length) throw Error('Empty Google crawler ranges');
  const ranges = new BlockList();
  for (const { ipv4Prefix, ipv6Prefix } of prefixes) {
    const [ip, bits] = (ipv4Prefix ?? ipv6Prefix).split('/');
    ranges.addSubnet(ip, Number(bits), ipv4Prefix ? 'ipv4' : 'ipv6');
  }
  return ip => Boolean(isIP(ip)) && ranges.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');
}

export function summarize(windows, matches) {
  const statuses = {};
  const blocks = [];
  for (const { traffic, events } of windows) {
    if (traffic.length >= 1000 || events.length >= 1000) throw Error('Query limit reached. Use a shorter interval.');
    for (const { count, dimensions: { clientIP, edgeResponseStatus } } of traffic) {
      if (matches(clientIP)) statuses[edgeResponseStatus] = (statuses[edgeResponseStatus] ?? 0) + count;
    }
    for (const { clientIP, ...event } of events) {
      if (matches(clientIP) && event.edgeResponseStatus === 403) blocks.push(event);
    }
  }
  return { statuses, blocks };
}

function wranglerToken() {
  try {
    const json = execFileSync('node_modules/.bin/wrangler', ['auth', 'token', '--json'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000,
    });
    return JSON.parse(json).token;
  } catch {
    throw Error('Wrangler authentication failed. Check wrangler whoami.');
  }
}

async function main() {
  const { values } = parseArgs({
    options: { wrangler: { type: 'boolean' }, since: { type: 'string' }, path: { type: 'string' } },
  });
  const path = values.path && new URL(galleryUrl(values.path)).pathname;
  const to = Math.floor(Date.now() / 1000) * 1000;
  const day = 86400000;
  const from = values.since ? Date.parse(values.since) : to - day;
  if (!(from < to && from >= to - 7 * day)) throw Error('Use --since with a time in the past seven days.');
  const token = values.wrangler ? wranglerToken() : process.env.CLOUDFLARE_API_TOKEN;
  if (!token) throw Error('Set CLOUDFLARE_API_TOKEN or use --wrangler');

  async function cloudflare(path, body) {
    const res = await fetch('https://api.cloudflare.com/client/v4' + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok || data.errors?.length) {
      throw Error('Cloudflare ' + res.status + ' ' + data.errors?.map(e => e.message).join(', '));
    }
    return body ? data.data : data.result;
  }

  const zone = (await cloudflare('/zones?name=selfboot.cn')).find(z => z.name === 'selfboot.cn');
  if (!zone) throw Error('Missing Zone Read access for selfboot.cn');
  const res = await fetch(rangesUrl, { signal: AbortSignal.timeout(15000), redirect: 'error' });
  if (!res.ok) throw Error('Google crawler ranges HTTP ' + res.status);
  const ranges = await res.json();
  const iso = time => new Date(time).toISOString().replace(/\.\d+Z$/, 'Z');
  const windows = [];
  for (let start = from; start < to; start += day) {
    const traffic = {
      clientRequestHTTPHost: host, clientRequestPath: path, userAgent_like: '%Googlebot%',
      datetime_geq: iso(start), datetime_lt: iso(Math.min(to, start + day)),
    };
    const variables = { zone: zone.id, traffic, events: { ...traffic, edgeResponseStatus: 403 } };
    const data = await cloudflare('/graphql', { query, variables });
    windows.push(data.viewer.zones[0]);
  }
  const { statuses, blocks } = summarize(windows, crawlerRanges(ranges));
  console.log(JSON.stringify({ host, path, from: iso(from), to: iso(to), rangesDate: ranges.creationTime, statuses, blocks }, null, 2));
  if (blocks.length || statuses[403]) process.exitCode = 1;
  else if (!statuses[200]) throw Error('No successful Googlebot crawl observed. Recovery is unconfirmed.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 2; });
}
