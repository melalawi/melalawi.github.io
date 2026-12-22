// Cartridge IDs and the totals check for the cake unbake page, read from each repo's published files at build time.
//   progress.json (schema 2)      the cart of each version: its ID and the counts the page shows
//   README.md                     per version: "| <v> (<cartridge ID>, ...) |" over its ROM tree: "├ code" and "functions" bars
// A cartridge ID is taken from progress.json and must equal the README's. Every total the page shows must equal
// the README's, or the build fails and names each mismatch.
import { flatCart, rawUrl } from '../assets/js/cake.js';

const count = (text) => Number(text.replace(/,/g, ''));

// Per version in the README: { id, code: [matched, total], functions: [matched, total] }.
export function parseReadme(text) {
  const entries = new Map();
  const block = /\| ([\w.-]+) \(([A-Z0-9-]+),[^\n]*\|\n\|---\|\n\| <pre>([\s\S]*?)<\/pre>/g;
  for (const [, version, id, body] of text.matchAll(block)) {
    const pair = (label) => {
      const m = new RegExp(`<code>(?:[├└] )?${label}\\s+\\[[^\\]]*\\]\\s+[\\d.]+%\\s+(?:\\(~[\\d.]+%\\)\\s+)?([\\d,]+) of ([\\d,]+)`).exec(body);
      return m ? [count(m[1]), count(m[2])] : null;
    };
    entries.set(version, { id, code: pair('code'), functions: pair('functions') });
  }
  return entries;
}

// The mismatches of one version between its progress.json cart (schema 2) and README entry.
export function mismatches(version, cart, readme) {
  if (!readme) return [`${version}: README has no entry`];
  const same = (what, values) => (new Set(values.map(([, v]) => JSON.stringify(v))).size > 1
    ? [`${version} ${what}: ${values.map(([source, v]) => `${source} ${JSON.stringify(v)}`).join(', ')}`]
    : []);
  const cartId = cart.cartridge_id || cart.id;
  const fnCount = Number.isInteger(cart.functions.exact) ? cart.functions.exact : cart.functions.matched;
  const codeCount = Number.isInteger(cart.code.exact) ? cart.code.exact : cart.code.matched;
  return [
    ...same('cartridge', [['progress', cartId], ['README', readme.id]]),
    ...same('matched fn', [['progress', fnCount], ['README', readme.functions && readme.functions[0]]]),
    ...same('total fn', [['progress', cart.functions.total], ['README', readme.functions && readme.functions[1]]]),
    ...same('matched bytes', [['progress', codeCount], ['README', readme.code && readme.code[0]]]),
    ...same('total bytes', [['progress', cart.code.total], ['README', readme.code && readme.code[1]]]),
  ];
}

// The cartridge ID of the game's default version after every listed version's totals agree; throws on any mismatch.
// A game whose repo has no schema 2 progress.json on main keeps its page, named by the cartridge ID its README gives:
// the READMEs link to that page, and it reads its numbers live, so it fills in once the repo publishes them again.
// A game whose README cannot be read (a private repo) takes the `cartridge` its site.json entry gives, so its page
// stands for the links that point at it. Only a game with neither is left out (null).
export async function cartridgeId(game, fetchText) {
  const get = (path) => fetchText(rawUrl(game.repo, path));
  const missing = (error) => {
    if (error.status === 404) return null;
    throw error;
  };
  const progress = await get('progress.json').then(JSON.parse, missing);
  if (!progress || progress.schema !== 2) {
    const entry = parseReadme((await get('README.md').catch(missing)) || '').get(game.default);
    const id = entry ? entry.id : game.cartridge || null;
    console.warn(id
      ? `${game.repo}: no schema 2 progress.json on main, page built without numbers`
      : `skipping ${game.repo}: no schema 2 progress.json on main`);
    return id;
  }
  const readme = parseReadme(await get('README.md'));
  const carts = progress.carts.map(flatCart);
  const problems = game.versions.flatMap((version) => {
    const cart = carts.find((c) => c.version === version);
    return cart ? mismatches(version, cart, readme.get(version)) : [`${version}: progress.json has no cart`];
  });
  if (problems.length) throw new Error(`${game.repo} totals disagree:\n${problems.join('\n')}`);
  const def = carts.find((c) => c.version === game.default);
  return def.cartridge_id || def.id;
}

export async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw Object.assign(new Error(`${url}: HTTP ${response.status}`), { status: response.status });
  return response.text();
}
