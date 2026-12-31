import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allProgress, floorPct, progressText, summaryHtml, docsFolder, anchorId, versionFromHash, state, detailHtml, figureInner, functionLines, highlightC, legend, sourceUrl, mapData, mapHtml, parseMap, parseProgress, sourceUrls, specRows, specHtml, tabsHtml, breakdownHtml, headerRows, partRows, mapUrl, percentOf, DECOMP_STAGES, decompStages, stagesHtml } from '../assets/js/cake.js';
import { maps, mapTwo, progress, progressDisc, progressTwo } from './fixtures.mjs';

const layerBytes = (model, kind) => model.rows.flatMap((r) => r.slices)
  .filter((s) => (kind === 'unknown' ? s.f < 0 : s.f >= 0 && model.items[s.f].kind === kind))
  .reduce((sum, s) => sum + s.width * 16384, 0);

test('sourceUrls point at the progress.json on main of the repo', () => {
  assert.deepEqual(sourceUrls('Org/game-one'), { progress: 'https://raw.githubusercontent.com/Org/game-one/main/progress.json' });
});

test('parseProgress orders carts by the listed versions and carries the ROM size, its parts and the functions', () => {
  const [us, eu] = parseProgress(progress, ['us', 'eu']);
  assert.deepEqual(us, {
    version: 'us', id: 'NUS-NXXE-1', romSize: 131072,
    code: { exact: 256, fuzzy: 128, total: 832, packed: { exact: 0, fuzzy: 0, total: 0 } },
    data: { exact: 256, fuzzy: 0, total: 256, packed: { exact: 0, total: 0 } }, packedRom: { exact: 0, fuzzy: 0, total: 0 },
    blobs: { decoded: 4096, estimate: 0, total: 6208 },
    header: progress.carts[1].header, functions: { exact: 2, fuzzy: 1, total: 3 }, container: 2048,
  });
  assert.equal(eu.header.game_id, 'NXXP');
  assert.throws(() => parseProgress(progress, ['us', 'de']), /no cart for de/);
});

test('parseProgress rejects schema 1, parts over the ROM, a missing header and malformed counts', () => {
  const cart = progress.carts[1];
  assert.throws(() => parseProgress({ ...progress, schema: 1 }, ['us']), /schema 2/);
  assert.throws(() => parseProgress({ ...progress, carts: [{ ...cart, rom_size: 6208 + 832 + 256 + 4095 }] }, ['us']), /parts are over rom_size/);
  assert.throws(() => parseProgress({ ...progress, carts: [{ ...cart, blobs: { decoded: 2, estimate: 0, total: 1 } }] }, ['us']), /decoded and estimate are over total/);
  assert.throws(() => parseProgress({ ...progress, carts: [{ ...cart, data: undefined }] }, ['us']), /data is missing/);
  assert.throws(() => parseProgress({ ...progress, carts: [{ ...cart, header: undefined }] }, ['us']), /header is malformed/);
  assert.throws(() => parseProgress({ ...progress, carts: [{ ...cart, header: { ...cart.header, bytes: '4096' } }] }, ['us']), /header.bytes is not a count/);
  assert.throws(() => parseProgress({ ...progress, carts: [{ ...cart, header: { ...cart.header, crc1: 2 ** 32 } }] }, ['us']), /crc1 is not 32 bits/);
  assert.throws(() => parseProgress({ ...progress, carts: [{ ...cart, header: { ...cart.header, name: 7 } }] }, ['us']), /name is not text/);
});

test('spec rows: the ROM first, its parts under it, then functions and linking; no fuzzy, unknown, platform or blob types', () => {
  const [us] = parseProgress(progress, ['us']);
  assert.deepEqual(specRows(us).map(([k, v, depth, p]) => [k, v, depth, p && progressText(p)]), [
    ['rom', '8,704 / 131,072 bytes', 0, '6.64% (~6.73%)'],
    ['header', '4,096 bytes', 1, null],
    ['code', '256 / 832 bytes', 1, '30.76% (~46.15%)'],
    ['data', '256 / 256 bytes', 1, '100.00%'],
    ['blobs', '4,096 / 6,208 bytes', 2, '65.97%'],
    ['functions', '2 / 3', 0, '66.66% (~100.00%)'],
    ['linking', '2,048 / 131,072 bytes', 0, '1.56%'],
  ]);
  const html = specHtml(us);
  assert.match(html, /<dt>code<\/dt><dd>256 \/ 832 bytes <span class="share">30\.76% \(~46\.15%\)<\/span><span class="meter" aria-hidden="true"><i class="exact" style="width:30\.76%"><\/i><i class="fuzzy" style="width:15\.39%"><\/i><\/span><\/dd>/);
  assert.match(html, /^<dl class="spec"><div><dt>rom<\/dt>[\s\S]*<div class="branch"><dt>header<\/dt>[\s\S]*<div class="branch last"><dt>blobs<\/dt>[\s\S]*<div><dt>functions<\/dt>/);
  assert.doesNotMatch(html, /<a |<dt>(source|fuzzy|unknown|platform|identified|texture)/);
});

