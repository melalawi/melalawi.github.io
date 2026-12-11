import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cartridgeId, mismatches, parseReadme } from '../build/cartridges.mjs';

const readme = `<!-- progress -->

| us (NUS-NXXE-1, North America). Revised. SHA256 \`abc\` |
|---|
| <pre><code>rom         [█░░░]  40.00%  4,000 of 10,000 bytes</code><br><code>├ header    100</code><br><code>├ code      [█░░░]  50.00%  1,000 of 2,000</code><br><code>├ data      [█░░░]  10.00%  1 of 10</code><br><code>└ blobs     [█░░░]  10.00%  1 of 10</code><br><code>functions   [█░░░]  50.00%  2 of 4</code></pre> |
`;
const cart = { id: 'NUS-NXXE-1', version: 'us', functions: { matched: 2, total: 4 }, code: { matched: 1000, total: 2000 } };

test('parseReadme reads the cartridge ID, code bytes and functions of each version from its ROM tree', () => {
  assert.deepEqual([...parseReadme(readme)], [['us', { id: 'NUS-NXXE-1', code: [1000, 2000], functions: [2, 4] }]]);
});

test('mismatches is empty when progress and README agree and names each disagreement otherwise', () => {
  const entry = parseReadme(readme).get('us');
  assert.deepEqual(mismatches('us', cart, entry), []);
  const bad = mismatches('us', { ...cart, id: 'NUS-NXXE-0', functions: { matched: 3, total: 4 } }, entry);
  assert.equal(bad.length, 2);
  assert.match(bad[0], /us cartridge: progress "NUS-NXXE-0", README "NUS-NXXE-1"/);
  assert.match(bad[1], /us matched fn: progress 3, README 2/);
  assert.deepEqual(mismatches('de', cart, undefined), ['de: README has no entry']);
});

test('cartridgeId returns the default version ID, throws when a total disagrees, falls back to the README ID when schema 2 progress.json is missing and returns null (skipped) when the README names no cartridge either', async () => {
  const game = { repo: 'Org/g', versions: ['us'], default: 'us' };
  const files = (progress, schema = 2) => async (url) => (url.split('/main/')[1] === 'progress.json' ? JSON.stringify({ schema, carts: [progress] }) : readme);
  assert.equal(await cartridgeId(game, files(cart)), 'NUS-NXXE-1');
  await assert.rejects(cartridgeId(game, files({ ...cart, code: { matched: 999, total: 2000 } })), /Org\/g totals disagree:\nus matched bytes/);
  const warn = console.warn;
  const warnings = [];
  console.warn = (m) => warnings.push(m);
  try {
    const gone = (status) => async (url) => { throw Object.assign(new Error(`${url}: HTTP ${status}`), { status }); };
    const readmeOnly = (text) => async (url) => (url.split('/main/')[1] === 'progress.json' ? gone(404)(url) : text);
    assert.equal(await cartridgeId(game, files(cart, 1)), 'NUS-NXXE-1');
    assert.equal(await cartridgeId(game, readmeOnly(readme)), 'NUS-NXXE-1');
    assert.match(warnings.at(-1), /Org\/g: no schema 2 progress\.json on main, page built without numbers/);
    assert.equal(await cartridgeId(game, readmeOnly('no tables here')), null);
    assert.equal(await cartridgeId({ ...game, default: 'eu' }, readmeOnly(readme)), null);
    assert.equal(await cartridgeId(game, gone(404)), null);
    assert.match(warnings.at(-1), /skipping Org\/g/);
  } finally {
    console.warn = warn;
  }
  const down = async () => { throw Object.assign(new Error('HTTP 500'), { status: 500 }); };
  await assert.rejects(cartridgeId(game, down), /HTTP 500/);
});

test('parseReadme reads a bar that carries the fuzzy reach after its percent', () => {
  const fuzzy = readme.replace('50.00%  1,000 of 2,000', '50.00% (~75.00%)  1,000 of 2,000');
  assert.deepEqual(parseReadme(fuzzy).get('us').code, [1000, 2000]);
});

test('cartridgeId reads a cart in the unbake form and compares its code bytes and functions with the README', async () => {
  const game = { repo: 'Org/g', versions: ['us'], default: 'us' };
  const nested = (code) => ({
    id: 'NUS-NXXE-1', version: 'us', rom_size: 65536, functions: { matched: 2, total: 4 },
    partition: { code, data: { bytes: 0, matched: 0 }, blob: { bytes: 0, decoded: 0 }, linker_fill: { bytes: 0 }, unknown: { bytes: 0 } },
  });
  const files = (one) => async (url) => (url.split('/main/')[1] === 'progress.json' ? JSON.stringify({ schema: 2, carts: [one] }) : readme);
  assert.equal(await cartridgeId(game, files(nested({ bytes: 2000, matched: 1000 }))), 'NUS-NXXE-1');
  await assert.rejects(cartridgeId(game, files(nested({ bytes: 2000, matched: 999 }))), /Org\/g totals disagree:\nus matched bytes/);
});

const discReadme = `| us (SLUS-20090, North America). NTSC release. SHA256 \`abc\` |
|---|
| <pre><code>code      [█░░░]  10.00%  100 of 1,000</code><br><code>data      [█░░░]  2.00%  10 of 500</code><br><code>functions [█░░░]  10.00%  2 of 20</code><br><code>blobs     [░░░░]  0.00%  0 of 2,000</code></pre> |
`;
const disc = { id: 'SLUS-20090', version: 'us', functions: { matched: 2, total: 20 }, code: { matched: 100, total: 1000 } };

test('disc revisions with the same cartridge ID keep distinct README entries', () => {
  const rows = ['us-2.0', 'us-1.1'].map((version) => discReadme.replace('| us (', '| ' + version + ' ('));
  assert.deepEqual([...parseReadme(rows.join('\n')).keys()], ['us-2.0', 'us-1.1']);
});

test('a disc README row parses and its totals are checked like a cartridge', async () => {
  assert.deepEqual([...parseReadme(discReadme)], [['us', { id: 'SLUS-20090', code: [100, 1000], functions: [2, 20] }]]);
  assert.deepEqual(mismatches('us', disc, parseReadme(discReadme).get('us')), []);
  assert.equal(mismatches('us', { ...disc, code: { matched: 99, total: 1000 } }, parseReadme(discReadme).get('us')).length, 1);
  const game = { repo: 'Org/d', versions: ['us'], default: 'us' };
  const files = async (url) => (url.split('/main/')[1] === 'progress.json' ? JSON.stringify({ schema: 2, carts: [{ ...disc, kind: 'disc' }] }) : discReadme);
  assert.equal(await cartridgeId(game, files), 'SLUS-20090');
});

test('a repo that cannot be read keeps its page under the cartridge site.json gives, and with none is left out', async () => {
  const unread = async () => { throw Object.assign(new Error('404'), { status: 404 }); };
  const game = { repo: 'Org/private', versions: ['us'], default: 'us' };
  assert.equal(await cartridgeId({ ...game, cartridge: 'SLUS-20090' }, unread), 'SLUS-20090');
  assert.equal(await cartridgeId(game, unread), null);
});
