import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { audit, classify, compareExport, getBinding, measure } from './audit.mjs';

const repo = path.resolve(process.env.GALLERY_ROOT ?? '.');
const req = createRequire(path.join(repo, 'package.json'));
const { parse } = req('next/dist/compiled/babel/parser');

test('按字形及中英文比例估宽，包括组合字符、全角标点和表情', () => {
  assert.equal(measure('日a，').widthPx, 35.8);
  assert.ok(measure('WWWW').widthPx > measure('iiii').widthPx);
  assert.deepEqual(measure('é'), measure('e\u0301'));
  assert.deepEqual(measure('👩‍💻'), { characters: 1, widthPx: 14 });
  assert.deepEqual(measure(' 中\n \tA '), measure('中 A'));
});
test('阈值包含两端，空描述与非字符串各自报告', () => {
  assert.equal(classify('中'.repeat(50), 700, 980), 'ok');
  assert.equal(classify('中'.repeat(70), 700, 980), 'ok');
  assert.equal(classify('中'.repeat(49), 700, 980), 'short');
  assert.equal(classify('中'.repeat(71), 700, 980), 'long');
  for (const blank of [null, undefined, '  \n']) assert.equal(classify(blank, 10, 20), 'missing');
  assert.equal(classify(['text'], 10, 20), 'invalid');
});
test('区分 JSON-LD 和页面元信息，遇到未知提取方式会报错', () => {
  const prefix = 'const schema={description:"not page metadata"}; ';
  assert.deepEqual(getBinding(parse, prefix + 'export function generateMetadata(){return PageMeta({description: dict.seo.games.description})}'),
    {expression: 'dict.seo.games.description'});
  assert.throws(() => getBinding(parse, prefix), /无法识别/);
});
test('对照 Ahrefs URL 时保留语言、查询参数和主机，支持 CSV 引号与 TSV', () => {
  const rows = [{url:'https://example.org/zh/blog',status:'ok',description:'a,b'}];
  const check = csv => compareExport(rows, csv, req('papaparse').parse).matches;
  assert.deepEqual(check('\uFEFFURL,Meta description\nhttps://example.org/zh/blog/#intro,"a,b"')[0],
    {crawlUrl:'https://example.org/zh/blog/#intro',localStatus:'ok',sameText:true});
  assert.equal(check('URL\tMeta description\nhttps://example.org/zh/blog\tother')[0].sameText,false);
  assert.equal(check('URL\nhttps://example.org/zh/blog?page=2')[0].localStatus,'unmatched');
  assert.equal(check('URL\nhttps://elsewhere.org/zh/blog')[0].localStatus,'unmatched');
  assert.throws(() => check('Address\nhttps://example.org'), /URL/);
});