test('tabs: one per version in the listed order, labelled by cartridge ID, only the selected one selected and focusable', () => {
  const html = tabsHtml(parseProgress(progress, ['us', 'eu']), 'us', '0');
  assert.match(html, /^<div class="tabs" role="tablist" aria-label="rom version">/);
  const tabs = [...html.matchAll(/<button [^>]*data-version="([^"]+)" aria-selected="(true|false)"[^>]*tabindex="(-?\d)"><span class="tab-id">([^<]+)<\/span><span class="tab-v">([^<]+)<\/span>/g)].map((m) => m.slice(1));
  assert.deepEqual(tabs, [['us', 'true', '0', 'nus-nxxe-1', 'us'], ['eu', 'false', '-1', 'nus-nxxp-0', 'eu']]);
});

test('the breakdown is one bar of text-free part buttons, header block first, leaving the rest of the ROM empty', () => {
  const [us, eu] = parseProgress(progress, ['us', 'eu']);
  const html = breakdownHtml(us);
  assert.match(html, /<div class="bar"><span class="parts"><button type="button" class="part part-header" data-part="header"[^>]*><\/button>/);
  assert.doesNotMatch(html.split('<p class="parts-key">')[0], />[a-z]/);
  const parts = [...html.matchAll(/class="part part-(\w+)" data-part="\w+" style="width:([\d.]+)%"/g)].map((m) => [m[1], Number(m[2])]);
  assert.deepEqual(parts.map(([k]) => k), ['header', 'code', 'data', 'blobs']);
  assert.ok(Math.abs(parts.reduce((a, [, w]) => a + w, 0) - ((4096 + 832 + 256 + 6208) / 131072) * 100) < 0.01);
  assert.match(html, /blobs <b>4\.7 %<\/b>/);
  assert.doesNotMatch(html, /unknown|platform/);
  assert.deepEqual([...breakdownHtml(eu).matchAll(/data-part="(\w+)" style/g)].map((m) => m[1]), ['header', 'code']);
  assert.equal(percentOf(1, 100000), '< 0.1 %');
  assert.equal(percentOf(0, 10), '0.0 %');
});

test('header rows are parsed fields in hex and words only, never bytes', () => {
  const [us] = parseProgress(progress, ['us']);
  assert.deepEqual(headerRows(us.header), [
    ['size', '4,096 bytes'], ['internal name', 'Example Game'], ['game id', 'NXXE'], ['country', 'North America'], ['version', '1'], ['release', 'libultra 2.0K'],
    ['entry point', '0x80000400'], ['clock rate', '0x0000000F'], ['pi latency', '0x40'], ['pi pulse width', '0x12'], ['pi page size', '7'], ['pi release', '3'],
    ['crc1', '0x12345678'], ['crc2', '0x9ABCDEF0'],
  ]);
});

test('docsFolder reads the docs field of progress.json, defaults to docs and refuses a folder outside the repo', () => {
  assert.equal(docsFolder({ ...progress, docs: 'Docs' }), 'Docs');
  assert.equal(docsFolder({ ...progress, docs: 'site/maps' }), 'site/maps');
  assert.equal(docsFolder({ schema: 2, carts: [] }), 'docs');
  for (const bad of ['', '..', '../x', '/etc', 'a//b', 'a/../b', 'a b', 7, null]) {
    assert.throws(() => docsFolder({ ...progress, docs: bad }), /docs is not a folder/);
  }
});

test('every version map is its own file on main, and parseMap reads only a schema 1 map file', () => {
  assert.equal(mapUrl('Org/game-one', 'us-rev1'), 'https://raw.githubusercontent.com/Org/game-one/main/docs/map-us-rev1.json');
  assert.equal(mapUrl('Org/game-one', 'us-rev1', 'Docs'), 'https://raw.githubusercontent.com/Org/game-one/main/Docs/map-us-rev1.json');
  assert.equal(mapUrl('Org/game-one', 'us-rev1', docsFolder(progress)), 'https://raw.githubusercontent.com/Org/game-one/main/docs/map-us-rev1.json');
  assert.equal(parseMap(maps.eu).items.length, 2);
  assert.throws(() => parseMap({ ...maps.us, schema: undefined }), /not schema 1/);
  assert.throws(() => parseMap(undefined), /not schema 1/);
  assert.equal('map' in progress || 'maps' in progress, false);
});

