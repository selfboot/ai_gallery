import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
// Helvetica regular advances for printable ASCII, in thousandths of an em.
const ascii = [
  278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,
  556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
  1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,
  667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
  333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,
  556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,
];
const wide = /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff01-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u;
const punctuation = { '’': 222, '‘': 222, '“': 333, '”': 333, '—': 1000, '–': 556, '…': 1000, '\u00a0': 278 };
export const normalize = value => value.normalize('NFC').trim().replace(/[ \t\r\n\f]+/g, ' ');

export function measure(value) {
  const clusters = [...segmenter.segment(normalize(value))].map(item => item.segment);
  let advance = 0;
  for (const cluster of clusters) {
    if (wide.test(cluster)) {
      advance += 1000;
      continue;
    }
    const base = cluster.normalize('NFD').replace(/[\p{M}\p{Cf}]/gu, '');
    if (!base) continue;
    advance += ascii[base.codePointAt(0) - 32] ?? punctuation[base] ?? 556;
  }
  return { characters: clusters.length, widthPx: Math.round(advance * 14 / 1000 * 10) / 10 };
}

export function classify(value, min, max) {
  if (value == null || (typeof value === 'string' && !normalize(value))) return 'missing';
  if (typeof value !== 'string') return 'invalid';
  const { widthPx } = measure(value);
  if (widthPx < min) return 'short';
  if (widthPx > max) return 'long';
  return 'ok';
}

function advice(status, width, min, max, section) {
  const extra = {
    tools: '可补充一种输入格式和用户能得到的输出。',
    algorithms: '可补充用户能操作的步骤及观察到的算法状态。',
    games: '可补充一条核心规则或可选玩法。',
    blog: '可补充文章实际解决的问题及具体做法。',
  }[section] || '可补充一个具体用途。';
  switch (status) {
    case 'short': return '距离下限约 ' + Math.ceil(min - width) + ' px。保留标题中的核心查询词、版本和用途限定。' + extra;
    case 'long': return '超出上限约 ' + Math.ceil(width - max) + ' px。保留标题中的核心查询词、版本和用途限定。优先压缩背景铺垫、重复解释或次要枚举。';
    case 'missing': return '在标出的来源补写本页摘要。' + extra;
    case 'invalid': return '将描述字段改为单个文本字符串。';
    default: return '';
  }
}

function listPages(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name)).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return listPages(file);
    return /^page\.[cm]?[jt]sx?$/.test(entry.name) ? [file] : [];
  });
}

function* nodes(ast) {
  if (!ast || typeof ast !== 'object') return;
  if (ast.type) yield ast;
  for (const child of Object.values(ast)) {
    if (Array.isArray(child)) {
      for (const item of child) yield* nodes(item);
    } else if (child?.type) yield* nodes(child);
  }
}

export function getBinding(parse, source) {
  const ast = parse(source, { sourceType: 'module', plugins: ['jsx', 'typescript'] });
  const fn = ast.program.body.find(n => n.type === 'ExportNamedDeclaration' && n.declaration?.id?.name === 'generateMetadata');
  const calls = [...nodes(fn?.declaration?.body)].filter(n => n.type === 'CallExpression');
  const tool = calls.find(n => n.callee.name === 'createToolMetadata');
  if (tool?.arguments[0]?.type === 'StringLiteral') return { tool: tool.arguments[0].value };
  const meta = calls.find(n => n.callee.name === 'PageMeta');
  const desc = meta?.arguments[0]?.properties?.find(n => n.key?.name === 'description')?.value;
  if (!desc) throw new Error('无法识别 generateMetadata 的描述来源');
  if (desc.type === 'StringLiteral') return { literal: desc.value, line: desc.loc.start.line };
  return { expression: source.slice(desc.start, desc.end).replace(/\s+/g, '') };
}

