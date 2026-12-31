// Cake unbake data and markup for the page script, which fetches each repo's published progress.json from main on every
// visit. Pure: no DOM, no fetch, so the tests run it in node.
//   progress.json   {schema:2, carts:[{id, cartridge_id, version, rom_size,
//                     code:{exact,fuzzy,total,packed:{exact,fuzzy,total}},
//                     data:{exact,fuzzy,total,packed:{exact,total}}, packed_rom:{exact,fuzzy,total},
//                     blobs:{decoded,estimate,total}, functions:{exact,fuzzy,total},
//                     header:{bytes, pi:{release,page_size,pulse_width,latency}, clock_rate, entry_point, release,
//                     crc1, crc2, name, game_id, country, version}, container:{total}}]}
//                   Every field is required. The repo READMEs are written from the same file, and every number, percent
//                   and bar here follows their rules: exact counts as done, fuzzy is shown after it, percents are cut
//                   (never rounded) at two decimals. A disc names its cartridge in `id`, a cartridge in `cartridge_id`.
//                   `blobs.estimate` is bytes only a decoder or token replay accepted, shown after exact like fuzzy.
//                   `code.packed` and `data.packed` are the parts of code and data the ROM holds only compressed: they
//                   count as code and data, but sums over the ROM leave them out. `packed_rom` is the ROM bytes of the
//                   compressed blocks, credited in the proportion of their unpacked bytes that match.
//                   The parts (header block, unpacked code and data, compressed blocks, blobs) never add up to more than
//                   rom_size; what they leave is simply not covered. `header` is the header block's byte count (cartridge header and
//                   boot code) and the parsed cartridge header fields, never bytes.
//                   `container.total` is the format and linker bytes, shown as the linking bar. It is not a part of the
//                   breakdown. Code, data, compressed blocks, blobs and container never add up to more than rom_size.
//                   A disc cart has "kind":"disc" and header {kind:"elf", bytes, entry_point, name, game_id, country, release,
//                   sections, segments}. Its rom_size is the whole disc, which code, data, compressed blocks, blobs and
//                   container fill exactly. It also carries
//                     disc:{media, sector, sectors}, sector times sectors being rom_size,
//                     programs:[{path, processor, size, code, data, container}], each adding up to its size, their code and
//                     data to the cart's,
//                     container:{total, image, alignment:{code,data}, slack:{code,data}, kinds:{<name>: bytes}}, the kinds
//                     adding up to image, and image, alignment and slack to total.
//                   An empty bucket (0 of 0) reads 100.00%: nothing is left to match.
//   docs/map-<version>.json   {schema:1, version, rom_size, fns:[[name, rom, size, percent, path, line]],
//                   blobs:[[name, rom, size, kind]], spans:{data:[[from,to]], platform:[[from,to]]}}
//                   one per version, fetched when its tab is first shown.
//                   percent: fuzzy percent 0..100. A blob row has exactly those four fields. Anything but schema 2 of
//                   progress.json and schema 1 of the map is rejected.
//   <path>          the C file at main; a function's source is its text from `line` to its closing brace
//   progress.json may also carry `docs`, the folder of the map files below (default `docs`, read by docsFolder)

export const BYTES_PER_ROW = 16384;
const SEPARATED = 0.006;

export function rawUrl(repo, path) {
  return `https://raw.githubusercontent.com/${repo}/main/${path}`;
}

