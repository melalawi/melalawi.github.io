import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, renderSite } from '../build/build.mjs';
import { parsePost } from '../build/blog.mjs';
import { analyticsBeacon, anchorHeadings, bookIndex, codeFigure, footnotes, kebab } from '../build/html.mjs';

const games = [{ id: 'one', repo: 'Org/game-one', wiki: 'https://wiki.test/Game_One', versions: ['us', 'eu'], default: 'us' }];
const site = {
  title: 'site', handle: 'me', url: 'https://example.test', tagline: 't', links: [], games,
  contact: { action: 'https://forms.example/x', next: '/thanks', subject: 'Hi', button: 'send' },
  resume: { drive: 'R1', updated: '2021-09-08' },
  projects: [{ group: 'tools', items: [{ name: 'thing', repo: 'Org/thing',text: 'see the [cake unbake](/attic/cake-unbake/) pages' }] }],
  support: [{ label: 'one', href: 'https://pay.test/one' }, { label: 'two', href: null }],
  redirects: { donate: 'https://pay.test/tip?a=1&b=2' },
  recomps: [],
};
const page = (title = 't') => ({ data: { title }, body: 'Body' });
const post = (d, slug, tags) =>
  parsePost(`${d.slice(0, 4)}/${d.slice(5)}-${slug}.md`, `---\ntitle: ${slug}\ndate: ${d}\ntags: [${tags}]\nsummary: s\n---\nx\n`);

const render = (posts = ['2026-01-04', '2026-01-03'].map((d, i) => post(d, `p${i}`, 'x'))) => {
  const archive = [{ slug: 'ext', data: { title: 'Ext', subtitle: 'a browser extension', years: '2015', icon: '/i.png', links: [{ label: 'source', href: 'https://example.test/ext' }] }, body: '' }];
  const cake = { data: { title: 'cake unbake' }, body: '' };
  const pages = { home: page(), contact: page(), privacy: page(), support: page('support this project'), 404: page(), 'cake-unbake': cake };
  return renderSite({ site, pages, archive, posts, cartridges: { one: 'NUS-NXXE-1' } });
};
// The pages that wear the site layout: every HTML file but the bare redirect pages.
const sitePages = (out) => [...out].filter(([path]) => path.endsWith('.html') && !Object.keys(site.redirects).some((from) => path === `${from}/index.html`));

