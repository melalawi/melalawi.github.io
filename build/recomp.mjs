// Recomp progress pages. Their numbers are measured in house and handed in through the `recomps` list of site.json, so the build
// reads no recomp repository. Only an entry with `publish: true` gets a page.
//   { id, publish, stage }            the port stage letter
//   { id, publish, reached, known }   original functions reached by the baseline movies, of all known ones
import { escapeHtml, heading } from './html.mjs';

const STAGES = { A: 'recomp port', B: 'exact native cutover' };
const FIELDS = ['id', 'publish', 'stage', 'reached', 'known'];
const number = (value) => value.toLocaleString('en-US');

function check(recomp) {
  const { id, publish, stage, reached, known } = recomp;
  const fail = (what) => { throw new Error(`site.json recomps "${id}" ${what}`); };
  if (!/^[a-z0-9-]+$/.test(id)) fail('is not a single lowercase path segment');
  for (const field of Object.keys(recomp)) if (!FIELDS.includes(field)) fail(`has unknown field ${field}`);
  if (typeof publish !== 'boolean') fail('needs publish true or false');
  const counted = reached !== undefined || known !== undefined;
  // An unpublished entry may wait for its numbers; whatever it does hand in must still be right.
  if (!publish && stage === undefined && !counted) return;
  if ((stage !== undefined) === counted || (counted && (reached === undefined || known === undefined))) {
    fail('needs either a stage or reached and known');
  }
  if (!counted && !Object.hasOwn(STAGES, stage)) fail(`has an unknown stage "${stage}"`);
  if (counted && !(Number.isInteger(reached) && Number.isInteger(known) && reached >= 0 && known > 0 && reached <= known)) {
    fail(`has reached ${reached} of known ${known}`);
  }
}

// Every entry is checked; the published ones are returned.
export function publishedRecomps(recomps) {
  if (!Array.isArray(recomps)) throw new Error('site.json needs a recomps list');
  recomps.forEach(check);
  const ids = recomps.map((recomp) => recomp.id);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice) throw new Error(`site.json recomps "${twice}" is listed twice`);
  return recomps.filter((recomp) => recomp.publish);
}

// The page's main column. The share is cut, not rounded, so it reads 100.00% only when complete.
export function recompBody({ id, stage, reached, known }) {
  const [label, value] = stage === undefined
    ? ['original functions reached', `${number(reached)} of ${number(known)} (${(Math.floor((reached * 10000) / known) / 100).toFixed(2)}%)`]
    : ['stage', `${stage}, ${STAGES[stage]}`];
  return `<p class="back"><a href="/attic/">attic</a></p>
${heading(id)}
<dl class="spec"><div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div></dl>`;
}