export function sourceUrls(repo) {
  return { progress: rawUrl(repo, 'progress.json') };
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const e = escapeHtml;
const n = (value) => value.toLocaleString('en-US');
const pct = (value) => `${value.toFixed(2)}%`;
const hex = (value, digits = 6) => `0x${value.toString(16).toUpperCase().padStart(digits, '0')}`;
const share = (fraction) => `${(fraction * 100).toFixed(3).replace(/\.?0+$/, '')}%`;
const whole = (value, what) => {
  if (!Number.isInteger(value) || value < 0) throw new TypeError(`progress.json: ${what} is not a count`);
  return value;
};
const bucket = (row, what) => {
  if (!row || typeof row !== 'object') throw new TypeError(`progress.json: ${what} is missing`);
  const out = { exact: whole(row.exact, `${what}.exact`), fuzzy: whole(row.fuzzy, `${what}.fuzzy`), total: whole(row.total, `${what}.total`) };
  if (out.exact + out.fuzzy > out.total) throw new TypeError(`progress.json: ${what} exact and fuzzy are over total`);
  return out;
};
const packedPart = (row, what) => {
  if (!row || typeof row !== 'object') throw new TypeError(`progress.json: ${what} is missing`);
  return { exact: whole(row.exact, `${what}.exact`), total: whole(row.total, `${what}.total`) };
};
const codeBucket = (row) => {
  const out = bucket(row, 'code');
  const packed = bucket(row.packed, 'code.packed');
  if (packed.exact > out.exact || packed.fuzzy > out.fuzzy || packed.total > out.total || out.exact - packed.exact + out.fuzzy - packed.fuzzy > out.total - packed.total) throw new TypeError('progress.json: code.packed does not fit in code');
  return { ...out, packed };
};
const dataBucket = (row) => {
  const out = bucket(row, 'data');
  const packed = packedPart(row.packed, 'data.packed');
  if (packed.exact > packed.total || packed.exact > out.exact || packed.total - packed.exact > out.total - out.exact) throw new TypeError('progress.json: data.packed does not fit in data');
  return { ...out, packed };
};

// The percent the READMEs print: cut at two decimals, never rounded up; nothing of nothing is 100, as nothing is left.
export function floorPct(part, total) {
  return total ? Math.floor((10000 * part) / total) / 100 : 100;
}

// "7.50% (~14.78%)": the exact share, then the share with fuzzy when it differs.
export function progressText({ done, reach, total }) {
  const exact = pct(floorPct(done, total));
  const fuzzy = pct(floorPct(reach, total));
  return exact === fuzzy ? exact : `${exact} (~${fuzzy})`;
}

// One bar: the exact share, then the fuzzy share after it, on an empty track.
export function meterHtml({ done, reach, total }) {
  const exact = floorPct(done, total);
  const fuzzy = floorPct(reach, total) - exact;
  return `<span class="meter" aria-hidden="true"><i class="exact" style="width:${pct(exact)}"></i><i class="fuzzy" style="width:${pct(fuzzy)}"></i></span>`;
}

// The cartridge a cart is: a disc's `id`, a cartridge's `cartridge_id`.
export function cartName(cart) {
  const name = cart.kind === 'disc' ? cart.id : cart.cartridge_id;
  if (typeof name !== 'string' || !name) throw new TypeError(`progress.json: ${cart.version} names no cartridge`);
  return name;
}

const counted = (bucket_) => ({ done: bucket_.exact, reach: bucket_.exact + bucket_.fuzzy, total: bucket_.total });

const blobsProgress = ({ decoded, estimate, total }) => ({ done: decoded, reach: decoded + estimate, total });

// The code and data bytes that are bytes of the ROM, so all but the packed ones.
const romCode = (code) => ({ exact: code.exact - code.packed.exact, fuzzy: code.fuzzy - code.packed.fuzzy, total: code.total - code.packed.total });
const romData = (data) => ({ exact: data.exact - data.packed.exact, total: data.total - data.packed.total });

// Bytes of the whole ROM: the header block, exact unpacked code and data, the credit of the compressed blocks and
// decoded blobs are done.
export function romProgress(cart) {
  const done = cart.header.bytes + romCode(cart.code).exact + romData(cart.data).exact + cart.packedRom.exact + cart.blobs.decoded;
  return { done, reach: done + romCode(cart.code).fuzzy + cart.data.fuzzy + cart.packedRom.fuzzy + cart.blobs.estimate, total: cart.romSize };
}

const named = (value, what) => {
  if (typeof value !== 'string' || !value) throw new TypeError(`progress.json: ${what} is not text`);
  return value;
};
const object = (value, what) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`progress.json: ${what} is missing`);
  return value;
};
const sum = (values) => values.reduce((a, b) => a + b, 0);

