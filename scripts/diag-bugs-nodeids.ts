/**
 * Діагностика 4 багів: відсутні продукти при пошуку за автомобілем + категорією.
 *
 * Методологія (обов'язково для кожного бага):
 *   Step A — відтворити поточний збій (figé nodeId → 0 результатів)
 *   Step B — отримати реальне дерево assemblyGroup для цього kType
 *   Step C — підтвердити результати через реальний nodeId
 *   Step D — пошук за референцем (підтверджено функціональний)
 *
 * Запуск: npx tsx scripts/diag-bugs-nodeids.ts 2>&1 | tee diag-output.txt
 */

import * as dotenv from 'dotenv';
dotenv.config();
import { DEFAULT_TECDOC_PARAMS } from '../lib/tecdoc';

const API_KEY     = process.env.TECDOC_API_KEY!;
const PROVIDER_ID = Number(process.env.TECDOC_PROVIDER_ID!);
const BASE_URL    = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '');
const ENDPOINT    = `${BASE_URL}/services/TecdocToCatDLB.jsonEndpoint`;

// ─── Базовий HTTP запит ────────────────────────────────────────────────────────

async function tecdocPost(body: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(ENDPOINT, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': API_KEY },
    body:    JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

// ─── Step B — отримати повне дерево assemblyGroup для kType ───────────────────

interface FacetEntry { assemblyGroupNodeId: number; assemblyGroupName: string; count: number }

async function stepB_getTree(ktype: number, linkageType = 'P'): Promise<FacetEntry[]> {
  console.log(`\n[STEP B] Запит повного дерева facets для kType=${ktype} linkageType=${linkageType}`);
  const raw = await tecdocPost({
    getArticles: {
      provider:       PROVIDER_ID,
      ...DEFAULT_TECDOC_PARAMS,
      perPage:        0,
      page:           1,
      linkageTargetId:   ktype,
      linkageTargetType: linkageType,
      assemblyGroupFacetOptions: {
        enabled:             true,
        assemblyGroupType:   'P',
        includeCompleteTree: true,
      },
    },
  }) as { assemblyGroupFacets?: { counts?: FacetEntry[] } };
  const facets = raw.assemblyGroupFacets?.counts ?? [];
  console.log(`[STEP B] Отримано ${facets.length} facets`);
  return facets;
}

// ─── Step A — відтворити збій: figé nodeIds → кількість артикулів ─────────────

async function stepA_testFiged(ktype: number, nodeIds: number[], linkageType = 'P', label: string): Promise<number> {
  console.log(`\n[STEP A] Тест figé nodeIds=${JSON.stringify(nodeIds)} для kType=${ktype} (${label})`);
  const raw = await tecdocPost({
    getArticles: {
      provider:          PROVIDER_ID,
      ...DEFAULT_TECDOC_PARAMS,
      perPage:           50,
      page:              1,
      includeAll:        true,
      linkageTargetId:   ktype,
      linkageTargetType: linkageType,
      assemblyGroupNodeIds: nodeIds,
    },
  }) as { totalMatchingArticles?: number; articles?: unknown[] };
  const count = raw.totalMatchingArticles ?? raw.articles?.length ?? 0;
  console.log(`[STEP A] totalMatchingArticles=${count} (очікувалось > 0)`);
  return count;
}

// ─── Step C — підтвердити результати з реальним nodeId ───────────────────────

async function stepC_testNodeId(ktype: number, nodeId: number, linkageType = 'P', label: string): Promise<{ count: number; articleNumbers: string[] }> {
  console.log(`\n[STEP C] Тест nodeId=${nodeId} для kType=${ktype} (${label})`);
  const raw = await tecdocPost({
    getArticles: {
      provider:          PROVIDER_ID,
      ...DEFAULT_TECDOC_PARAMS,
      perPage:           100,
      page:              1,
      includeAll:        true,
      linkageTargetId:   ktype,
      linkageTargetType: linkageType,
      assemblyGroupNodeIds: nodeId,
    },
  }) as { totalMatchingArticles?: number; articles?: Array<{ articleNumber: string; mfrName: string; oemNumbers?: Array<{ articleNumber: string }> }> };
  const count = raw.totalMatchingArticles ?? raw.articles?.length ?? 0;
  const articles = raw.articles ?? [];
  console.log(`[STEP C] totalMatchingArticles=${count}`);
  for (const a of articles.slice(0, 10)) {
    const oems = (a.oemNumbers ?? []).map(o => o.articleNumber).slice(0, 3).join(', ');
    console.log(`  → ${a.mfrName} ${a.articleNumber}  OEMs: ${oems}`);
  }
  return { count, articleNumbers: articles.map(a => a.articleNumber) };
}

// ─── Step D — pошук за референцем OE ────────────────────────────────────────

async function stepD_searchByRef(ref: string, ktype?: number): Promise<number> {
  console.log(`\n[STEP D] Пошук за OE ref="${ref}" kType=${ktype ?? 'none'}`);
  const body: Record<string, unknown> = {
    getArticles: {
      provider:       PROVIDER_ID,
      ...DEFAULT_TECDOC_PARAMS,
      perPage:        20,
      page:           1,
      includeAll:     true,
      searchQuery:    ref,
      searchType:     1,
      searchMatchType: 'exact',
    },
  };
  if (ktype) { (body.getArticles as Record<string, unknown>).linkageTargetId = ktype; (body.getArticles as Record<string, unknown>).linkageTargetType = 'P'; }
  const raw = await tecdocPost(body) as { totalMatchingArticles?: number; articles?: Array<{ articleNumber: string; mfrName: string }> };
  const count = raw.totalMatchingArticles ?? raw.articles?.length ?? 0;
  console.log(`[STEP D] totalMatchingArticles=${count}`);
  for (const a of (raw.articles ?? []).slice(0, 5)) {
    console.log(`  → ${a.mfrName} ${a.articleNumber}`);
  }
  return count;
}

// ─── Пошук nodeId за ключовим словом в дереві ─────────────────────────────────

function findNodeIds(facets: FacetEntry[], keywords: string[]): FacetEntry[] {
  const kw = keywords.map(k => k.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  return facets.filter(f => {
    const name = f.assemblyGroupName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return kw.some(k => name.includes(k));
  });
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('═══════════════════════════════════════════════════════════════════════════');
  console.log('ДІАГНОСТИКА БАГІВ 1-4 — МЕТОД A→D');
  console.log('═══════════════════════════════════════════════════════════════════════════');

  // ══════════════════════════════════════════════════════════════════════════════
  // БАГ 1 — Kit transmission automatique (kType=32870, Sprinter 216 CDI)
  // ══════════════════════════════════════════════════════════════════════════════
  console.log('\n\n════════════════════════════════════════════════════════');
  console.log('БАГ 1 — Kit transmission automatique — kType=32870');
  console.log('════════════════════════════════════════════════════════');

  const BUG1_KTYPE = 32870;

  // Step A — поточний override [103475, 706914]
  await stepA_testFiged(BUG1_KTYPE, [103475, 706914], 'P', 'kit-de-vidange-d-huile-pour-transmission-automatique');

  // Step B — повне дерево для цього kType
  const tree1 = await stepB_getTree(BUG1_KTYPE, 'P');

  // Знаходимо всі вузли, пов'язані з "transmission" / "boîte" / "automatique"
  const transNodes1 = findNodeIds(tree1, ['transmission', 'boite', 'automatique', 'vidange', 'kit']);
  console.log('\n[STEP B] Вузли для "transmission/boite/automatique/vidange":');
  for (const n of transNodes1) console.log(`  nodeId=${n.assemblyGroupNodeId}  "${n.assemblyGroupName}"  count=${n.count}`);

  // Показуємо весь список для повного огляду (перші 60)
  console.log('\n[STEP B] ПОВНИЙ список facets (топ 60 по count):');
  const sorted1 = [...tree1].sort((a, b) => b.count - a.count).slice(0, 60);
  for (const n of sorted1) console.log(`  nodeId=${n.assemblyGroupNodeId}  "${n.assemblyGroupName}"  count=${n.count}`);

  // Step C — тестуємо перспективні nodeId
  for (const n of transNodes1.slice(0, 5)) {
    await stepC_testNodeId(BUG1_KTYPE, n.assemblyGroupNodeId, 'P', n.assemblyGroupName);
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // БАГ 2 — Câble de frein à main (kType=32870, ref=9064202085)
  // ══════════════════════════════════════════════════════════════════════════════
  console.log('\n\n════════════════════════════════════════════════════════');
  console.log('БАГ 2 — Câble frein à main — kType=32870 ref=9064202085');
  console.log('════════════════════════════════════════════════════════');

  const BUG2_KTYPE = 32870;

  // Step A — поточний override [100034]
  await stepA_testFiged(BUG2_KTYPE, [100034], 'P', 'cble-de-frein-main');

  // Step B — дерево вже отримано (tree1), шукаємо "câble" / "stationnement" / "frein"
  const brakeNodes = findNodeIds(tree1, ['cable', 'frein', 'stationnement', 'tirette', 'main']);
  console.log('\n[STEP B] Вузли для "cable/frein/stationnement/tirette":');
  for (const n of brakeNodes) console.log(`  nodeId=${n.assemblyGroupNodeId}  "${n.assemblyGroupName}"  count=${n.count}`);

  // Step D — пошук за OE ref
  await stepD_searchByRef('9064202085', BUG2_KTYPE);
  await stepD_searchByRef('A9064202085', BUG2_KTYPE);
  await stepD_searchByRef('1987482032', BUG2_KTYPE); // BOSCH без espaces
  await stepD_searchByRef('1 987 482 032', BUG2_KTYPE);

  // Step C — тестуємо всі nodes знайдені
  for (const n of brakeNodes.slice(0, 6)) {
    await stepC_testNodeId(BUG2_KTYPE, n.assemblyGroupNodeId, 'P', n.assemblyGroupName);
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // БАГ 3 — Kit courroie distribution (Passat B8, kType=106635)
  // ══════════════════════════════════════════════════════════════════════════════
  console.log('\n\n════════════════════════════════════════════════════════');
  console.log('БАГ 3 — Kit courroie distribution — kType=106635 (Passat B8)');
  console.log('════════════════════════════════════════════════════════');

  const BUG3_KTYPE = 106635;

  // Step A — поточний override [100411]
  await stepA_testFiged(BUG3_KTYPE, [100411], 'V', 'courroie-de-distribution');

  // Step B — дерево для Passat B8
  const tree3 = await stepB_getTree(BUG3_KTYPE, 'V');

  // Знаходимо вузли для "courroie" / "distribution" / "pompe" / "kit"
  const distribNodes3 = findNodeIds(tree3, ['courroie', 'distribution', 'pompe', 'kit', 'chaine']);
  console.log('\n[STEP B] Вузли для "courroie/distribution/pompe/kit/chaine":');
  for (const n of distribNodes3) console.log(`  nodeId=${n.assemblyGroupNodeId}  "${n.assemblyGroupName}"  count=${n.count}`);

  console.log('\n[STEP B] ПОВНИЙ список facets (топ 40):');
  const sorted3 = [...tree3].sort((a, b) => b.count - a.count).slice(0, 40);
  for (const n of sorted3) console.log(`  nodeId=${n.assemblyGroupNodeId}  "${n.assemblyGroupName}"  count=${n.count}`);

  // Step D — пошук за ref INA 530 0699 31
  await stepD_searchByRef('530 0699 31', BUG3_KTYPE);
  await stepD_searchByRef('5300699 31', BUG3_KTYPE);
  await stepD_searchByRef('04L109119A', BUG3_KTYPE);
  await stepD_searchByRef('04L198119D', BUG3_KTYPE);
  await stepD_searchByRef('K015678XS', BUG3_KTYPE);

  // Step C — tester les nodes distribution/pompe
  for (const n of distribNodes3.slice(0, 6)) {
    await stepC_testNodeId(BUG3_KTYPE, n.assemblyGroupNodeId, 'V', n.assemblyGroupName);
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // БАГ 4 — Kit courroie distribution (Golf VII, kType=59067)
  // ══════════════════════════════════════════════════════════════════════════════
  console.log('\n\n════════════════════════════════════════════════════════');
  console.log('БАГ 4 — Kit courroie distribution — kType=59067 (Golf VII)');
  console.log('════════════════════════════════════════════════════════');

  const BUG4_KTYPE = 59067;

  // Step A — поточний override [100411]
  await stepA_testFiged(BUG4_KTYPE, [100411], 'V', 'courroie-de-distribution');

  // Step B — дерево для Golf VII
  const tree4 = await stepB_getTree(BUG4_KTYPE, 'V');

  const distribNodes4 = findNodeIds(tree4, ['courroie', 'distribution', 'pompe', 'kit', 'chaine']);
  console.log('\n[STEP B] Вузли для "courroie/distribution/pompe/kit/chaine":');
  for (const n of distribNodes4) console.log(`  nodeId=${n.assemblyGroupNodeId}  "${n.assemblyGroupName}"  count=${n.count}`);

  console.log('\n[STEP B] ПОВНИЙ список facets (топ 40):');
  const sorted4 = [...tree4].sort((a, b) => b.count - a.count).slice(0, 40);
  for (const n of sorted4) console.log(`  nodeId=${n.assemblyGroupNodeId}  "${n.assemblyGroupName}"  count=${n.count}`);

  // Step D
  await stepD_searchByRef('04L198119D', BUG4_KTYPE);
  await stepD_searchByRef('04L109119A', BUG4_KTYPE);

  // Step C — tester les nodes distribution/pompe
  for (const n of distribNodes4.slice(0, 6)) {
    await stepC_testNodeId(BUG4_KTYPE, n.assemblyGroupNodeId, 'V', n.assemblyGroupName);
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // Vérification de régression — catégories à fort stock
  // ══════════════════════════════════════════════════════════════════════════════
  console.log('\n\n════════════════════════════════════════════════════════');
  console.log('RÉGRESSION — Catégories à fort stock (kType=32870, V=119579)');
  console.log('════════════════════════════════════════════════════════');

  const REG_KTYPE = 119579; // Sprinter 219 CDI — kType auditeur de référence
  await stepA_testFiged(REG_KTYPE, [100260], 'P', 'filtres-air → DOIT être > 0');
  await stepA_testFiged(REG_KTYPE, [100030], 'P', 'plaquettes-de-frein → DOIT être > 0');
  await stepA_testFiged(REG_KTYPE, [100578, 100579], 'P', 'roulement-de-roue → DOIT être > 0');

  console.log('\n\n════════════════════════════════════════════════════════');
  console.log('ДІАГНОСТИКА ЗАВЕРШЕНА');
  console.log('════════════════════════════════════════════════════════');
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