export async function audit(root, { min = 720, max = 960, htmlDir } = {}) {
  if (!(Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max > min)) throw new Error('需要 0 ≤ min < max');
  const rel = file => path.relative(root, file).split(path.sep).join('/');
  const at = (...p) => path.join(root, ...p);
  const read = p => fs.readFileSync(p, 'utf8');
  const req = createRequire(at('package.json'));
  const { parse } = req('next/dist/compiled/babel/parser');
  const matter = req('gray-matter');
  const base = 'src/app/[lang]/tools/';
  const toolApi = await import(pathToFileURL(at(base, 'toolSeoData.js')));
  const chartsFile = base + 'chartrace/dynamicChartConfigs.js';
  const charts = req(at(chartsFile)).dynamicChartConfigs;
  const templates = req(at(base, 'gendocx/templates.js')).documentTemplates;
  const dictionaries = new Map();
  const rows = [], excluded = [];
  const issues = {};
  const usedUrls = new Set();
  for (const folder of ['[lang]', 'zh-TW']) {
    for (const file of listPages(at('src/app', folder))) {
      const local = path.relative(at('src/app', folder), path.dirname(file)).split(path.sep).join('/');
      const source = read(file);
      if (folder === '[lang]' && !local && /redirect\(\x60\/\$\{lang\}\/games\x60\)/.test(source)) {
        excluded.push('/en', '/zh');
        continue;
      }
      let binding;
      try { binding = getBinding(parse, source); }
      catch (error) { throw new Error(rel(file) + ': ' + error.message); }
      for (const lang of folder === '[lang]' ? ['en','zh'] : [folder]) {
        const dictionary = 'src/app/dictionaries/' + lang + '.json';
        if (!dictionaries.has(lang)) dictionaries.set(lang, JSON.parse(read(at(dictionary))));
        const dict = dictionaries.get(lang);
        function add(route, value, src, key, title, fallback = false) {
          const url = toolApi.SITE_URL + '/' + lang + '/' + route;
          if (usedUrls.has(url)) throw new Error('重复 URL ' + url);
          usedUrls.add(url);
          const status = classify(value, min, max);
          const measurement = typeof value === 'string' ? measure(value) : { characters: 0, widthPx: 0 };
          rows.push({ url, lang, status, ...measurement, title: title ?? '', description: value ?? null,
            source: src, key, page: rel(file), fallback, advice: advice(status, measurement.widthPx, min, max, route.split('/')[0]) });
          issues[lang] ??= { short: 0, long: 0, ok: 0, missing: 0, invalid: 0 };
          issues[lang][status]++;
        }
        const expr = binding.expression;
        if (local === 'blog/[slug]' && expr === 'post.description') {
          for (const entry of fs.readdirSync(at('src/posts'), { withFileTypes: true })) {
            if (!entry.isDirectory()) continue;
            const md = 'src/posts/' + entry.name + '/' + lang + '.md';
            if (!fs.existsSync(at(md))) {
              excluded.push('/' + lang + '/blog/' + entry.name + ' (no localized post)');
              continue;
            }
            const raw = read(at(md)).replace(/^\uFEFF/, '');
            if (raw.startsWith('---') && !/^---[ \t]*(?:ya?ml[ \t]*)?\r?$/i.test(raw.split('\n', 1)[0])) {
              throw new Error(md + ': expected YAML frontmatter');
            }
            let data;
            try { ({ data } = matter(raw)); }
            catch (error) { throw new Error(md + ': ' + error.message); }
            add('blog/' + entry.name, data.description, md, 'description', data.title);
          }
        } else if (local.endsWith('/[chartId]') && expr === 'dict.seo.chartrace[chartId]?.description||chartConfig.description') {
          for (const chart of charts) {
            const seo = dict.seo?.chartrace?.[chart.id];
            const fallback = !seo?.description && !!chart.description;
            add(local.replace('[chartId]', chart.id), seo?.description || chart.description,
              fallback ? chartsFile : dictionary, fallback ? chart.id + '.description' : 'seo.chartrace.' + chart.id + '.description',
              seo?.title || chart.title, fallback);
          }
        } else if (local.endsWith('/[id]') && expr === 'dict.gendocx_temp[template.id]') {
          for (const template of templates) {
            add(local.replace('[id]', template.id), dict.gendocx_temp?.[template.id], dictionary,
              'gendocx_temp.' + template.id, dict[template.id]);
          }
        } else if (local.includes('[')) {
          throw new Error(rel(file) + ': 未识别的动态路由');
        } else if (binding.tool) {
          const id = binding.tool;
          const seoId = dict.seo?.[id]?.description ? id : toolApi.getToolSeoId(id);
          const text = toolApi.getToolText(id, lang, dict);
          const fallback = !dict.seo?.[seoId]?.description && !!text.description;
          const key = fallback ? toolApi.getToolDefinition(id)?.description : 'seo.' + seoId + '.description';
          add(local, text.description, dictionary, key, text.title, fallback);
        } else if (/^dict\.(?:\w+\.)+description$/.test(expr)) {
          const parts = expr.split('.').slice(1, -1);
          const group = parts.reduce((obj, key) => obj?.[key], dict);
          add(local, group?.description, dictionary, [...parts, 'description'].join('.'), group?.title);
        } else if (Object.hasOwn(binding, 'literal')) {
          add(local, binding.literal, rel(file), 'line ' + binding.line);
        } else throw new Error(rel(file) + ': 未识别的描述表达式 ' + expr);
      }
    }
  }
  rows.sort((a,b) => a.url.localeCompare(b.url, 'en'));
  const verification = {};
  if (htmlDir) {
    const { parse: parseHtml } = req('next/dist/compiled/node-html-parser');
    verification.html = { matched: 0, missingFile: [], differences: [] };
    const result = verification.html;
    for (const row of rows) {
      const file = path.join(htmlDir, new URL(row.url).pathname + '.html');
      if (!fs.existsSync(file)) { result.missingFile.push(row.url); continue; }
      const dom = parseHtml(read(file));
      const tags = dom.querySelectorAll('meta[name="description"]');
      if (tags.length === 1 && tags[0].getAttribute('content') === row.description) result.matched++;
      else result.differences.push({url: row.url, rendered: tags.map(t => t.getAttribute('content') ?? null)});
    }
  }
  return { thresholds: { min, max, unit: 'estimated px at 14px' }, total: rows.length, issues, excluded, verification, rows };
}

