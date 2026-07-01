/**
 * PISTE 1 — sonde #2 : referenceTypeKey existe-t-il SOUS UN AUTRE flag (comparableNumbers,
 * includeAll) ou nulle part ? Dump des clés + recherche de "referenceType"/"matchingType". LECTURE SEULE.
 */
import * as dotenv from 'dotenv'; dotenv.config();
const EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';
const KEY = process.env.TECDOC_API_KEY!, PID = Number(process.env.TECDOC_PROVIDER_ID);
async function post(body: any): Promise<any> {
  const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': KEY }, body: JSON.stringify(body) });
  if (!r.ok) return { __err: r.status, __txt: (await r.text()).slice(0, 300) };
  return r.json();
}
function findKeys(obj: any, needle: RegExp, path = '', hits: string[] = [], depth = 0): string[] {
  if (depth > 6 || obj == null) return hits;
  if (Array.isArray(obj)) { if (obj.length) findKeys(obj[0], needle, path + '[0]', hits, depth + 1); return hits; }
  if (typeof obj === 'object') for (const k of Object.keys(obj)) { if (needle.test(k)) hits.push(`${path}.${k} = ${JSON.stringify(obj[k])}`.slice(0, 120)); findKeys(obj[k], needle, `${path}.${k}`, hits, depth + 1); }
  return hits;
}

async function main() {
  // A) searchType=1 sur la réf FP, avec un maximum d'includes, sur 1 article.
  const flags = { includeOEMNumbers: true, includeComparableNumbers: true, includeArticleReferences: true, includeAll: true };
  const j = await post({ getArticles: { provider: PID, articleCountry: 'FR', lang: 'fr', perPage: 3, page: 1, searchQuery: '1417203SX', searchType: 0, searchMatchType: 'exact', ...flags } });
  if (j.__err) { console.log('A ERR', j.__err, j.__txt); }
  else {
    const a = j.articles?.[0];
    console.log('A) article 1417203SX (STELLOX) — top-level keys :', a ? Object.keys(a).join(', ') : 'aucun');
    if (a) {
      console.log('   recherche "referenceType|matchingType|refType|typeKey" dans l\'article :');
      const hits = findKeys(a, /referenceType|matchingType|refType|typeKey|reference.*type/i);
      console.log(hits.length ? hits.map(h => '     ' + h).join('\n') : '     ∅ AUCUN champ de ce type');
      if (a.oemNumbers?.[0]) console.log('   oemNumbers[0] keys :', Object.keys(a.oemNumbers[0]).join(', '));
      if (a.comparableNumbers?.[0]) console.log('   comparableNumbers[0] :', JSON.stringify(a.comparableNumbers[0]));
      if (a.articleReferences?.[0]) console.log('   articleReferences[0] :', JSON.stringify(a.articleReferences[0]));
    }
  }
  // B) top-level réponse : sections disponibles
  console.log('\nB) réponse top-level keys :', Object.keys(j).join(', '));
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