test('临时项目复现工具回退、YAML 折行、缺失和畸形元数据以及 CI 退出码', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gallery-meta-test-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const write = (p, value) => {
    fs.mkdirSync(path.dirname(path.join(root,p)), {recursive:true});
    fs.writeFileSync(path.join(root,p), value);
  };
  const copy = p => write(p, fs.readFileSync(path.join(repo,p)));
  const tools = 'src/app/[lang]/tools/';
  fs.symlinkSync(path.join(repo,'node_modules'),path.join(root,'node_modules'),'dir');
  write('package.json','{}');
  fs.mkdirSync(path.join(root,'src/app/zh-TW'),{recursive:true});
  for (const file of ['src/app/config/project.js', tools+'toolSeoData.js', tools+'chartrace/dynamicChartConfigs.js',
    tools+'gendocx/templates.js', tools+'mergepdf/page.js', 'src/app/[lang]/blog/[slug]/page.js']) copy(file);
  for (const lang of ['en','zh']) {
    write('src/app/dictionaries/'+lang+'.json', JSON.stringify({mergepdf_description:'Card fallback'}));
    write('src/posts/demo/'+lang+'.md', lang === 'en' ? '---\ndescription: >-\n  First line\n  second line\n---\nbody' : '---\ntitle: 例子\n---\n正文');
  }
  const result = await audit(root);
  const row = suffix => result.rows.find(r=>r.url.endsWith(suffix));
  assert.equal(row('/en/blog/demo').description,'First line second line');
  assert.equal(row('/zh/blog/demo').status,'missing');
  assert.equal(row('/en/tools/mergepdf').fallback,true);
  assert.equal(row('/en/tools/mergepdf').key,'mergepdf_description');
  const cli = (...args) => spawnSync(process.execPath,[fileURLToPath(new URL('./audit.mjs',import.meta.url)),'--root',root,...args],{encoding:'utf8'});
  assert.equal(cli().status,0);
  assert.equal(cli('--strict').status,1);
  assert.equal(cli('--strict','--max','2').status,2);
  write('build/en/tools/mergepdf.html','<head><meta name="description" content="stale"></head>');
  write('build/zh/tools/mergepdf.html','<head><meta name="description" content="Card fallback"></head>');
  const compared = cli('--html-dir','build');
  assert.equal(compared.status,2);
  const html = JSON.parse(compared.stdout).verification.html;
  assert.equal(html.matched,1);
  assert.equal(html.missingFile.length,2);
  assert.deepEqual(html.differences[0].rendered,['stale']);
  write('src/posts/demo/en.md','---\ndescription: [\n---\nbody');
  const broken = cli();
  assert.equal(broken.status,2);
  assert.match(broken.stderr,/src\/posts\/demo\/en.md/);
});
test('Gallery 的别名、直接 PageMeta、博客、嵌套动态图及模板都映射到真实来源', async () => {
  const {rows,excluded} = await audit(repo);
  const row = suffix => rows.find(r=>new URL(r.url).pathname===suffix);
  assert.deepEqual(excluded.filter(x=>/^\/(en|zh)$/.test(x)).sort(),['/en','/zh']);
  for (const lang of ['en', 'zh']) {
    const awards = row('/' + lang + '/tools/awards');
    const documents = row('/' + lang + '/tools/gendocx');
    assert.equal(awards.key, 'seo.awards.description');
    assert.equal(documents.key, 'seo.gendocx.description');
    assert.notEqual(awards.description, documents.description);
    assert.match(awards.description, /PNG/);
  }
  assert.equal(row('/en/tools/courtwssd').key, 'seo.courtwssd.description');
  assert.equal(row('/zh/games/2048').key,'seo.game2048.description');
  assert.equal(row('/en/tools/chartrace/dynamic/china_income').key,'seo.chartrace.china_income.description');
  assert.equal(row('/zh/tools/gendocx/temp/award_1').key,'gendocx_temp.award_1');
  assert.equal(row('/en/blog/minesweeper2').source,'src/posts/minesweeper2/en.md');
  assert.equal(row('/zh-TW/tools/datecalculator').source,'src/app/dictionaries/zh-TW.json');
  assert.equal(new Set(rows.map(r=>r.url)).size,rows.length);
});

test('已复核的摘要保留标题查询词、版本、年份和别称', async () => {
  const { rows } = await audit(repo);
  const byPath = new Map(rows.map(row => [new URL(row.url).pathname, row]));
  const phrases = {
    '/en/tools/mergepdf': ['free online PDF merge tool'],
    '/en/games/chess': ['free Chinese chess online', 'Xiangqi'],
    '/en/blog/minesweeper2': ['Minesweeper game', 'from scratch', 'Claude3.5', 'hexagonal mode'],
    '/en/tools/chartrace/dynamic/china_income': ['China Province Income Change', 'fiscal revenue', '2004', '2023'],
    '/zh/tools/chartrace/dynamic/china_income': ['中国各省财政收入变化', '2004', '2023'],
    '/zh/algorithms/astar': ['A* 算法可视化', '寻路'],
    '/zh-TW/tools/datecalculator': ['日期天數計算機', '含起訖日', '跨月天數分攤'],
  };
  for (const [pathname, terms] of Object.entries(phrases)) {
    const description = byPath.get(pathname).description.toLowerCase();
    for (const term of terms) {
      assert.ok(description.includes(term.toLowerCase()), pathname + ' 缺少 ' + term);
    }
  }
});