// The whole disc fields of a disc cart: the disc itself, its programs and the container split by kind.
function wholeDisc(cart, { romSize, code, data, container }) {
  const what = `${cart.version}`;
  const disc = object(cart.disc, `${what} disc`);
  const media = named(disc.media, `${what} disc.media`);
  const sector = whole(disc.sector, `${what} disc.sector`);
  const sectors = whole(disc.sectors, `${what} disc.sectors`);
  if (sector * sectors !== romSize) throw new TypeError(`progress.json: ${what} disc sectors are not rom_size`);
  if (!Array.isArray(cart.programs) || !cart.programs.length) throw new TypeError(`progress.json: ${what} programs is missing`);
  const programs = cart.programs.map((row, i) => {
    const at = `${what} programs[${i}]`;
    const program = object(row, at);
    const out = { path: named(program.path, `${at}.path`), processor: named(program.processor, `${at}.processor`) };
    for (const key of ['size', 'code', 'data', 'container']) out[key] = whole(program[key], `${at}.${key}`);
    if (out.code + out.data + out.container !== out.size) throw new TypeError(`progress.json: ${at} does not add up to its size`);
    return out;
  });
  if (sum(programs.map((p) => p.code)) !== code.total || sum(programs.map((p) => p.data)) !== data.total) throw new TypeError(`progress.json: ${what} programs do not add up to code and data`);
  const split = cart.container;
  const image = whole(split.image, `${what} container.image`);
  const kinds = Object.entries(object(split.kinds, `${what} container.kinds`)).map(([name, value]) => [name, whole(value, `${what} container.kinds.${name}`)]);
  const padding = (name) => {
    const row = object(split[name], `${what} container.${name}`);
    return whole(row.code, `${what} container.${name}.code`) + whole(row.data, `${what} container.${name}.data`);
  };
  const alignment = padding('alignment');
  const slack = padding('slack');
  if (sum(kinds.map(([, value]) => value)) !== image) throw new TypeError(`progress.json: ${what} container.kinds do not add up to image`);
  if (image + alignment + slack !== container) throw new TypeError(`progress.json: ${what} container does not add up to its total`);
  return { disc: { media, sector, sectors }, programs, kinds, alignment, slack };
}

// The carts of progress.json by version code, checked, for the versions the page lists. The ROM's parts must fit in it:
// header block + unpacked code and data + compressed blocks + blobs never exceed rom_size, nor do code, data, blocks,
// blobs and container, and decoded and estimated blobs together never exceed their total. A disc is filled exactly.
export function parseProgress(progress, versions) {
  if (!progress || progress.schema !== 2 || !Array.isArray(progress.carts)) throw new TypeError('progress.json is not schema 2');
  const byVersion = new Map();
  for (const cart of progress.carts) {
    const code = codeBucket(cart.code);
    const data = dataBucket(cart.data);
    const functions = bucket(cart.functions, 'functions');
    const packedRom = bucket(cart.packed_rom, 'packed_rom');
    const blobs = cart.blobs || {};
    const decoded = whole(blobs.decoded, 'blobs.decoded');
    const estimate = whole(blobs.estimate, 'blobs.estimate');
    const total = whole(blobs.total, 'blobs.total');
    const romSize = whole(cart.rom_size, 'rom_size');
    if (cart.kind !== undefined && cart.kind !== 'disc') throw new TypeError(`progress.json: ${cart.version} kind is unknown`);
    const head = cart.kind === 'disc' ? elfHeader(cart.header, cart.version) : header(cart.header, cart.version);
    if (decoded + estimate > total) throw new TypeError(`progress.json: ${cart.version} blobs decoded and estimate are over total`);
    if (romCode(code).total + romData(data).total + packedRom.total + total + head.bytes > romSize) throw new TypeError(`progress.json: ${cart.version} parts are over rom_size`);
    const container = whole(object(cart.container, `${cart.version} container`).total, `${cart.version} container.total`);
    const held = romCode(code).total + romData(data).total + packedRom.total + total + container;
    if (held > romSize) throw new TypeError(`progress.json: ${cart.version} parts are over rom_size`);
    if (cart.kind === 'disc' && held !== romSize) throw new TypeError(`progress.json: ${cart.version} parts do not fill the disc`);
    byVersion.set(cart.version, {
      ...(cart.kind === 'disc' ? wholeDisc(cart, { romSize, code, data, container }) : {}),
      container,
      version: String(cart.version),
      id: cartName(cart),
      romSize,
      code,
      data,
      packedRom,
      blobs: { decoded, estimate, total },
      header: head,
      functions,
    });
  }
  return versions.map((version) => {
    if (!byVersion.has(version)) throw new Error(`progress.json has no cart for ${version}`);
    return byVersion.get(version);
  });
}

// The README's "all" row: every version of the repo added up.
export function allProgress(progress) {
  const carts = parseProgress(progress, Array.isArray(progress?.carts) ? progress.carts.map((cart) => cart.version) : []);
  const sum = { done: 0, reach: 0, total: 0 };
  for (const cart of carts) {
    const one = romProgress(cart);
    for (const key of Object.keys(sum)) sum[key] += one[key];
  }
  return sum;
}

export function summaryHtml(sum) {
  return `<p class="summary"><b>${progressText(sum)}</b> ${n(sum.done)} of ${n(sum.total)} bytes</p>${meterHtml(sum)}`;
}