test('unlisted posts render by direct URL only and request noindex', () => {
  const draft = { ...post('2026-12-11', 'draft', 'x'), unlisted: true };
  const listed = post('2025-01-04', 'listed', 'x');
  const out = render([draft, listed]);
  const direct = out.get('blog/2026/12-11-draft/index.html');
  assert.match(direct.split('</head>')[0], /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(out.get('blog/2025/01-04-listed/index.html'), /noindex/);
  for (const path of ['blog/index.html', 'blog/feed.xml']) {
    assert.ok(out.get(path).includes(listed.url), path);
    assert.doesNotMatch(out.get(path), /draft|y2026/, path);
  }
  for (const [path, html] of sitePages(out)) assert.doesNotMatch(html.split('<nav')[1].split('</nav>')[0], /draft/, path);
});

test('renderSite writes every page and the feed, and no old routes or tag pages', () => {
  const out = render();
  for (const path of [
    'index.html', 'attic/index.html', 'attic/cake-unbake/index.html', 'attic/cake-unbake/one/index.html', 'attic/archive/index.html', 'blog/index.html',
    'blog/2026/01-04-p0/index.html', 'blog/feed.xml', 'privacy/index.html', 'support/index.html', '404.html',
  ]) {
    assert.ok(out.has(path), path);
  }
  assert.ok(![...out.keys()].some((path) => /^(projects|attic\/decomp|attic\/ext|blog\/tags)/.test(path) || path.endsWith('.json')));
  const post = out.get('blog/2026/01-04-p0/index.html');
  assert.match(post, /<p class="back"><em>last edited <time datetime="2026-01-04">2026-01-04<\/time><\/em><\/p>/);
  assert.ok(!/class="(role|links)"/.test(post));
  assert.ok(!/#x|class="tags"/.test(post + out.get('blog/index.html')));
  const home = out.get('index.html');
  const labels = [...home.matchAll(/<span class="entry"><a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(labels, [['home', '/'], ['attic', '/attic/'], ['support', '/support/']]);
  assert.ok(!out.has('contact/index.html'));
  assert.match(home, /<p class="index-foot"><a href="https:\/\/drive\.google\.com\/file\/d\/R1\/view" data-modal="resume">resume<\/a><a href="#contact" data-modal="contact">contact<\/a><\/p>\n<\/nav>/);
  const contact = home.split('<dialog class="modal" id="contact"')[1];
  assert.ok(contact);
  for (const field of ['action="https://forms.example/x"', 'name="email"', 'name="name"', 'name="message"', 'name="_next" value="/thanks"', 'name="_subject" value="Hi"', 'name="_gotcha"']) {
    assert.ok(contact.includes(field), field);
  }
});

test('cake unbake lists one page per ROM by cartridge ID, nests them in the index and forwards the old README anchors', () => {
  const out = render();
  const list = out.get('attic/cake-unbake/index.html');
  const main = list.split('<main')[1];
  assert.match(main, /<ul class="projects"><li><a href="\/attic\/cake-unbake\/one\/"><strong>nus-nxxe-1<\/strong><\/a><div class="project-progress" data-summary data-repo="Org\/game-one"><p class="status">loading…<\/p><\/div><\/li><\/ul>/);
  assert.match(main, /<script type="module" src="\/js\/map\.js"><\/script>/);
  assert.ok(!main.includes('class="rom"'));
  assert.match(main, /const moved = \{"game-one":"\/attic\/cake-unbake\/one\/"\}/);
  const side = out.get('attic/cake-unbake/one/index.html').split('<main')[0];
  assert.match(side, /<li><a href="\/attic\/cake-unbake\/">cake-unbake<\/a><ul><li><a href="\/attic\/cake-unbake\/one\/" aria-current="page">nus-nxxe-1<\/a><\/li><\/ul><\/li>/);
});

test('a ROM page builds its frame with no numbers, linked to the game article, and names no game in visible text', () => {
  const html = render().get('attic/cake-unbake/one/index.html');
  const visible = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]*>/g, ' ');
  assert.ok(!/decomp|game-one|toolchain/i.test(visible));
  const main = html.split('<main')[1].split('<dialog')[0];
  assert.ok(!main.includes('class="prose"'));
  assert.ok(!/class="(spec|versions|map|map-data)"/.test(main));
  assert.equal(main.replace(/<[^>]*>/g, ' ').replace(/NUS-[A-Z0-9-]+/g, '').match(/\d/), null);
  assert.match(html, /<section class="rom" data-repo="Org\/game-one" data-version="us" data-versions="us eu">\n<h2 id="nus-nxxe-1"><a href="https:\/\/wiki\.test\/Game_One">NUS-NXXE-1<\/a><\/h2>\n<div class="tabs-slot"><\/div>\n<div class="panel">\n<div class="numbers"><p class="status">loading…<\/p><\/div>\n<figure class="figure" data-map><p class="status">loading…<\/p><\/figure>\n<\/div>\n<\/section>/);
  assert.match(html, /<dialog class="modal" id="rom-part" aria-labelledby="rom-part-title">[\s\S]*<dl class="spec"><\/dl>\n<\/dialog>/);
  assert.match(html, /<script type="module" src="\/js\/map.js"><\/script>/);
});

test('support lists bare links only, a null href as an unlinked placeholder, and a missing href fails the build', () => {
  const html = render().get('support/index.html');
  const main = html.split('<main')[1].split('</main>')[0];
  assert.match(main, /<h1>support this project<\/h1>/);
  assert.match(main, /<ul class="ledger links-only"><li><a href="https:\/\/pay\.test\/one">one<\/a><\/li>\n<li><a class="pending" aria-disabled="true">two<\/a><\/li><\/ul>/);
  assert.match(html, /<a href="\/support\/" aria-current="page">support<\/a>/);
  const pages = { home: page(), contact: page(), privacy: page(), support: page(), 404: page(), 'cake-unbake': page() };
  assert.throws(() => renderSite({ site: { ...site, support: [{ label: 'x' }] }, pages, archive: [], posts: [], cartridges: { one: 'NUS-NXXE-1' } }), /names no href/);
});

test('a redirect page refreshes to its site.json target, and a target that is not https or overwrites a page fails the build', () => {
  const html = render().get('donate/index.html');
  assert.match(html, /<meta http-equiv="refresh" content="0; url=https:\/\/pay\.test\/tip\?a=1&amp;b=2">/);
  assert.match(html, /<a href="https:\/\/pay\.test\/tip\?a=1&amp;b=2">support this project<\/a>/);
  const pages = { home: page(), contact: page(), privacy: page(), support: page(), 404: page(), 'cake-unbake': page() };
  const build = (redirects) => () => renderSite({ site: { ...site, redirects }, pages, archive: [], posts: [], cartridges: { one: 'NUS-NXXE-1' } });
  assert.throws(build({ donate: 'http://pay.test/' }), /needs an https URL/);
  assert.throws(build({ donate: null }), /needs an https URL/);
  assert.throws(build({ '../x': 'https://pay.test/' }), /single lowercase path segment/);
  assert.throws(build({ support: 'https://pay.test/' }), /would overwrite support\/index\.html/);
});

test('the real support page offers exactly four ways, never says donate or names a fee, and the attic lists only public projects', async () => {
  const real = JSON.parse(await readFile(join(ROOT, 'site.json'), 'utf8'));
  assert.deepEqual(real.support.map((way) => [way.label, way.href]), [
    ['paypal', 'https://www.paypal.me/ostrichemu'],
    ['ko-fi', 'https://ko-fi.com/moalawi'],
    ['liberapay', 'https://liberapay.com/moalawi/'],
    ['github sponsors', 'https://github.com/sponsors/melalawi'],
  ]);
  assert.deepEqual(real.redirects, { donate: 'https://ko-fi.com/moalawi' });
  const text = await readFile(join(ROOT, 'content', 'support.md'), 'utf8');
  assert.match(text, /^title: support this project$/m);
  assert.ok(!/donat|\bfees?\b|%/i.test(text + JSON.stringify(real.support)));
  assert.deepEqual(
    real.projects.map(({ group, items }) => [group, items.map((item) => item.repo)]),
    [
      ['tools', ['MoAttic/CakeUnbake', 'MoAttic/MoTech', 'MoAttic/Shimmy', 'MoAttic/MoA']],
      ['restorations', ['MoAttic/MonkeyWars', 'MoAttic/DutyFree2000']],
    ],
  );
  assert.ok(!JSON.stringify(real.projects).includes('with physics, animation and networking as plugins'));
});

test('attic groups the projects with names linked to their repos and no footer; the archive lists compact entries', () => {
  const out = render();
  const attic = out.get('attic/index.html').split('<main')[1];
  assert.match(attic, /<section><h2 id="tools">tools<\/h2>\n<ul class="ledger"><li><strong><a href="https:\/\/github\.com\/Org\/thing">thing<\/a><\/strong><div><p>see the <a href="\/attic\/cake-unbake\/">cake unbake<\/a> pages<\/p><\/div><\/li><\/ul><\/section>/);
  assert.ok(!attic.includes('class="meta"'));
  assert.ok(!attic.includes('>Org/thing<'));
  assert.ok(!/ledger-foot|older things are in the|if you want to help out/.test(attic));
  const side = out.get('attic/index.html').split('<main')[0];
  assert.ok(side.indexOf('>cake unbake<') < side.indexOf('>archive<'));
  const archive = out.get('attic/archive/index.html');
  assert.match(archive, /<img class="icon" src="\/i.png" alt="" width="20" height="20"><span><strong>Ext<\/strong>/);
  assert.ok(archive.includes('2015, <a href="https://example.test/ext">source</a>'));
  assert.ok(!/defunct|for fun/.test(attic + archive));
});

test('analyticsBeacon renders the Cloudflare beacon only when a token is set, and every page carries it', () => {
  assert.equal(analyticsBeacon(undefined), '');
  assert.equal(analyticsBeacon({}), '');
  assert.equal(
    analyticsBeacon({ cloudflare: 'abc' }),
    '<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon="{&quot;token&quot;:&quot;abc&quot;}"></script>\n',
  );
  const pages = { home: page(), contact: page(), privacy: page(), support: page(), 404: page(), 'cake-unbake': page() };
  const out = renderSite({ site: { ...site, analytics: { cloudflare: 'abc' } }, pages, archive: [], posts: [], cartridges: { one: 'NUS-NXXE-1' } });
  for (const [path, html] of sitePages(out)) assert.match(html, /data-cf-beacon="\{&quot;token&quot;:&quot;abc&quot;\}"><\/script>\n<\/body>/, path);
  assert.ok(!render().get('index.html').includes('cloudflareinsights'));
});

test('anchorHeadings gives each h2 a slug id', () => {
  assert.equal(anchorHeadings('<h2>What I Do</h2><h2>My <em>Resume</em></h2>'), '<h2 id="what-i-do">What I Do</h2><h2 id="my-resume">My <em>Resume</em></h2>');
});

test('bookIndex keeps entry order and each entry\'s section order', () => {
  const html = bookIndex(
    [
      { label: 'Home', href: '/', children: [] },
      { label: 'Attic', href: '/attic/', children: [{ label: 'Zed', href: '/attic/z/' }, { label: 'Alpha', href: '/attic/a/' }] },
    ],
    '/attic/a/',
  );
  assert.ok(html.indexOf('home') < html.indexOf('attic'));
  assert.ok(html.indexOf('zed') < html.indexOf('alpha'));
  assert.ok(!html.includes('class="letter"'));
  assert.match(html, /<li><span class="entry"><a href="\/">home<\/a><\/span><\/li>/);
  assert.match(html, /href="\/attic\/a\/" aria-current="page">alpha/);
  assert.ok(!/href="\/"[^>]*aria-current/.test(html));
});

// Cart IDs and proper nouns stay as data; every other title, heading, index entry, option and label is lowercase.
const KEEP = /NUS-[A-Z0-9-]+|\b(?:AWS|Vancouver|C|N64|ROMs|Ext|B|KiB)\b/g;
test('titles, headings, index entries, buttons and labels are lowercase', () => {
  for (const [path, html] of sitePages(render())) {
    if (/^blog\/\d/.test(path)) continue;
    const nav = html.split('<ul class="entries">')[1].split('</nav>')[0];
    const texts = [
      ...[...html.matchAll(/<(title|h1|h2|button|figcaption|th|dt)[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]),
      ...[...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].filter((m) => !/^\/blog\/\d/.test(m[1])).map((m) => m[2]),
      ...[...html.matchAll(/<label[^>]*><span>([^<]+)<\/span>/g)].map((m) => m[1]),
      ...[...html.matchAll(/class="button"[^>]*>([^<]+)</g)].map((m) => m[1]),
      ...[...html.matchAll(/<strong>(?:<a [^>]*>)?([^<]+)(?:<\/a>)?<\/strong>/g)].map((m) => m[1]),
    ];
    assert.ok(texts.length > 5, path);
    for (const text of texts) {
      const plain = text.replace(/<[^>]*>/g, '').replace(KEEP, '');
      assert.equal(plain, plain.toLowerCase(), `${path}: ${text}`);
    }
  }
});

test('one glyph toggle flips light and dark, and the head script sets the stored theme before paint', () => {
  const html = render().get('index.html');
  const head = html.split('</head>')[0];
  assert.match(head, /<meta name="color-scheme" content="light dark">/);
  assert.match(head, /<script>try\{var t=localStorage\.getItem\('theme'\);if\(t==='light'\|\|t==='dark'\)document\.documentElement\.dataset\.theme=t\}catch\(e\)\{\}<\/script>/);
  const toggles = html.match(/<button class="theme-toggle"[^>]*>/g);
  assert.deepEqual(toggles, ['<button class="theme-toggle" type="button" aria-label="switch theme" title="switch theme" hidden>']);
  assert.match(html, /<div class="brand"><a class="name" href="\/">[^]*?<\/a><button class="theme-toggle"/);
  assert.ok(!html.includes('index-title'));
  assert.ok(!/system|class="theme"/.test(html.split('<nav')[1].split('</nav>')[0].replace(/<svg[\s\S]*?<\/svg>/, '')));
  assert.match(html, /var t=dark\(\)\?'light':'dark';r\.dataset\.theme=t;try\{localStorage\.setItem\('theme',t\)\}catch\(e\)\{\}/);
});

test('the real pages and site.json keep titles, headings, buttons and labels lowercase', async () => {
  const { readdir } = await import('node:fs/promises');
  const postFiles = (await readdir(join(ROOT, 'posts'), { recursive: true })).filter((f) => f.endsWith('.md')).map((f) => join(ROOT, 'posts', f));
  const archiveFiles = (await readdir(join(ROOT, 'content', 'archive'))).map((f) => join(ROOT, 'content', 'archive', f));
  const files = ['home', 'contact', 'privacy', 'support', '404', 'cake-unbake'].map((name) => join(ROOT, 'content', `${name}.md`)).concat(postFiles, archiveFiles);
  const texts = [];
  for (const file of files) {
    const md = await readFile(file, 'utf8');
    texts.push(...[...md.matchAll(/^(?:title: |#+ |- )(.+)$/gm)].map((m) => m[1]));
    assert.ok(!/^subtitle:/m.test(md), file);
    texts.push(...[...md.matchAll(/class="button"[^>]*>([^<]+)</g)].map((m) => m[1]));
  }
  const real = JSON.parse(await readFile(join(ROOT, 'site.json'), 'utf8'));
  texts.push(real.title, real.handle, real.tagline, real.contact.button);
  assert.ok(texts.length > 12);
  for (const text of texts) {
    const plain = text.replace(KEEP, '');
    assert.equal(plain, plain.toLowerCase(), text);
  }
});

test('the site title ends in an underscore cursor and loads no web font', () => {
  assert.ok(!/woff2|rel="preload"/.test(render().get('index.html')));
  assert.match(render().get('index.html'), /<a class="name" href="\/">me<span class="caret" aria-hidden="true">_<\/span><\/a>/);
});

test('resume and contact open in dialogs on every page and no about page exists or is linked', () => {
  const out = render();
  for (const [path, html] of sitePages(out)) {
    assert.ok(!html.includes('href="/about/'), path);
    assert.match(html, /<a href="https:\/\/drive\.google\.com\/file\/d\/R1\/view" data-modal="resume">resume<\/a>/, path);
    assert.match(html, /<dialog class="modal" id="contact" aria-labelledby="contact-title">[\s\S]*name="email"/, path);
    assert.match(html, /<dialog class="modal" id="resume"[\s\S]*data-src="https:\/\/drive\.google\.com\/file\/d\/R1\/preview"[\s\S]*open pdf to print/, path);
  }
  assert.ok(![...out.keys()].some((path) => path.startsWith('about/')));
});

test('the memory map page carries one function dialog with steps and a source link', () => {
  const html = render().get('attic/cake-unbake/one/index.html');
  assert.equal(html.match(/<dialog class="modal" id="fn"/g).length, 1);
  assert.match(html, /data-step="-1"[\s\S]*data-step="1"[\s\S]*class="fn-source"/);
});

test('a game whose repo has no schema 2 progress.json on main is left out of the cake unbake page and the build still succeeds', async () => {
  const { mkdir, mkdtemp, rm } = await import('node:fs/promises');
  const { progress: fixture } = await import('./fixtures.mjs');
  const real = JSON.parse(await readFile(join(ROOT, 'site.json'), 'utf8'));
  const [first, second] = real.games;
  const id = (v) => `NUS-NXXE-${v.length}`;
  const doc = { ...fixture, carts: first.versions.map((v) => ({ ...fixture.carts[1], version: v, cartridge_id: id(v) })), map: { ...fixture.map, version: first.default } };
  const fmt = (n) => n.toLocaleString('en-US');
  const readme = doc.carts.map((c) => `| ${c.version} (${c.cartridge_id}, North America). SHA256 \`x\` |\n|---|\n| <pre><code>code      [█░░░]  50.00%  ${fmt(c.code.exact)} of ${fmt(c.code.total)}</code><br><code>functions [█░░░]  50.00%  ${fmt(c.functions.exact)} of ${fmt(c.functions.total)}</code></pre> |\n`).join('\n');
  const fetchSource = async (url) => {
    const [, repo, path] = /githubusercontent\.com\/(.+?\/.+?)\/main\/(.+)$/.exec(url);
    if (repo !== first.repo) throw Object.assign(new Error(`${url}: HTTP 404`), { status: 404 });
    return path === 'progress.json' ? JSON.stringify(doc) : readme;
  };
  await mkdir(join(ROOT, 'dist'), { recursive: true });
  const outDir = await mkdtemp(join(ROOT, 'dist', 'test-'));
  const warn = console.warn;
  const warnings = [];
  console.warn = (m) => warnings.push(m);
  try {
    await (await import('../build/build.mjs')).build({ outDir, fetchSource });
    const html = await readFile(join(outDir, `attic/cake-unbake/${first.id}/index.html`), 'utf8');
    assert.ok(html.includes(`data-repo="${first.repo}"`));
    const list = await readFile(join(outDir, 'attic/cake-unbake/index.html'), 'utf8');
    assert.ok(!list.includes(`/attic/cake-unbake/${second.id}/`));
    assert.match(warnings.join('\n'), new RegExp(`skipping ${second.repo}`));
  } finally {
    console.warn = warn;
    await rm(outDir, { recursive: true, force: true });
  }
});

test('a game whose repo has a README but no schema 2 progress.json on main keeps its page, its list row and its README anchor forward', async () => {
  const { mkdir, mkdtemp, rm } = await import('node:fs/promises');
  const real = JSON.parse(await readFile(join(ROOT, 'site.json'), 'utf8'));
  const fetchSource = async (url) => {
    const [, repo, path] = /githubusercontent\.com\/(.+?\/.+?)\/main\/(.+)$/.exec(url);
    if (path === 'progress.json') throw Object.assign(new Error(`${url}: HTTP 404`), { status: 404 });
    const game = real.games.find((g) => g.repo === repo);
    return `| ${game.default} (NUS-NXXE-9, North America). SHA256 \`x\` |\n|---|\n| <pre><code>code      [█░░░]  50.00%  1 of 2</code></pre> |\n`;
  };
  await mkdir(join(ROOT, 'dist'), { recursive: true });
  const outDir = await mkdtemp(join(ROOT, 'dist', 'test-'));
  const warn = console.warn;
  console.warn = () => {};
  try {
    await (await import('../build/build.mjs')).build({ outDir, fetchSource });
    const list = await readFile(join(outDir, 'attic/cake-unbake/index.html'), 'utf8');
    for (const game of real.games) {
      const html = await readFile(join(outDir, `attic/cake-unbake/${game.id}/index.html`), 'utf8');
      assert.ok(html.includes(`data-repo="${game.repo}"`), game.id);
      assert.ok(list.includes(`<li><a href="/attic/cake-unbake/${game.id}/"><strong>nus-nxxe-9</strong></a><div class="project-progress"`), game.id);
      assert.ok(list.includes(`"${game.repo.split('/').pop().toLowerCase()}":"/attic/cake-unbake/${game.id}/"`), game.id);
    }
  } finally {
    console.warn = warn;
    await rm(outDir, { recursive: true, force: true });
  }
});

test('index labels are kebab case and the index nests one level, plus the pages of the section you are in', () => {
  assert.equal(kebab('cake unbake'), 'cake-unbake');
  assert.equal(kebab('NUS-NRWE-1'), 'nus-nrwe-1');
  assert.equal(kebab('2026-10-25'), '2026-10-25');
  const tree = [{ label: 'A', href: '/a/', children: [{ label: 'B', href: '/a/b/', children: [{ label: 'C', href: '/a/b/c/' }] }] }];
  assert.ok(bookIndex(tree, '/a/').includes('>b<') && !bookIndex(tree, '/a/').includes('>c<'));
  assert.ok(bookIndex(tree, '/a/b/').includes('>c<'));
  assert.ok(bookIndex(tree, '/a/b/c/').includes('>c<'));
});

test('a code block is a figure with an italic source link under it', () => {
  const url = 'https://github.com/o/r/blob/abc123/src/game/X.CPP#L10-L20';
  const html = codeFigure('s32 f(void) {\n}', `c ${url} Weapons_Check`, (t) => `<b>${t}</b>`);
  assert.equal(html, `<figure class="code-figure"><pre class="code"><code><b>s32 f(void) {\n}</b></code></pre><figcaption><a href="${url}"><em>source</em></a></figcaption></figure>`);
  assert.equal(codeFigure('a < b', 'text', (t) => t), '<figure class="code-figure"><pre class="code"><code>a &lt; b</code></pre></figure>');
});

test('footnotes become superscript links to a bare link list, and a media block is an empty slot', () => {
  const { body, list } = footnotes('text[^1] and more[^2].\n\n[^1]: https://a.test/x\n[^2]: https://b.test/y\n');
  assert.match(body, /text<sup class="ref"><a href="#ref-1" id="cite-1">1<\/a><\/sup> and more<sup class="ref"><a href="#ref-2" id="cite-2">2<\/a><\/sup>\./);
  assert.ok(!body.includes('https://'));
  assert.equal(list, '<ol class="refs"><li id="ref-1"><a href="https://a.test/x">https://a.test/x</a></li><li id="ref-2"><a href="https://b.test/y">https://b.test/y</a></li></ol>');
  assert.deepEqual(footnotes('plain'), { body: 'plain', list: '' });
  assert.equal(codeFigure('', 'media clip of the freeze', (t) => t), '<figure class="media-slot"><figcaption>clip of the freeze</figcaption></figure>');
});

test('no page carries a subtitle', () => {
  for (const [path, html] of render()) {
    if (path.endsWith('.html')) assert.ok(!html.includes('class="sub"'), path);
  }
});

test('markdown tables inside prose wrap in table-wrap and site.css styles prose tables cleanly', async () => {
  const withTable = parsePost(
    '2026/12-14-table-check.md',
    '---\ntitle: table check\ndate: 2026-12-14\ntags: [test]\nsummary: s\n---\n| build | date |\n| --- | ---: |\n| us | 1999 |\n',
  );
  const out = render([withTable]);
  const html = out.get('blog/2026/12-14-table-check/index.html');
  assert.match(html, /<div class="table-wrap"><table>[\s\S]*<th>build<\/th>[\s\S]*<th align="right">date<\/th>[\s\S]*<\/table><\/div>/);
  const siteCss = await readFile(join(ROOT, 'assets', 'css', 'site.css'), 'utf8');
  assert.match(siteCss, /\.prose \.table-wrap\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(siteCss, /\.prose table\s*\{[^}]*border-collapse:\s*collapse/);
  assert.match(siteCss, /\.prose th,\s*\.prose td\s*\{[^}]*padding:/);
});
