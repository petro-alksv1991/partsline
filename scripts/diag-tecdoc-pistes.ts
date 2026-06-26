/**
 * Diagnostic des 4 pistes TecDoc natives — test de faisabilité avant implémentation.
 * Usage: NODE_TLS_REJECT_UNAUTHORIZED=0 npx tsx scripts/diag-tecdoc-pistes.ts
 *
 * Piste 1 : searchType=3 "Numéro comparable" vs logique crossCode/OEM actuelle
 * Piste 2 : assemblyGroupType='U' vs UNIVERSAL_CATEGORIES statique
 * Piste 3 : articleCriteria / badges qualité fournisseur
 * Piste 4 : searchType=10 (universel) et 99 (texte libre flou) vs fuzzy-search
 */
import * as dotenv from 'dotenv';
process.env.DATABASE_URL =
  'postgresql://doadmin:AVNS_zXQc2HGEszM-zbLRMIi@partsline-db-do-user-33885932-0.j.db.ondigitalocean.com:25060/defaultdb?sslmode=require';
dotenv.config();

const TECDOC_ENDPOINT = '/services/TecdocToCatDLB.jsonEndpoint';

function getConfig() {
  return {
    baseUrl:    (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, ''),
    apiKey:     process.env.TECDOC_API_KEY!,
    providerId: parseInt(process.env.TECDOC_PROVIDER_ID!, 10),
  };
}