// The header fields of a disc's program (an ELF), checked the same way: no pi, crc or clock rate.
function elfHeader(row, version) {
  const what = `${version} header`;
  if (!row || typeof row !== 'object' || row.kind !== 'elf') throw new TypeError(`progress.json: ${what} is malformed`);
  const text = (value, field) => {
    if (typeof value !== 'string') throw new TypeError(`progress.json: ${what}.${field} is not text`);
    return value;
  };
  const entry = whole(row.entry_point, `${what}.entry_point`);
  if (entry > 0xffffffff) throw new TypeError(`progress.json: ${what}.entry_point is not 32 bits`);
  return {
    kind: 'elf',
    bytes: whole(row.bytes, `${what}.bytes`),
    entry_point: entry,
    name: text(row.name, 'name'),
    game_id: text(row.game_id, 'game_id'),
    country: text(row.country, 'country'),
    release: text(row.release, 'release'),
    sections: whole(row.sections, `${what}.sections`),
    segments: whole(row.segments, `${what}.segments`),
  };
}

// The header fields of a cart, checked: integers in range and strings, nothing else used.
function header(row, version) {
  const what = `${version} header`;
  if (!row || typeof row !== 'object' || !row.pi || typeof row.pi !== 'object') throw new TypeError(`progress.json: ${what} is malformed`);
  const u32 = (value, field) => {
    if (whole(value, `${what}.${field}`) > 0xffffffff) throw new TypeError(`progress.json: ${what}.${field} is not 32 bits`);
    return value;
  };
  const text = (value, field) => {
    if (typeof value !== 'string') throw new TypeError(`progress.json: ${what}.${field} is not text`);
    return value;
  };
  return {
    bytes: whole(row.bytes, `${what}.bytes`),
    pi: { release: whole(row.pi.release, `${what}.pi.release`), page_size: whole(row.pi.page_size, `${what}.pi.page_size`), pulse_width: whole(row.pi.pulse_width, `${what}.pi.pulse_width`), latency: whole(row.pi.latency, `${what}.pi.latency`) },
    clock_rate: u32(row.clock_rate, 'clock_rate'),
    entry_point: u32(row.entry_point, 'entry_point'),
    release: text(row.release, 'release'),
    crc1: u32(row.crc1, 'crc1'),
    crc2: u32(row.crc2, 'crc2'),
    name: text(row.name, 'name'),
    game_id: text(row.game_id, 'game_id'),
    country: text(row.country, 'country'),
    version: whole(row.version, `${what}.version`),
  };
}

// The numbers of one version: a disc's size first, then the ROM or disc (exact, decoded, block credit and the header
// block, of its size), its parts under it (depth 1, the last one marked), the functions and the linking bytes, which a
// disc splits by kind. What the parts do not cover is not a row. A row with a progress draws its percent and bar.
export function specRows(cart) {
  const bytes = (value) => `${n(value)} bytes`;
  const row = (name, progress, depth, unit = bytes) => [name, `${n(progress.done)} / ${unit(progress.total)}`, depth, progress];
  const { disc } = cart;
  const split = disc ? [...cart.kinds, ...[['alignment', cart.alignment], ['slack', cart.slack]].filter(([, value]) => value > 0)] : [];
  return [
    ...(disc ? [['disc size', `${bytes(cart.romSize)} (${disc.media}, ${n(disc.sectors)} sectors of ${n(disc.sector)})`, 0, null]] : []),
    row(disc ? 'disc' : 'rom', romProgress(cart), 0),
    ['header', bytes(cart.header.bytes), 1, null],
    row('code', counted(cart.code), 1),
    row('data', counted(cart.data), 1),
    ...(cart.packedRom.total > 0 ? [row('packed', counted(cart.packedRom), 1)] : []),
    row('blobs', blobsProgress(cart.blobs), 2),
    row('functions', counted(cart.functions), 0, n),
    row('linking', { done: cart.container, reach: cart.container, total: cart.romSize }, 0),
    ...split.map(([name, value], i) => [name, bytes(value), i === split.length - 1 ? 2 : 1, null]),
  ];
}

const specList = (rows) => `<dl class="spec">${rows.map(([k, v, depth, progress]) => {
  const extra = progress ? ` <span class="share">${progressText(progress)}</span>${meterHtml(progress)}` : '';
  return `<div${depth ? ` class="branch${depth > 1 ? ' last' : ''}"` : ''}><dt>${e(k)}</dt><dd>${e(v)}${extra}</dd></div>`;
}).join('')}</dl>`;

