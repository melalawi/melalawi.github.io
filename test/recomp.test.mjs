import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, build, renderSite } from '../build/build.mjs';

const duty = { id: 'dutyfreerecomp', publish: true, stage: 'A' };
const monkey = { id: 'monkeywars', publish: true, reached: 1234, known: 2000 };
const page = { data: { title: 't' }, body: '' };
const render = (recomps) => renderSite({
  site: { title: 'site', handle: 'me', tagline: 't', url: 'https://example.test', games: [], projects: [], support: [], redirects: {}, recomps },
  pages: { home: page, contact: page, privacy: page, support: page, 404: page, 'cake-unbake': page },
  archive: [], posts: [], cartridges: {},
});
// The page's main column alone.
const main = (out, id) => out.get(`attic/recomp/${id}/index.html`).split('<main class="page">')[1].split('</main>')[0];
const recompPaths = (out) => [...out.keys()].filter((path) => path.startsWith('attic/recomp/'));

test('both recomp pages build from house inputs alone', () => {
  const out = render([duty, monkey]);
  assert.deepEqual(recompPaths(out), ['attic/recomp/dutyfreerecomp/index.html', 'attic/recomp/monkeywars/index.html']);
  assert.match(main(out, 'dutyfreerecomp'), /<h1>dutyfreerecomp<\/h1>[\s\S]*<dt>stage<\/dt><dd>A, recomp port<\/dd>/);
  assert.match(main(out, 'monkeywars'), /<dt>original functions reached<\/dt><dd>1,234 of 2,000 \(61\.70%\)<\/dd>/);
});

test('a share short of complete never reads 100%', () => {
  assert.match(main(render([{ ...monkey, reached: 99999, known: 100000 }]), 'monkeywars'), /99\.99%/);
});

test('an unpublished recomp is in no output, and a recomp page changes no other page', () => {
  const without = render([]);
  const out = render([duty, { id: 'monkeywars', publish: false }]);
  assert.deepEqual(recompPaths(out), ['attic/recomp/dutyfreerecomp/index.html']);
  assert.ok(![...out.values()].some((content) => content.includes('monkeywars')));
  out.delete('attic/recomp/dutyfreerecomp/index.html');
  assert.deepEqual([...out], [...without]);
});

test('a bad house input fails the build', () => {
  for (const [entry, error] of [
    [{ id: 'dutyfreerecomp', stage: 'A' }, /publish true or false/],
    [{ ...duty, stage: 'Z' }, /stage "Z"/],
    [{ id: 'dutyfreerecomp', publish: true }, /needs either a stage or reached and known/],
    [{ id: 'monkeywars', publish: true, reached: 3 }, /needs either a stage or reached and known/],
    [{ ...duty, reached: 1, known: 2 }, /needs either a stage or reached and known/],
    [{ ...monkey, reached: 2001 }, /reached 2001 of known 2000/],
    [{ ...monkey, known: 0, reached: 0 }, /reached 0 of known 0/],
    [{ ...duty, extra: 1 }, /unknown field extra/],
    [{ ...duty, id: '../x' }, /single lowercase path segment/],
  ]) assert.throws(() => render([entry]), error, JSON.stringify(entry));
  assert.throws(() => render([duty, duty]), /listed twice/);
  assert.throws(() => render(undefined), /recomps/);
});

test('the real build publishes DutyFreeRecomp and keeps MonkeyWars out, reading no recomp repo', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'site-'));
  const asked = [];
  const private404 = async (url) => {
    asked.push(url);
    throw Object.assign(new Error(`${url}: HTTP 404`), { status: 404 });
  };
  const warn = console.warn;
  console.warn = () => {};
  try {
    await build({ outDir, fetchSource: private404 });
    assert.deepEqual(await readdir(join(outDir, 'attic', 'recomp')), ['dutyfreerecomp']);
    assert.match(await readFile(join(outDir, 'attic/recomp/dutyfreerecomp/index.html'), 'utf8'), /<dd>A, recomp port<\/dd>/);
    assert.ok(!asked.some((url) => /MonkeyWars|DutyFree/.test(url)), asked.join());
    const { recomps } = JSON.parse(await readFile(join(ROOT, 'site.json'), 'utf8'));
    assert.deepEqual(recomps.find((recomp) => recomp.id === 'monkeywars'), { id: 'monkeywars', publish: false });
  } finally {
    console.warn = warn;
    await rm(outDir, { recursive: true, force: true });
  }
});
