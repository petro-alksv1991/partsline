/**
 * PISTE 2 — sonde : articleStatusId présent dans getArticles ? + libellés Key Table 73. LECTURE SEULE.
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
  if (typeof obj === 'object') for (const k of Object.keys(obj)) { if (needle.test(k)) hits.push(`${path}.${k} = ${JSON.stringify(obj[k])}`.slice(0, 140)); findKeys(obj[k], needle, `${path}.${k}`, hits, depth + 1); }
  return hits;
}

async function main() {
  // 1) Key Table 73 (statuts d'article) — libellés exacts.
  for (const method of ['getKeyTableEntries', 'getKeyValues']) {
    const j = await post({ [method]: { provider: PID, lang: 'fr', keyTableId: 73 } });
    console.log(`\n=== ${method}(73) ===`);
    if (j.__err) { console.log('  err', j.__err, j.__txt); continue; }
    console.log('  top keys:', Object.keys(j).join(', '));
    const arr = j.keyTableEntries ?? j.keyValues ?? j.entries ?? j.data ?? [];
    for (const e of (Array.isArray(arr) ? arr : []).slice(0, 30)) console.log('   ', JSON.stringify(e));
  }

  // 2) articleStatusId sur un article (includeAll) — où se trouve-t-il ?
  const j = await post({ getArticles: { provider: PID, articleCountry: 'FR', lang: 'fr', perPage: 3, page: 1, searchQuery: 'DBSR300', searchType: 0, searchMatchType: 'exact', includeAll: true } });
  console.log('\n=== article DBSR300 (Bailcast, source FP) ===');
  if (j.__err) console.log('  err', j.__err, j.__txt);
  else { const a = j.articles?.[0]; if (a) { console.log('  status-like fields:', findKeys(a, /status/i).join(' | ') || '∅'); console.log('  misc =', JSON.stringify(a.misc)); console.log('  replacedByArticles =', JSON.stringify(a.replacedByArticles)); console.log('  replacesArticles =', JSON.stringify(a.replacesArticles)); } else console.log('  aucun article'); }
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