// A disc's program files, one row each, folded under their count. A cartridge has none.
function programsHtml({ programs }) {
  if (!programs) return '';
  const rows = programs.map((p) => [p.path, `${n(p.size)} bytes, ${p.processor}, code ${n(p.code)}, data ${n(p.data)}, linking ${n(p.container)}`, 0, null]);
  return `<details class="programs"><summary>programs: ${n(programs.length)} files, ${n(sum(programs.map((p) => p.size)))} bytes</summary>${specList(rows)}</details>`;
}

export function specHtml(cart) {
  return specList(specRows(cart)) + programsHtml(cart);
}

// Standardized four-stage decompilation phases: Blobs, Map, Data, Code.
export const DECOMP_STAGES = [
  { number: 0, id: 'blobs', name: 'Phase 0 Blobs', label: 'Blobs', goal: 'Catalog and decode cartridge blobs first.' },
  { number: 1, id: 'map', name: 'Phase 1 Map', label: 'Map', goal: 'Split and map every function in the ROM.' },
  { number: 2, id: 'data', name: 'Phase 2 Data', label: 'Data', goal: 'Match data tables alongside code until data hits 100%.' },
  { number: 3, id: 'code', name: 'Phase 3 Code', label: 'Code', goal: 'Match all remaining functions to 100%.' },
];

// Derive each phase's state (done, active, pending) and compact metric from a schema 2 cart.
export function decompStages(cart) {
  const mappedBytes = cart.header.bytes + romCode(cart.code).total + romData(cart.data).total + cart.packedRom.total + cart.blobs.total;
  const mappedRatio = cart.romSize > 0 ? mappedBytes / cart.romSize : 0;
  const blobsDone = cart.blobs.total === 0 || cart.blobs.decoded >= cart.blobs.total;
  const dataDone = cart.data.total === 0 || cart.data.exact >= cart.data.total;
  const codeDone = cart.code.total > 0 && cart.code.exact >= cart.code.total;
  const mapDone = cart.functions.total > 0 && (cart.functions.exact + cart.functions.fuzzy >= cart.functions.total || mappedRatio >= 0.95 || dataDone || codeDone);
  const exactShare = (done, total) => `${floorPct(done, total).toFixed(2)} %`;
  const doneById = {
    blobs: blobsDone,
    map: mapDone,
    data: mapDone && dataDone,
    code: mapDone && codeDone,
  };
  const detailById = {
    blobs: exactShare(cart.blobs.decoded, cart.blobs.total),
    map: `${n(cart.functions.total)} fns`,
    data: exactShare(cart.data.exact, cart.data.total),
    code: exactShare(cart.code.exact, cart.code.total),
  };
  let activeAssigned = false;
  return DECOMP_STAGES.map((stage) => {
    let stageState = 'pending';
    if (doneById[stage.id]) {
      stageState = 'done';
    } else if (!activeAssigned) {
      stageState = 'active';
      activeAssigned = true;
    }
    return { ...stage, state: stageState, detail: detailById[stage.id] };
  });
}

// Compact horizontal four-stage timeline placed right above the ROM memory map.
export function stagesHtml(cart) {
  const items = decompStages(cart)
    .map((stage) => {
      const current = stage.state === 'active' ? ' aria-current="step"' : '';
      return `<li class="stage stage-${stage.state}" data-stage="${stage.id}"${current} title="${e(`${stage.name}: ${stage.goal}`)}"><span class="stage-dot" aria-hidden="true"></span><span class="stage-name">${e(stage.name)}</span><span class="stage-meta">${e(stage.detail)}</span></li>`;
    })
    .join('');
  return `<ol class="stages" aria-label="decompilation stages">${items}</ol>`;
}

// The anchor of one repo's version on the page: `<repo name>-<version>`, lower case (ragewars-decomp-us-rev1). The game
// READMEs link their map image to /attic/cake-unbake/#<anchor>.
export function anchorId(repo, version) {
  return `${repo.split('/').pop()}-${version}`.toLowerCase();
}