test('parseMap lists every function, data span, platform span and blob in ROM order, each blob by its kind', () => {
  const model = parseMap(maps.us);
  assert.deepEqual(model.items.map((i) => [i.kind, i.name, i.rom, i.size]), [
    ['platform', 'platform', 0, 0x1000], ['code', 'func_80000400', 0x1000, 256], ['data', 'data', 0x1100, 256], ['code', 'step', 0x3f00, 512],
    ['blobs', 'tex_a', 0x8000, 4096], ['blobs', 'snd_a', 0x9000, 2048], ['blobs', 'over', 0xc000, 128], ['code', 'func_80000900', 0xc040, 64],
  ]);
  assert.deepEqual(model.items.find((i) => i.name === 'step'), { kind: 'code', rank: 'code', name: 'step', rom: 0x3f00, size: 512, percent: 87.5, path: 'src/a.c', line: 40 });
  assert.equal(model.rows.length, 8);
  assert.deepEqual(model.items.find((i) => i.name === 'tex_a'), { kind: 'blobs', rank: 'blobs', name: 'tex_a', rom: 0x8000, size: 4096, type: 'texture' });
});

test('the map pieces partition the ROM: code, data, platform, blobs and unknown add up to the cart, and code outranks a blob', () => {
  const model = parseMap(maps.us);
  const bytes = Object.fromEntries(['code', 'data', 'platform', 'blobs', 'unknown'].map((k) => [k, Math.round(layerBytes(model, k))]));
  assert.deepEqual(bytes, { code: 832, data: 256, platform: 4096, blobs: 6208, unknown: 119680 });
  assert.equal(Object.values(bytes).reduce((a, b) => a + b, 0), maps.us.rom_size);
  // The 0xC000 row: the blob keeps 0xC000-0xC040, the function wins 0xC040-0xC080.
  const row = model.rows[3].slices.map((s) => [s.f < 0 ? 'unknown' : model.items[s.f].name, s.left, s.width]);
  assert.deepEqual(row, [['over', 0, 64 / 16384], ['func_80000900', 64 / 16384, 64 / 16384], ['unknown', 128 / 16384, 1 - 128 / 16384]]);
  // A function over two rows is two slices of one item.
  const step = model.items.findIndex((i) => i.name === 'step');
  assert.deepEqual([model.rows[0], model.rows[1]].map((r) => r.slices.filter((s) => s.f === step).length), [1, 1]);
});

test('parseMap refuses malformed input instead of drawing a wrong map', () => {
  assert.throws(() => parseMap(undefined), /not schema 1/);
  assert.throws(() => parseMap({ ...maps.us, fns: [['f', 0x1ffff, 16, 50, null, null]] }), /outside the ROM/);
  assert.throws(() => parseMap({ ...maps.us, fns: [['f', 0, 16, 101, null, null]] }), /map function f/);
  const blob = (row) => () => parseMap({ ...maps.us, blobs: [row] });
  for (const row of [['b', 0, 16, 'decoded', 'texture'], ['b', 0, 16], 'b', null]) assert.throws(blob(row), /is not \[name, start, size, kind\]/);
  assert.throws(blob(['', 0, 16, 'x']), /has no name/);
  assert.throws(blob(['b', 0, 16, '']), /has no kind/);
  assert.throws(blob(['b', 0, 16, 7]), /has no kind/);
  assert.throws(blob(['b', 0x1ffff, 16, 'x']), /outside the ROM/);
  assert.throws(() => parseMap({ ...maps.us, spans: { data: [[8, 4]], platform: [] } }), /outside the ROM/);
  assert.throws(() => parseMap({ ...maps.us, spans: {} }), /spans.data is not a list/);
});