export function compareExport(rows, csv, parseCsv) {
  const parsed = parseCsv(csv.replace(/^\uFEFF/, ''), { header: true, skipEmptyLines: 'greedy',
    transformHeader: key => key.trim().toLowerCase(), delimitersToGuess: [',', '\t', ';'] });
  const errors = parsed.errors.filter(e => e.code !== 'UndetectableDelimiter');
  if (errors.length) throw new Error('CSV: ' + errors[0].message);
  if (!parsed.meta.fields.includes('url')) throw new Error('Ahrefs 导出缺少 URL 列');
  const index = new Map(rows.map(r => [r.url, r]));
  const matches = parsed.data.map(record => {
    const url = new URL(record.url);
    url.hash = '';
    const row = index.get(url.href.replace(/\/$/, ''));
    const description = record['meta description'];
    return { crawlUrl: record.url, localStatus: row?.status ?? 'unmatched',
      sameText: row && description !== undefined ? description === row.description : null };
  });
  return { count: matches.length, matches };
}

const usage = 'node scripts/seo/audit.mjs [--root REPO] [--min 720 --max 960] [--html-dir .next/server/app] [--ahrefs-short CSV] [--ahrefs-long CSV] [--strict] > report.json';
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const { values } = parseArgs({ options: { root:{type:'string'}, min:{type:'string'}, max:{type:'string'},
      'html-dir':{type:'string'}, 'ahrefs-short':{type:'string'}, 'ahrefs-long':{type:'string'},
      strict:{type:'boolean'}, help:{type:'boolean'} } });
    if (values.help) console.log(usage);
    else {
      const root = path.resolve(values.root ?? '.');
      const result = await audit(root, { min: Number(values.min ?? 720), max: Number(values.max ?? 960),
        htmlDir: values['html-dir'] && path.resolve(root, values['html-dir']) });
      for (const issue of ['short', 'long']) {
        const file = values['ahrefs-' + issue];
        if (!file) continue;
        const raw = fs.readFileSync(file);
        const encoding = raw[0] === 255 && raw[1] === 254 ? 'utf16le' : 'utf8';
        const { parse } = createRequire(path.join(root, 'package.json'))('papaparse');
        result.ahrefs ??= {};
        result.ahrefs[issue] = compareExport(result.rows, raw.toString(encoding), parse);
      }
      console.log(JSON.stringify(result, null, 2));
      const html = result.verification.html;
      if (html && (html.missingFile.length || html.differences.length)) process.exitCode = 2;
      else if (values.strict && result.rows.some(r => r.status !== 'ok')) process.exitCode = 1;
    }
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