async function tecDocPost<T>(body: Record<string, unknown>): Promise<T> {
  const { baseUrl, apiKey } = getConfig();
  const resp = await fetch(`${baseUrl}${TECDOC_ENDPOINT}`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
    body:    JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(`TecDoc HTTP ${resp.status}: ${await resp.text()}`);
  return resp.json() as Promise<T>;
}

const normalize = (ref: string) => ref.toUpperCase().replace(/[^A-Z0-9]/g, '');

function fmt(ms: number) { return `${ms}ms`; }
function section(title: string) {
  console.log(`\n${'═'.repeat(72)}`);
  console.log(`  ${title}`);
  console.log('═'.repeat(72));
}
function sub(title: string) {
  console.log(`\n── ${title} ${'─'.repeat(Math.max(0, 66 - title.length))}`);
}

// ══════════════════════════════════════════════════════════════════════════════
// PISTE 1 — searchType=3 "Numéro comparable"
// ══════════════════════════════════════════════════════════════════════════════

async function piste1() {
  section('PISTE 1 — searchType=3 "Numéro comparable"');
  const { providerId } = getConfig();

  const testCases = [
    { label: 'KYB 3448030 (amortisseur Renault Talisman — équivalent connu)', number: '3448030', brand: 'KYB' },
    { label: 'NRF 38631 (valve générique — pollution Mercedes V Class)', number: '38631', brand: 'NRF' },
    { label: 'MANN WK820/16 (filtre carburant — équivalent FEBI 100472)', number: 'WK820/16', brand: 'MANN' },
    { label: 'FEBI 100472 (filtre carburant — équivalent MANN WK820/16)', number: '100472', brand: 'FEBI' },
    { label: 'BOSCH F026402840 (filtre carburant — cas de réf. OEM longue)', number: 'F026402840', brand: 'BOSCH' },
  ];

  for (const tc of testCases) {
    sub(tc.label);
    const t0 = Date.now();
    const raw = await tecDocPost<{
      articles?: Array<{
        dataSupplierId: number;
        articleNumber:  string;
        mfrName:        string;
        genericArticles?: Array<{ genericArticleDescription: string; genericArticleId: number }>;
        oemNumbers?: Array<{ articleNumber: string; brandName?: string }>;
        articleCriteria?: Array<{ criteriaId: number; criteriaDescription: string; criteriaUnitDescription?: string; formattedValue?: string }>;
      }>;
      totalMatchingArticles?: number;
    }>({
      getArticles: {
        articleCountry: 'FR',
        provider:       providerId,
        lang:           'fr',
        perPage:        20,
        page:           1,
        includeAll:     true,
        searchQuery:    tc.number,
        searchType:     3,
      },
    });
    const ms = Date.now() - t0;

    const articles = raw.articles ?? [];
    console.log(`  searchType=3 "${tc.number}": ${articles.length} résultats, total=${raw.totalMatchingArticles ?? 0} [${fmt(ms)}]`);

    // Affiche les 8 premiers résultats
    for (const a of articles.slice(0, 8)) {
      const desc = a.genericArticles?.[0]?.genericArticleDescription ?? '—';
      const gid  = a.genericArticles?.[0]?.genericArticleId ?? 0;
      const oemN = a.oemNumbers?.length ?? 0;
      console.log(`    ${a.mfrName.padEnd(12)} ${a.articleNumber.padEnd(18)} ${desc} (gArticle=${gid}, OEM×${oemN})`);
    }
    if (articles.length > 8) console.log(`    … +${articles.length - 8} autres`);

    // Compare avec searchType=1 (OEM exact)
    const t1 = Date.now();
    const raw1 = await tecDocPost<{ articles?: unknown[]; totalMatchingArticles?: number }>({
      getArticles: {
        articleCountry: 'FR',
        provider:       providerId,
        lang:           'fr',
        perPage:        20,
        page:           1,
        includeAll:     true,
        searchQuery:    tc.number,
        searchType:     1,
      },
    });
    const ms1 = Date.now() - t1;
    console.log(`  searchType=1  "${tc.number}": ${(raw1.articles ?? []).length} résultats, total=${raw1.totalMatchingArticles ?? 0} [${fmt(ms1)}]`);
    console.log(`  Δ articles: type3=${articles.length} vs type1=${(raw1.articles ?? []).length} — ${articles.length > (raw1.articles ?? []).length ? 'TYPE3 PLUS LARGE' : articles.length < (raw1.articles ?? []).length ? 'TYPE3 PLUS PETIT' : 'IDENTIQUE'}`);
  }

  // Test de cohérence : MANN WK820/16 via type=3 doit retourner FEBI 100472 comme équivalent
  sub('Cohérence croisée : MANN WK820/16 — FEBI 100472 sont-ils liés par searchType=3 ?');
  const mannRaw = await tecDocPost<{ articles?: Array<{ dataSupplierId: number; articleNumber: string; mfrName: string }> }>({
    getArticles: {
      articleCountry: 'FR', provider: providerId, lang: 'fr',
      perPage: 50, page: 1, includeAll: true,
      searchQuery: 'WK820/16', searchType: 3,
    },
  });
  const mannNorm  = normalize('WK820/16');
  const febiNorm  = normalize('100472');
  const mannFound = (mannRaw.articles ?? []).find(a => normalize(a.articleNumber) === febiNorm && a.mfrName.toUpperCase().includes('FEBI'));
  const febiFound = (mannRaw.articles ?? []).find(a => a.mfrName.toUpperCase().includes('FEBI'));
  console.log(`  FEBI dans résultats searchType=3("WK820/16") : ${febiFound ? `✓ OUI — ${febiFound.mfrName} ${febiFound.articleNumber}` : '✗ NON'}`);
  if (febiFound && normalize(febiFound.articleNumber) !== febiNorm) {
    console.log(`  (articleNumber FEBI retourné: ${febiFound.articleNumber} — pas exactement 100472)`);
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// PISTE 2 — assemblyGroupType='U' (articles universels)
// ══════════════════════════════════════════════════════════════════════════════

async function piste2() {
  section('PISTE 2 — assemblyGroupType natif (U=universel vs P=pièce véhicule)');
  const { providerId } = getConfig();

  const UNIVERSAL_CATS_CURRENT = [
    'lubrifiants', 'nettoyant-et-absorbant', 'pneus-jantes-et-accessoires',
    // sous-catégories identifiées comme universelles
    'liquides-de-transmission', 'lubrifiants-moteurs', 'liquide-de-frein', 'fluides-hydrauliques',
    'liquide-de-refroidissement', 'adblue', 'lave-glace', 'oil-additives',
    'nettoyant-plastique', 'nettoyant-frein', 'huile-pour-compresseur', 'boulons-de-roue',
  ];

  const testKTypes = [119579, 108006, 32161];  // Sprinter 219, C-Class S205, E-Class W212

  sub('A. Facettes assemblyGroupType=U (catégories universelles) vs P (véhicule)');
  for (const kt of testKTypes) {
    const [rawU, rawP] = await Promise.all([
      tecDocPost<{ assemblyGroupFacets?: { counts?: Array<{ assemblyGroupNodeId: number; assemblyGroupName: string; count: number }> } }>({
        getArticles: {
          articleCountry: 'FR', provider: providerId, lang: 'fr',
          perPage: 0, page: 1,
          linkageTargetId: kt, linkageTargetType: 'P',
          assemblyGroupFacetOptions: { enabled: true, assemblyGroupType: 'U', includeCompleteTree: true },
        },
      }),
      tecDocPost<{ assemblyGroupFacets?: { counts?: Array<{ assemblyGroupNodeId: number; assemblyGroupName: string; count: number }> } }>({
        getArticles: {
          articleCountry: 'FR', provider: providerId, lang: 'fr',
          perPage: 0, page: 1,
          linkageTargetId: kt, linkageTargetType: 'P',
          assemblyGroupFacetOptions: { enabled: true, assemblyGroupType: 'P', includeCompleteTree: true },
        },
      }),
    ]);

    const uGroups = rawU.assemblyGroupFacets?.counts ?? [];
    const pGroups = rawP.assemblyGroupFacets?.counts ?? [];
    console.log(`\n  kType=${kt}: assemblyGroupType=U → ${uGroups.length} facettes, type=P → ${pGroups.length} facettes`);
    if (uGroups.length > 0) {
      console.log('  Facettes type=U :');
      uGroups.slice(0, 15).forEach(g => console.log(`    nodeId=${g.assemblyGroupNodeId.toString().padEnd(8)} count=${g.count.toString().padEnd(6)} "${g.assemblyGroupName}"`));
      if (uGroups.length > 15) console.log(`    … +${uGroups.length - 15} autres`);
    } else {
      console.log('  → Aucune facette type=U pour ce kType (comme attendu si les universels ne sont pas liés au véhicule)');
    }
  }

  sub('B. Articles type=U sans kType (universels purs — sans linkage véhicule)');
  const rawUGlobal = await tecDocPost<{
    assemblyGroupFacets?: { counts?: Array<{ assemblyGroupNodeId: number; assemblyGroupName: string; count: number }> };
    totalMatchingArticles?: number;
  }>({
    getArticles: {
      articleCountry: 'FR', provider: providerId, lang: 'fr',
      perPage: 0, page: 1,
      assemblyGroupFacetOptions: { enabled: true, assemblyGroupType: 'U', includeCompleteTree: true },
    },
  });
  const uGlobal = rawUGlobal.assemblyGroupFacets?.counts ?? [];
  console.log(`  Sans kType — type=U → ${uGlobal.length} facettes universelles`);
  uGlobal.slice(0, 20).forEach(g => console.log(`    nodeId=${g.assemblyGroupNodeId.toString().padEnd(8)} count=${g.count.toString().padEnd(6)} "${g.assemblyGroupName}"`));
  if (uGlobal.length > 20) console.log(`  … +${uGlobal.length - 20} autres`);

  sub('C. Comparaison avec UNIVERSAL_CATEGORIES actuel (15 catégories statiques)');
  console.log('  UNIVERSAL_CATEGORIES actuel :');
  UNIVERSAL_CATS_CURRENT.forEach(c => console.log(`    ${c}`));
  console.log('\n  → TecDoc U-type couvre-t-il ces catégories ?');
  console.log('    (comparer les facettes type=U avec les slugs ci-dessus manuellement)');
  console.log('    (si type=U ne s\'applique qu\'aux articles SANS kType, notre liste statique reste nécessaire)');
}

// ══════════════════════════════════════════════════════════════════════════════
// PISTE 3 — articleCriteria / badges qualité fournisseur
// ══════════════════════════════════════════════════════════════════════════════

async function piste3() {
  section('PISTE 3 — articleCriteria / badges qualité fournisseur');
  const { providerId } = getConfig();

  sub('A. articleCriteria sur NRF 38631 (valve générique polluante)');
  const nrfRaw = await tecDocPost<{
    articles?: Array<{
      dataSupplierId: number;
      articleNumber:  string;
      mfrName:        string;
      genericArticles?: Array<{ genericArticleId: number; genericArticleDescription: string }>;
      oemNumbers?: Array<{ articleNumber: string; brandName?: string }>;
      articleCriteria?: Array<{
        criteriaId:                number;
        criteriaDescription:       string;
        criteriaUnitDescription?:  string;
        formattedValue?:           string;
        rawValue?:                 string;
        immediateDisplay?:         boolean;
        isOptional?:               boolean;
      }>;
    }>;
  }>({
    getArticles: {
      articleCountry: 'FR', provider: providerId, lang: 'fr',
      perPage: 10, page: 1, includeAll: true,
      searchQuery: '38631', searchType: 1,
    },
  });

  const nrfArticles = (nrfRaw.articles ?? []).filter(a => a.mfrName.toUpperCase().includes('NRF'));
  console.log(`  NRF 38631 trouvé : ${nrfArticles.length} article(s) NRF dans searchType=1`);
  for (const a of nrfArticles.slice(0, 3)) {
    const gid = a.genericArticles?.[0]?.genericArticleId ?? 0;
    const gdesc = a.genericArticles?.[0]?.genericArticleDescription ?? '—';
    console.log(`\n  ${a.mfrName} ${a.articleNumber} | genericArticle: ${gid} "${gdesc}"`);
    console.log(`  OEM refs (${a.oemNumbers?.length ?? 0}) : ${a.oemNumbers?.slice(0,5).map(o => o.articleNumber).join(', ')}${(a.oemNumbers?.length ?? 0) > 5 ? '...' : ''}`);
    const criteria = a.articleCriteria ?? [];
    if (criteria.length > 0) {
      console.log(`  articleCriteria (${criteria.length}) :`);
      criteria.slice(0, 8).forEach(c => console.log(`    [${c.criteriaId}] "${c.criteriaDescription}" = "${c.formattedValue ?? c.rawValue ?? '—'}" ${c.criteriaUnitDescription ?? ''}`));
    } else {
      console.log('  articleCriteria : (vide ou non retourné)');
    }
  }

  sub('B. articleCriteria sur NISSENS 890717 (compresseur AC — faux positif documenté)');
  const nissensRaw = await tecDocPost<{
    articles?: Array<{
      dataSupplierId: number; articleNumber: string; mfrName: string;
      genericArticles?: Array<{ genericArticleId: number; genericArticleDescription: string }>;
      articleCriteria?: Array<{ criteriaId: number; criteriaDescription: string; formattedValue?: string }>;
    }>;
  }>({
    getArticles: {
      articleCountry: 'FR', provider: providerId, lang: 'fr',
      perPage: 10, page: 1, includeAll: true,
      searchQuery: '890717', searchType: 1,
    },
  });
  const nissens = (nissensRaw.articles ?? []).find(a => normalize(a.articleNumber) === '890717');
  if (nissens) {
    const gdesc = nissens.genericArticles?.[0]?.genericArticleDescription ?? '—';
    const gid   = nissens.genericArticles?.[0]?.genericArticleId ?? 0;
    console.log(`  NISSENS 890717 | genericArticle: ${gid} "${gdesc}"`);
    const criteria = nissens.articleCriteria ?? [];
    if (criteria.length > 0) {
      console.log(`  articleCriteria (${criteria.length}) :`);
      criteria.slice(0, 8).forEach(c => console.log(`    [${c.criteriaId}] "${c.criteriaDescription}" = "${c.formattedValue ?? '—'}"`));
    } else {
      console.log('  articleCriteria : (vide)');
    }
  } else {
    console.log('  NISSENS 890717 non trouvé via searchType=1');
  }

  sub('C. getBrands — champ de qualification PDS/CDS/certifié ?');
  const brandsRaw = await tecDocPost<{
    brands?: Array<{
      brandId:      number;
      brandName:    string;
      dataSupplierInfo?: { isPDS?: boolean; isCDS?: boolean; dataQualityLevel?: string };
      qualifier?:   string;
      isPDS?:       boolean;
      isCDS?:       boolean;
    }>;
    dataSupplierId?: number;
  }>({
    getBrands: {
      provider: providerId,
      lang: 'fr',
    },
  });

  const brands = (brandsRaw as any).brands ?? (brandsRaw as any).data?.brands ?? [];
  console.log(`  getBrands retourne : ${JSON.stringify(Object.keys(brandsRaw))}`);
  // Explore la structure réelle
  const rawStr = JSON.stringify(brandsRaw).slice(0, 1500);
  console.log(`  Raw (1500 chars): ${rawStr}`);

  sub('D. genericArticleId comme signal de qualité — NRF 38631 genericArticle=2920 détecte-t-il le problème ?');
  // genericArticleId=2920 = "Valve de réglage, compresseur" → composant interne générique
  // Si on pouvait filtrer ces articles (genericArticleId dans liste noire), la pollution serait évitée
  const GENERIC_COMPONENT_IDS = [2920, 100, 200]; // exemples → valves, joints, raccords
  console.log('  NRF 38631 → genericArticleId=2920 "Valve de réglage, compresseur"');
  console.log('  NISSENS 890717 → compresseur AC (devrait matcher) — genericArticleId différent');
  console.log('  → Si les articles polluants ont systématiquement des genericArticleId "composant" :');
  console.log('    on pourrait filtrer en buildOemSet() les articles avec genericArticleId dans une liste noire.');
  console.log('  → Faisabilité : oui, mais nécessite de cataloguer les genericArticleIds "composants génériques"');
}

// ══════════════════════════════════════════════════════════════════════════════
// PISTE 4 — searchType=10 (universel) et 99 (texte libre flou)
// ══════════════════════════════════════════════════════════════════════════════

async function piste4() {
  section('PISTE 4 — searchType=10 (universel) et 99 (texte libre flou)');
  const { providerId } = getConfig();

  const queryTests = [
    { q: 'filtre carburant bosch', label: 'requête exacte multi-mots' },
    { q: 'bosh filtre',            label: 'faute de frappe "bosh"' },
    { q: 'filtre carbrant',        label: 'faute de frappe "carbrant"' },
    { q: 'plaquette frein avant',  label: 'requête catégorie générique' },
    { q: 'WK82016',                label: 'numéro de pièce connu (MANN WK820/16)' },
  ];

  for (const { q, label } of queryTests) {
    sub(`"${q}" — ${label}`);
    const [raw10, raw99, raw1] = await Promise.all([
      tecDocPost<{ articles?: unknown[]; totalMatchingArticles?: number }>({
        getArticles: {
          articleCountry: 'FR', provider: providerId, lang: 'fr',
          perPage: 10, page: 1, includeAll: true,
          searchQuery: q, searchType: 10,
        },
      }).catch(e => ({ articles: [], totalMatchingArticles: 0, error: String(e) })),
      tecDocPost<{ articles?: unknown[]; totalMatchingArticles?: number }>({
        getArticles: {
          articleCountry: 'FR', provider: providerId, lang: 'fr',
          perPage: 10, page: 1, includeAll: true,
          searchQuery: q, searchType: 99,
        },
      }).catch(e => ({ articles: [], totalMatchingArticles: 0, error: String(e) })),
      tecDocPost<{ articles?: unknown[]; totalMatchingArticles?: number }>({
        getArticles: {
          articleCountry: 'FR', provider: providerId, lang: 'fr',
          perPage: 10, page: 1, includeAll: true,
          searchQuery: q, searchType: 1,
        },
      }).catch(e => ({ articles: [], totalMatchingArticles: 0, error: String(e) })),
    ]);

    const r10 = (raw10 as any);
    const r99 = (raw99 as any);
    const r1  = (raw1 as any);
    console.log(`  searchType=10 (universel)    : ${(r10.articles ?? []).length} articles, total=${r10.totalMatchingArticles ?? 0}${r10.error ? ' ← ERREUR: '+r10.error.slice(0,80) : ''}`);
    console.log(`  searchType=99 (texte libre)  : ${(r99.articles ?? []).length} articles, total=${r99.totalMatchingArticles ?? 0}${r99.error ? ' ← ERREUR: '+r99.error.slice(0,80) : ''}`);
    console.log(`  searchType=1  (OEM/ref)      : ${(r1.articles  ?? []).length} articles, total=${r1.totalMatchingArticles  ?? 0}${r1.error  ? ' ← ERREUR: '+r1.error.slice(0,80)  : ''}`);

    // Affiche les 3 premiers résultats du type le plus fructueux
    const best = [(r10.articles ?? []), (r99.articles ?? [])].sort((a,b) => b.length-a.length)[0] as any[];
    if (best.length > 0) {
      console.log(`  Top 3 résultats (type le plus fructueux) :`);
      best.slice(0, 3).forEach((a: any) => {
        const desc = a.genericArticles?.[0]?.genericArticleDescription ?? '—';
        console.log(`    ${(a.mfrName ?? '?').padEnd(15)} ${(a.articleNumber ?? '?').padEnd(20)} "${desc}"`);
      });
    }
  }

  sub('Verdict latence searchType=10 vs 99 sur 5 requêtes consécutives');
  const timings10: number[] = [];
  const timings99: number[] = [];
  for (const { q } of queryTests) {
    const t0 = Date.now();
    await tecDocPost({ getArticles: { articleCountry:'FR', provider:providerId, lang:'fr', perPage:10, page:1, searchQuery:q, searchType:10 } }).catch(()=>{});
    timings10.push(Date.now()-t0);
    const t1 = Date.now();
    await tecDocPost({ getArticles: { articleCountry:'FR', provider:providerId, lang:'fr', perPage:10, page:1, searchQuery:q, searchType:99 } }).catch(()=>{});
    timings99.push(Date.now()-t1);
  }
  const avg = (arr: number[]) => Math.round(arr.reduce((a,b)=>a+b,0)/arr.length);
  console.log(`  Latence moyenne searchType=10 : ${fmt(avg(timings10))} (min=${fmt(Math.min(...timings10))}, max=${fmt(Math.max(...timings10))})`);
  console.log(`  Latence moyenne searchType=99 : ${fmt(avg(timings99))} (min=${fmt(Math.min(...timings99))}, max=${fmt(Math.max(...timings99))})`);
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN
// ══════════════════════════════════════════════════════════════════════════════

async function main() {
  console.log('\nDIAGNOSTIC TECDOC — 4 PISTES NATIVES');
  console.log(new Date().toISOString());

  await piste1();
  await piste2();
  await piste3();
  await piste4();

  console.log('\n\n' + '═'.repeat(72));
  console.log('  FIN DU DIAGNOSTIC');
  console.log('═'.repeat(72));
}

main().catch(e => { console.error(e); process.exit(1); });