test('mapHtml draws code only: heat per function, no data, platform, blob or unknown slice, and a row without code is dropped', () => {
  const model = parseMap(maps.us);
  const html = mapHtml(model);
  const rows = [...html.matchAll(/<span class="off">(0x[0-9A-F]+)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(rows, ['0x000000', '0x004000', '0x00C000']);
  assert.match(html, /<div class="row"><span class="off">0x000000<\/span><span class="track"><i class="exact s" data-f="1" style="left:25%;width:1.563%"><\/i><i class="fuzzy s" data-f="3" style="left:98.438%;width:1.563%;--p:87.5%"><\/i>/);
  assert.match(html, /<i class="none" data-f="7" style="left:0.391%;width:0.391%"><\/i>/);
  assert.doesNotMatch(html, /unknown|blob|data s|platform/);
});

test('mapData indexes files and lines for functions', () => {
  const model = parseMap(maps.us);
  const data = mapData(model, 'Org/game-one');
  assert.deepEqual(data.units, ['src/a.c']);
  assert.deepEqual(data.fns[1], ['func_80000400', 0, 100, 256, 0x1000, 3, null]);
  assert.match(figureInner(model, 'Org/game-one'), /^<p class="readout" hidden><\/p>\n<script type="application\/json" class="map-data">/);
});

test('the legend is one 0 % to 100 % scale with no layer checkboxes or blob key', () => {
  const html = legend();
  assert.match(html, /<i class="none"><\/i><i class="fuzzy"><\/i><i class="exact"><\/i><span>0 %<\/span><span>100 %<\/span>/);
  assert.doesNotMatch(html, /checkbox|blob/);
});

test('a game without blobs still parses its numbers and draws only code on the map', () => {
  const [cart] = parseProgress(progressTwo, ['us']);
  assert.deepEqual([cart.blobs.total, cart.header.bytes, cart.romSize], [0, 4096, 65536]);
  const model = parseMap(mapTwo);
  assert.equal(model.rows.length, 4);
  const html = mapHtml(model);
  for (const cls of ['exact', 'none']) assert.match(html, new RegExp(`<i class="${cls}[ "]`));
  assert.doesNotMatch(html, /class="(blob|data|platform|unknown)/);
});

const code = `int other(void) { return 1; }
/* } */
static int step(int x) {
  char c = '}';
  if (x) { return 0x10; }
  return "}"[0];
}
int after(void) { return 2; }`;

test('functionLines runs from the line to the closing brace and ignores braces in comments and literals', () => {
  assert.equal(functionLines(code, 3), code.split('\n').slice(2, 7).join('\n'));
  assert.equal(functionLines(code, 1), 'int other(void) { return 1; }');
  assert.equal(functionLines(code, 99), null);
  assert.equal(functionLines('int f(void) {', 1), null);
});

test('highlightC wraps keywords, numbers, strings, comments and preprocessor lines and escapes the rest', () => {
  assert.equal(highlightC('#include "a.h"\nif (a < 0x10) /* x */ return "s";'),
    '<span class="tp">#include &quot;a.h&quot;</span>\n<span class="tk">if</span> (a &lt; <span class="tn">0x10</span>) <span class="tc">/* x */</span> <span class="tk">return</span> <span class="ts">&quot;s&quot;</span>;');
});

test('detailHtml shows the summary and the C, each only when present; sourceUrl links the line', () => {
  assert.equal(detailHtml({}), '');
  assert.equal(detailHtml({ summary: 'adds <1>' }), '<p class="fn-what">adds &lt;1&gt;</p>');
  assert.match(detailHtml({ code: 'return 1;' }), /^<section class="fn-c"><h3>c<\/h3><pre><span class="tk">return<\/span> <span class="tn">1<\/span>;<\/pre><\/section>$/);
  assert.equal(sourceUrl('Org/g', 'src/a.c', 3), 'https://github.com/Org/g/blob/main/src/a.c#L3');
});

test('anchorId is the repo name and version, lower case, as the game READMEs link it', () => {
  assert.equal(anchorId('AbuN64/ragewars-decomp', 'us-rev1'), 'ragewars-decomp-us-rev1');
  assert.equal(anchorId('AbuN64/BattleTanx-Decomp', 'us'), 'battletanx-decomp-us');
});

test('dotted disc revisions survive map links and tab selection', () => {
  assert.equal(mapUrl('Org/game', 'us-2.0'), 'https://raw.githubusercontent.com/Org/game/main/docs/map-us-2.0.json');
  assert.equal(versionFromHash('#game-us-1.1', 'Org/game', ['us-2.0', 'us-1.1']), 'us-1.1');
});

test('versionFromHash picks the listed version a hash names and nothing else', () => {
  const versions = ['de', 'us', 'us-rev1'];
  const repo = 'AbuN64/ragewars-decomp';
  assert.equal(versionFromHash('#ragewars-decomp-us-rev1', repo, versions), 'us-rev1');
  assert.equal(versionFromHash('#ragewars-decomp-us', repo, versions), 'us');
  assert.equal(versionFromHash('#RageWars-Decomp-DE', repo, versions), 'de');
  assert.equal(versionFromHash('#battletanx-decomp-us', repo, versions), null);
  assert.equal(versionFromHash('#ragewars-decomp-eu', repo, versions), null);
  assert.equal(versionFromHash('', repo, versions), null);
  assert.equal(versionFromHash('#%E0%A4%A', repo, versions), null);
});

test('a part of the bar opens one fact per row: size, share of the ROM, and how much is done', () => {
  const [us] = parseProgress(progress, ['us']);
  assert.deepEqual(partRows(us, 'header'), headerRows(us.header));
  const rows = partRows(us, 'blobs');
  assert.deepEqual(rows.map(([k]) => k), ['size', 'share of rom', 'decoded', 'decoded share']);
  assert.ok(rows.every(([, v]) => !/·|,\s[a-z]/.test(v)));
});

test('percents are cut at two decimals as the READMEs cut them, never rounded up', () => {
  assert.equal(floorPct(2418, 2669), 90.59);
  assert.equal(floorPct(9999999, 10000000), 99.99);
  assert.equal(floorPct(0, 0), 100);
  assert.equal(progressText({ done: 706123, reach: 1315511, total: 8388608 }), '8.41% (~15.68%)');
});

test('the all versions line adds every cart of the repo and draws exact then fuzzy', () => {
  const sum = allProgress(progress);
  assert.deepEqual(sum, { done: 8704 + 4352, reach: 8832 + 4352, total: 131072 + 65536 });
  assert.match(summaryHtml(sum), /^<p class="summary"><b>6\.64% \(~6\.70%\)<\/b> 13,056 of 196,608 bytes<\/p><span class="meter"/);
});

test('a cart without exact and fuzzy counts or a cartridge name is refused', () => {
  const cart = progress.carts[1];
  const read = (change) => parseProgress({ schema: 2, carts: [{ ...cart, ...change }] }, ['us']);
  assert.throws(() => read({ code: { matched: 1, total: 2 } }), /code\.exact is not a count/);
  assert.throws(() => read({ code: { exact: 256, fuzzy: 128, total: 832 } }), /code\.packed is missing/);
  assert.throws(() => read({ data: { exact: 256, fuzzy: 0, total: 256 } }), /data\.packed is missing/);
  assert.throws(() => read({ packed_rom: undefined }), /packed_rom is missing/);
  assert.throws(() => read({ blobs: { decoded: 4096, total: 6208 } }), /blobs\.estimate is not a count/);
  assert.throws(() => read({ code: { exact: 2, fuzzy: 1, total: 2 } }), /over total/);
  assert.throws(() => read({ cartridge_id: undefined }), /names no cartridge/);
});

test('a disc cart validates its ELF header and shows its fields as rows, with no cartridge fields', () => {
  const [disc] = parseProgress(progressDisc, ['us']);
  assert.equal(disc.id, 'SLUS-20090');
  assert.deepEqual(disc.header, progressDisc.carts[0].header);
  assert.deepEqual(headerRows(disc.header), [
    ['size', '1,024 bytes'], ['internal name', 'TIMESPLITTERS'], ['game id', 'SLUS-20090'], ['country', 'North America'], ['release', '2.00'],
    ['entry point', '0x00100008'], ['sections', '40'], ['segments', '3'],
  ]);
  assert.deepEqual(partRows(disc, 'header'), headerRows(disc.header));
  assert.deepEqual(specRows(disc)[1].slice(0, 3), ['disc', '1,134 / 2,352,000 bytes', 0]);
  const cart = progressDisc.carts[0];
  const bad = (change) => parseProgress({ ...progressDisc, carts: [{ ...cart, ...change }] }, ['us']);
  assert.throws(() => bad({ kind: 'tape' }), /kind is unknown/);
  assert.throws(() => bad({ header: { ...cart.header, kind: undefined } }), /header is malformed/);
  assert.throws(() => bad({ header: { ...cart.header, sections: '40' } }), /sections is not a count/);
  assert.throws(() => bad({ header: { ...cart.header, segments: -1 } }), /segments is not a count/);
  assert.throws(() => bad({ header: { ...cart.header, entry_point: 2 ** 32 } }), /entry_point is not 32 bits/);
  assert.throws(() => bad({ header: { ...cart.header, name: 7 } }), /name is not text/);
  assert.throws(() => bad({ rom_size: 3000 }), /parts are over rom_size/);
  assert.throws(() => bad({ header: progress.carts[0].header }), /header is malformed/);
});

test('a disc shows its size, the five bars, its linking bytes by kind and its programs', () => {
  const [disc] = parseProgress(progressDisc, ['us']);
  const rows = specRows(disc);
  assert.deepEqual(rows[0], ['disc size', '2,352,000 bytes (cd, 1,000 sectors of 2,352)', 0, null]);
  assert.deepEqual(rows.filter((r) => r[3]).map((r) => r[0]), ['disc', 'code', 'data', 'blobs', 'functions', 'linking']);
  assert.deepEqual(rows.slice(-4).map(([k, v, depth]) => [k, v, depth]), [
    ['linking', '2,348,500 / 2,352,000 bytes', 0],
    ['filler', '2,000,000 bytes', 1],
    ['programs', '348,400 bytes', 1],
    ['alignment', '100 bytes', 2],
  ]);
  const html = specHtml(disc);
  assert.match(html, /<details class="programs"><summary>programs: 2 files, 2,300 bytes<\/summary>/);
  assert.match(html, /<dt>MODULES\/PADMAN\.IRX<\/dt><dd>300 bytes, r3000, code 100, data 100, linking 100<\/dd>/);
  assert.doesNotMatch(html, /n\/a/i);
});

test('a cartridge shows the five bars with no disc rows, and an empty bucket reads 100.00% of 0', () => {
  const [eu] = parseProgress(progress, ['eu']);
  const rows = specRows(eu);
  assert.deepEqual(rows.filter((r) => r[3]).map((r) => r[0]), ['rom', 'code', 'data', 'blobs', 'functions', 'linking']);
  assert.deepEqual(rows.find(([k]) => k === 'blobs').slice(1, 2), ['0 / 0 bytes']);
  assert.equal(progressText(rows.find(([k]) => k === 'blobs')[3]), '100.00%');
  const html = specHtml(eu) + stagesHtml(eu);
  assert.doesNotMatch(html, /n\/a|<details|disc/i);
});

test('the all versions line reads a disc through the same checks', () => {
  assert.deepEqual(allProgress(progressDisc), { done: 1134, reach: 1134, total: 2352000 });
});

test('a disc that does not add up, or lacks a whole disc field, is refused', () => {
  const cart = progressDisc.carts[0];
  const bad = (change) => () => parseProgress({ ...progressDisc, carts: [{ ...cart, ...change }] }, ['us']);
  const [first, second] = cart.programs;
  assert.throws(bad({ container: undefined }), /container is missing/);
  assert.throws(bad({ container: { ...cart.container, total: 2348501 } }), /parts are over rom_size/);
  assert.throws(bad({ container: { ...cart.container, total: 2348499 } }), /do not fill the disc/);
  assert.throws(bad({ disc: undefined }), /disc is missing/);
  assert.throws(bad({ disc: { ...cart.disc, sectors: 999 } }), /sectors are not rom_size/);
  assert.throws(bad({ disc: { ...cart.disc, media: '' } }), /disc\.media is not text/);
  assert.throws(bad({ programs: [] }), /programs is missing/);
  assert.throws(bad({ programs: [{ ...first, size: 1999 }, second] }), /does not add up to its size/);
  assert.throws(bad({ programs: [first] }), /do not add up to code and data/);
  assert.throws(bad({ container: { ...cart.container, kinds: undefined } }), /container\.kinds is missing/);
  assert.throws(bad({ container: { ...cart.container, kinds: { filler: 1 } } }), /kinds do not add up to image/);
  assert.throws(bad({ container: { ...cart.container, alignment: { code: 0, data: 0 } } }), /does not add up to its total/);
});

test('a cartridge without its container bytes is refused', () => {
  assert.throws(() => parseProgress({ ...progress, carts: [{ ...progress.carts[1], container: undefined }] }, ['us']), /container is missing/);
});

test('a cart with no kind is still an N64 cartridge and its header rows are unchanged', () => {
  const [us] = parseProgress(progress, ['us']);
  assert.equal(us.kind, undefined);
  assert.equal(headerRows(us.header).length, 14);
});

const usWith = (change) => parseProgress({ ...progress, carts: [{ ...progress.carts[1], ...change }] }, ['us'])[0];

test('estimated blobs show after exact in the ~ style in the ROM, blobs row and dialog, and never count as done', () => {
  const cart = usWith({ blobs: { decoded: 4096, estimate: 1024, total: 6208 } });
  const rows = specRows(cart).map(([k, v, , p]) => [k, v, p && progressText(p)]);
  assert.deepEqual(rows[0], ['rom', '8,704 / 131,072 bytes', '6.64% (~7.51%)']);
  assert.deepEqual(rows[4], ['blobs', '4,096 / 6,208 bytes', '65.97% (~82.47%)']);
  assert.match(specHtml(cart), /65\.97% \(~82\.47%\)<\/span><span class="meter" aria-hidden="true"><i class="exact" style="width:65\.97%"><\/i><i class="fuzzy" style="width:16\.50%"><\/i>/);
  assert.deepEqual(partRows(cart, 'blobs').slice(2), [['decoded', '4,096 bytes'], ['decoded share', '65.97% (~82.47%)']]);
  assert.deepEqual(decompStages(cart)[0].detail, '65.97 %');
  assert.equal(decompStages(usWith({ blobs: { decoded: 4096, estimate: 2112, total: 6208 } }))[0].state, 'active');
});

test('blobs.estimate is a count that fits in the blobs left after exact', () => {
  assert.throws(() => usWith({ blobs: { decoded: 4096, estimate: 2113, total: 6208 } }), /decoded and estimate are over total/);
  for (const estimate of [-1, '1', null]) {
    assert.throws(() => usWith({ blobs: { decoded: 0, estimate, total: 6208 } }), /blobs\.estimate is not a count/);
  }
});

test('packed data counts as data but not as bytes of the ROM', () => {
  const data = { exact: 1256, fuzzy: 0, total: 1256, packed: { exact: 1000, total: 1000 } };
  const fits = 4096 + 832 + 256 + 6208;
  const cart = usWith({ data, rom_size: fits });
  const unpacked = { ...data, packed: { exact: 0, total: 0 } };
  assert.throws(() => usWith({ data: unpacked, rom_size: fits }), /parts are over rom_size/);
  assert.throws(() => usWith({ data, rom_size: fits - 1 }), /parts are over rom_size/);
  const rows = specRows(cart);
  assert.equal(rows[0][1], `8,704 / ${fits.toLocaleString('en-US')} bytes`);
  assert.equal(rows[3][1], '1,256 / 1,256 bytes');
  assert.match(breakdownHtml(cart), new RegExp(`part-data" data-part="data" style="width:${((256 / fits) * 100).toFixed(3)}%"`));
  assert.deepEqual(partRows(cart, 'data'), [['size', '1,256 bytes'], ['share of rom', percentOf(256, fits)], ['matched', '1,256 bytes'], ['matched share', '100.00%']]);
});

test('data.packed is refused when it is malformed or does not fit in data', () => {
  const read = (packed) => usWith({ data: { exact: 100, fuzzy: 0, total: 256, packed } });
  assert.throws(() => read(null), /data\.packed is missing/);
  assert.throws(() => read({ exact: 0 }), /data\.packed\.total is not a count/);
  assert.throws(() => read({ total: 0 }), /data\.packed\.exact is not a count/);
  for (const packed of [{ exact: 11, total: 10 }, { exact: 101, total: 200 }, { exact: 0, total: 157 }]) {
    assert.throws(() => read(packed), /data\.packed does not fit in data/);
  }
});

test('packed code and compressed blocks: ROM sums take the block credit, never the unpacked code', () => {
  const code = { exact: 2256, fuzzy: 628, total: 3832, packed: { exact: 2000, fuzzy: 500, total: 3000 } };
  const packed_rom = { exact: 600, fuzzy: 150, total: 1000 };
  const fits = 4096 + 832 + 256 + 1000 + 6208;
  const cart = usWith({ code, packed_rom, rom_size: fits });
  assert.throws(() => usWith({ code, packed_rom, rom_size: fits - 1 }), /parts are over rom_size/);
  const rows = specRows(cart).map(([k, v]) => [k, v]);
  assert.deepEqual(rows[0], ['rom', `9,304 / ${fits.toLocaleString('en-US')} bytes`]);
  assert.deepEqual(rows[2], ['code', '2,256 / 3,832 bytes']);
  assert.deepEqual(rows[4], ['packed', '600 / 1,000 bytes']);
  assert.match(breakdownHtml(cart), new RegExp(`part-code" data-part="code" style="width:${((832 / fits) * 100).toFixed(3)}%"`));
  assert.deepEqual(partRows(cart, 'packed').slice(2), [['matched', '600 bytes'], ['matched share', '60.00% (~75.00%)']]);
  assert.throws(() => usWith({ code: { ...code, packed: { exact: 2257, fuzzy: 0, total: 3000 } } }), /code\.packed does not fit in code/);
});

test('decompStages declares the four standardized phases starting with Blobs and computes state from schema 2 metrics', () => {
  assert.deepEqual(
    DECOMP_STAGES.map((s) => [s.number, s.id, s.name]),
    [
      [0, 'blobs', 'Phase 0 Blobs'],
      [1, 'map', 'Phase 1 Map'],
      [2, 'data', 'Phase 2 Data'],
      [3, 'code', 'Phase 3 Code'],
    ],
  );

  // Phase 0 Blobs active: early disc cart with undecoded blobs and partial mapping.
  const [disc] = parseProgress(progressDisc, ['us']);
  assert.deepEqual(
    decompStages(disc).map((s) => [s.id, s.state, s.detail]),
    [
      ['blobs', 'active', '0.00 %'],
      ['map', 'pending', '20 fns'],
      ['data', 'pending', '2.00 %'],
      ['code', 'pending', '10.00 %'],
    ],
  );

  // Phase 2 Data active: blobs 100%, map complete, data at 99.69%, code 100%.
  const stage2Cart = {
    ...disc,
    romSize: 8388608,
    header: { ...disc.header, bytes: 20192 },
    functions: { exact: 4355, fuzzy: 0, total: 4355 },
    data: { exact: 235940, fuzzy: 0, total: 236664, packed: { exact: 0, total: 0 } },
    blobs: { decoded: 6998140, estimate: 0, total: 6998140 },
    code: { exact: 1133540, fuzzy: 0, total: 1133540, packed: { exact: 0, fuzzy: 0, total: 0 } },
  };
  assert.deepEqual(
    decompStages(stage2Cart).map((s) => [s.id, s.state, s.detail]),
    [
      ['blobs', 'done', '100.00 %'],
      ['map', 'done', '4,355 fns'],
      ['data', 'active', '99.69 %'],
      ['code', 'done', '100.00 %'],
    ],
  );

  // Phase 0 Blobs active while map and data are already complete: blobs 65.97%, code 30.76% exact.
  const [us, eu] = parseProgress(progress, ['us', 'eu']);
  assert.deepEqual(
    decompStages(us).map((s) => [s.id, s.state, s.detail]),
    [
      ['blobs', 'active', '65.97 %'],
      ['map', 'done', '3 fns'],
      ['data', 'done', '100.00 %'],
      ['code', 'pending', '30.76 %'],
    ],
  );

  // Phase 3 Code active: no blobs, map done, data 100%, code 66.7%.
  const [two] = parseProgress(progressTwo, ['us']);
  assert.deepEqual(
    decompStages(two).map((s) => [s.id, s.state, s.detail]),
    [
      ['blobs', 'done', '100.00 %'],
      ['map', 'done', '3 fns'],
      ['data', 'done', '100.00 %'],
      ['code', 'active', '66.66 %'],
    ],
  );

  // All four phases done.
  assert.deepEqual(
    decompStages(eu).map((s) => [s.id, s.state]),
    [
      ['blobs', 'done'],
      ['map', 'done'],
      ['data', 'done'],
      ['code', 'done'],
    ],
  );
});

test('stagesHtml renders a compact horizontal four-phase timeline with aria-current on the active step', () => {
  const [us] = parseProgress(progress, ['us']);
  const html = stagesHtml(us);
  assert.match(html, /^<ol class="stages" aria-label="decompilation stages">/);
  assert.match(html, /<\/ol>$/);
  const items = [...html.matchAll(/<li class="stage stage-(\w+)" data-stage="(\w+)"([^>]*)><span class="stage-dot" aria-hidden="true"><\/span><span class="stage-name">([^<]+)<\/span><span class="stage-meta">([^<]+)<\/span><\/li>/g)].map((m) => m.slice(1));
  assert.deepEqual(items.map(([st, id, , name, meta]) => [st, id, name, meta]), [
    ['active', 'blobs', 'Phase 0 Blobs', '65.97 %'],
    ['done', 'map', 'Phase 1 Map', '3 fns'],
    ['done', 'data', 'Phase 2 Data', '100.00 %'],
    ['pending', 'code', 'Phase 3 Code', '30.76 %'],
  ]);
  assert.equal((html.match(/aria-current="step"/g) || []).length, 1);
  assert.match(items[0][2], /aria-current="step"/);
});