// The version of `repo` that a location hash names, else null.
export function versionFromHash(hash, repo, versions) {
  let wanted;
  try {
    wanted = decodeURIComponent(hash.replace(/^#/, '')).toLowerCase();
  } catch {
    return null;
  }
  return versions.find((version) => anchorId(repo, version) === wanted) || null;
}

// One tab per version, labelled by its cartridge ID with the version code under it; `selected` is the version shown.
// Roving tabindex: only the selected tab is in the tab order, the arrow keys move between tabs.
export function tabsHtml(carts, selected, key) {
  const tabs = carts
    .map((c) => {
      const on = c.version === selected;
      return `<button type="button" role="tab" class="tab" id="tab-${e(key)}-${e(c.version)}" data-version="${e(c.version)}" aria-selected="${on}" aria-controls="panel-${e(key)}" tabindex="${on ? 0 : -1}"><span class="tab-id">${e(c.id.toLowerCase())}</span><span class="tab-v">${e(c.version)}</span></button>`;
    })
    .join('');
  return `<div class="tabs" role="tablist" aria-label="rom version">${tabs}</div>`;
}

// The ROM breakdown: the header block at offset 0 (cartridge header and boot code), then code, data, compressed blocks
// and blobs, each as wide as its share of the ROM. Every part is a button with no text that opens its own rows. What
// they do not cover is the empty rest.
export const PARTS = [
  ['header', (c) => c.header.bytes],
  ['code', (c) => romCode(c.code).total],
  ['data', (c) => romData(c.data).total],
  ['packed', (c) => c.packedRom.total],
  ['blobs', (c) => c.blobs.total],
];

// A part's share of the ROM to one decimal; a part too small to show one is "< 0.1 %".
export function percentOf(size, total) {
  const value = (size / total) * 100;
  return value > 0 && value < 0.05 ? '< 0.1 %' : `${value.toFixed(1)} %`;
}

export function breakdownHtml(cart) {
  const parts = PARTS.map(([name, size]) => [name, size(cart)]).filter(([, size]) => size > 0);
  const bar = parts.map(([name, size]) => `<button type="button" class="part part-${name}" data-part="${name}" style="width:${share(size / cart.romSize)}" aria-haspopup="dialog" aria-label="${name}"></button>`).join('');
  const key = parts.map(([name, size]) => `<span><i class="part-${name}"></i>${name} <b>${percentOf(size, cart.romSize)}</b></span>`).join('');
  return `<div class="breakdown"><div class="bar"><span class="parts">${bar}</span></div><p class="parts-key">${key}</p></div>`;
}

// The rows of one part of the bar, one fact per row: the header's parsed fields, or a part's size, its share of the
// ROM and how much of it is done.
export function partRows(cart, name) {
  if (name === 'header') return headerRows(cart.header);
  const [progress, verb] = {
    code: [counted(cart.code), 'matched'],
    data: [counted(cart.data), 'matched'],
    packed: [counted(cart.packedRom), 'matched'],
    blobs: [blobsProgress(cart.blobs), 'decoded'],
  }[name];
  const [, romSizeOf] = PARTS.find(([part]) => part === name);
  return [
    ['size', `${n(progress.total)} bytes`],
    ['share of rom', percentOf(romSizeOf(cart), cart.romSize)],
    [verb, `${n(progress.done)} bytes`],
    [`${verb} share`, progressText(progress)],
  ];
}

const hex8 = (value) => hex(value, 8);
const hex2 = (value) => hex(value, 2);

// The parsed cartridge header fields of progress.json as dialog rows. Fields only: the page never sees header bytes.
export function headerRows(header) {
  if (header.kind === 'elf') {
    return [
      ['size', `${n(header.bytes)} bytes`],
      ['internal name', header.name],
      ['game id', header.game_id],
      ['country', header.country],
      ['release', header.release],
      ['entry point', hex8(header.entry_point)],
      ['sections', String(header.sections)],
      ['segments', String(header.segments)],
    ];
  }
  const { pi } = header;
  return [
    ['size', `${n(header.bytes)} bytes`],
    ['internal name', header.name],
    ['game id', header.game_id],
    ['country', header.country],
    ['version', String(header.version)],
    ['release', header.release ? `libultra ${header.release}` : 'unknown'],
    ['entry point', hex8(header.entry_point)],
    ['clock rate', hex8(header.clock_rate)],
    ['pi latency', hex2(pi.latency)],
    ['pi pulse width', hex2(pi.pulse_width)],
    ['pi page size', String(pi.page_size)],
    ['pi release', String(pi.release)],
    ['crc1', hex8(header.crc1)],
    ['crc2', hex8(header.crc2)],
  ];
}

// The folder a repo keeps its map files in: the `docs` field of its progress.json, `docs` where it has none. A folder is
// a relative path of plain names, never one that climbs out of the repo.
export function docsFolder(progress) {
  const folder = progress && progress.docs !== undefined ? progress.docs : 'docs';
  if (typeof folder !== 'string' || !/^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(folder) || folder.split('/').includes('..')) {
    throw new TypeError('progress.json: docs is not a folder of the repo');
  }
  return folder;
}

// The published map file of one version, in the repo's docs folder.
export function mapUrl(repo, version, docs = 'docs') {
  return rawUrl(repo, `${docs}/map-${version}.json`);
}

// What wins a byte several rows claim: code, data, platform, blobs; then unknown.
const RANK = { code: 0, data: 1, platform: 2, blobs: 3 };

function span(rows, what, romSize) {
  if (!Array.isArray(rows)) throw new TypeError(`map file: map.${what} is not a list`);
  return rows.map((row) => {
    const [from, to] = row;
    if (whole(from, `map.${what} start`) > whole(to, `map.${what} end`) || to > romSize) throw new TypeError(`map file: map.${what} range is outside the ROM`);
    return { from, to };
  });
}

// Every byte of [0, romSize) once, as pieces {from, to, f}: f the index of the item that wins the byte, -1 for unknown.
// Adjacent pieces of one item (or both unknown) are joined.
function tile(items, romSize) {
  const points = new Set([0, romSize]);
  for (const item of items) {
    points.add(item.rom);
    points.add(item.rom + item.size);
  }
  const edges = [...points].sort((a, b) => a - b);
  const order = items.map((item, f) => f).sort((a, b) => items[a].rom - items[b].rom);
  const pieces = [];
  let next = 0;
  let active = [];
  for (let i = 0; i + 1 < edges.length; i += 1) {
    const from = edges[i];
    const to = edges[i + 1];
    while (next < order.length && items[order[next]].rom <= from) active.push(order[next++]);
    active = active.filter((f) => items[f].rom + items[f].size > from);
    let best = -1;
    for (const f of active) if (best < 0 || RANK[items[f].rank] < RANK[items[best].rank]) best = f;
    const last = pieces[pieces.length - 1];
    if (last && last.f === best && last.to === from) last.to = to;
    else pieces.push({ from, to, f: best });
  }
  return pieces;
}

// The memory map of a version's map file as items in ROM order (every function, data span, platform span and blob) and
// rows of 16 KiB with the pieces each shows. Items that another item outranks keep only the bytes they win.
export function parseMap(map) {
  if (!map || typeof map !== 'object' || map.schema !== 1) throw new TypeError('map is not schema 1');
  const romSize = whole(map.rom_size, 'map.rom_size');
  if (!romSize || !Array.isArray(map.fns) || !Array.isArray(map.blobs) || !map.spans) throw new TypeError('map file: map is malformed');
  const items = [];
  for (const row of map.fns) {
    const [name, rom, size, percent, path, line] = row;
    if (typeof name !== 'string' || typeof percent !== 'number' || !(percent >= 0 && percent <= 100)) throw new TypeError(`map file: map function ${name}`);
    if (whole(rom, `map ${name} rom`) + whole(size, `map ${name} size`) > romSize) throw new TypeError(`map file: map function ${name} is outside the ROM`);
    items.push({ kind: 'code', rank: 'code', name, rom, size, percent, path: path || null, line: path ? line || 0 : null });
  }
  for (const row of map.blobs) {
    if (!Array.isArray(row) || row.length !== 4) throw new TypeError('map file: a map blob is not [name, start, size, kind]');
    const [name, rom, size, type] = row;
    if (typeof name !== 'string' || !name) throw new TypeError('map file: a map blob has no name');
    if (typeof type !== 'string' || !type) throw new TypeError(`map file: map blob ${name} has no kind`);
    if (whole(rom, `map ${name} rom`) + whole(size, `map ${name} size`) > romSize) throw new TypeError(`map file: map blob ${name} is outside the ROM`);
    items.push({ kind: 'blobs', rank: 'blobs', name, rom, size, type });
  }
  for (const kind of ['data', 'platform']) {
    for (const { from, to } of span(map.spans[kind], `spans.${kind}`, romSize)) {
      items.push({ kind, rank: kind, name: kind, rom: from, size: to - from });
    }
  }
  items.sort((a, b) => a.rom - b.rom || RANK[a.rank] - RANK[b.rank]);
  const rows = Array.from({ length: Math.ceil(romSize / BYTES_PER_ROW) }, (x, i) => ({ offset: i * BYTES_PER_ROW, slices: [] }));
  for (const piece of tile(items, romSize)) {
    for (let at = piece.from; at < piece.to; ) {
      const row = rows[Math.floor(at / BYTES_PER_ROW)];
      const end = Math.min(piece.to, row.offset + BYTES_PER_ROW);
      row.slices.push({ f: piece.f, left: (at - row.offset) / BYTES_PER_ROW, width: (end - at) / BYTES_PER_ROW });
      at = end;
    }
  }
  return { items, rows, romSize };
}

// A function's state on the map: exact at 100 %, none at 0 %, fuzzy in between.
export function state(percent) {
  return percent >= 100 ? 'exact' : percent > 0 ? 'fuzzy' : 'none';
}

// The key: one scale of match for code, 0 % at the left end and 100 % at the right.
export function legend() {
  return '<div class="legend"><div class="scale"><i class="none"></i><i class="fuzzy"></i><i class="exact"></i><span>0 %</span><span>100 %</span></div></div>';
}

// ROM memory map: one row per 16 KiB, each function a slice as wide as its bytes, colored by its state: exact, none, or a
// ramp for fuzzy. Only code is drawn; data, platform, blobs and unknown bytes stay off the map, and a row without code is dropped.
export function mapHtml(model) {
  const { items, rows } = model;
  const lines = rows
    .map((row) => {
      const slices = row.slices
        .filter(({ f }) => f >= 0 && items[f].kind === 'code')
        .map(({ f, left, width }) => {
          const { percent } = items[f];
          const kind = state(percent);
          return `<i class="${kind}${width >= SEPARATED ? ' s' : ''}" data-f="${f}" style="left:${share(left)};width:${share(width)}${kind === 'fuzzy' ? `;--p:${percent}%` : ''}"></i>`;
        });
      return slices.length ? `<div class="row"><span class="off">${hex(row.offset)}</span><span class="track">${slices.join('')}</span></div>` : '';
    })
    .filter(Boolean)
    .join('\n');
  return `<div class="map" aria-label="memory map: arrow keys move between functions, enter or a tap opens its details">${lines}<b class="cross" hidden></b></div>`;
}

// The compact per-function data the map script reads: [name, file index or -1, percent, size, ROM offset, line, words or null].
export function mapData(model, repo) {
  const units = [...new Set(model.items.map((item) => item.path).filter(Boolean))];
  const index = new Map(units.map((unit, i) => [unit, i]));
  return {
    repo,
    units,
    fns: model.items.map((item) => [item.name, item.path ? index.get(item.path) : -1, item.kind === 'code' ? item.percent : null, item.size, item.rom, item.line || 0, null]),
  };
}

export function figureInner(model, repo) {
  return `<p class="readout" hidden></p>
<script type="application/json" class="map-data">${JSON.stringify(mapData(model, repo)).replace(/</g, '\\u003c')}</script>
${mapHtml(model)}${legend()}`;
}

export function sourceUrl(repo, path, line) {
  return `https://github.com/${repo}/blob/main/${path}#L${line}`;
}

const BRACES = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|[{}]/g;

// The function that starts at 1-based `line` of a C file: that line to the line of the brace closing its body.
// Braces in comments and literals do not count. Null when the line is out of range or the body never closes.
export function functionLines(source, line) {
  const all = source.split('\n');
  if (!Number.isInteger(line) || line < 1 || line > all.length) return null;
  const text = all.slice(line - 1).join('\n');
  let depth = 0;
  for (const m of text.matchAll(BRACES)) {
    if (m[0] === '{') depth += 1;
    else if (m[0] === '}' && (depth -= 1) <= 0) return text.slice(0, m.index + 1);
  }
  return null;
}

const KEYWORDS = new Set('if else for while do switch case default break continue return goto sizeof typedef struct union enum static extern const volatile void char short int long float double unsigned signed register inline u8 s8 u16 s16 u32 s32 u64 s64 f32 f64 NULL'.split(' '));
const C_TOKEN = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(^[ \t]*#[^\n]*)|(\b(?:0x[0-9A-Fa-f]+|\d[\d.]*)[fFuUlL]*\b)|(\b[A-Za-z_]\w*\b)/gm;

// C source as HTML with comments, strings, preprocessor lines, numbers and keywords wrapped in spans.
export function highlightC(code) {
  let out = '';
  let at = 0;
  for (const m of code.matchAll(C_TOKEN)) {
    const kind = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'p' : m[4] ? 'n' : KEYWORDS.has(m[5]) ? 'k' : null;
    out += e(code.slice(at, m.index));
    out += kind ? `<span class="t${kind}">${e(m[0])}</span>` : e(m[0]);
    at = m.index + m[0].length;
  }
  return out + e(code.slice(at));
}

// The modal body below the facts: what the function does and its C. Both parts are optional.
export function detailHtml({ summary, code }) {
  const what = typeof summary === 'string' && summary ? `<p class="fn-what">${e(summary)}</p>` : '';
  const c = code ? `<section class="fn-c"><h3>c</h3><pre>${highlightC(code)}</pre></section>` : '';
  return what + c;
}
