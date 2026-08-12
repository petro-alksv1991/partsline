// Спільні хелпери зіставлення «фраза ↔ категорія». Використовуються:
//   - resolveNodeIds у app/api/category/products/route.ts (slug → TecDoc nodeId, matching véhicule)
//   - семантичний пошук категорій у /search (keyword → categoryId)
// Винесено сюди, щоб НЕ дублювати логіку між цими двома місцями.

import logger from './logger';
import { getAssemblyGroupFacets, inferLinkageTargetType, type LinkageTargetType } from './tecdoc';
import { getTecdocVersion } from './matching/tecdoc-version';

// ── «Універсальні» категорії-консумативи (поза OEM-фільтром route.ts) ──────────
// Універсальні товари не прив'язані до конкретного авто → у навігації по авто їх НЕ
// фільтрують за kType (інакше зникають, бо не мають OEM-збігу). Базові 3 + 4 додані 2026-06-30
// (audit-catalogue-final.md, AXE 2/4).
//
// ПІДТВЕРДЖЕНО TecDoc LIVE (assemblyGroupFacetOptions assemblyGroupType:'PBOMAU',
// includeCompleteTree:true) — ці типи пієс є групами type='U' (Universalartikel) у дереві TecDoc:
//   lubrifiants-moteurs → 702389 «Additif à l'huile moteur», 701957/704893 «Lubrifiants / graisses»,
//                         701954 «Huiles/Liquide de frein/Lubrifiant/Dissolvant rouille»
//   nettoyant-frein     → 704497 «Nettoyant(s) pour frein», 704499 «Nettoyant à froid»
//   adblue              → 705961 «Injection d'urée», 705962 «Filtre d'urée» (AdBlue = розчин сечовини)
//   nettoyant-plastique → 700031 «Colle plastique», 704488/704494 «Nettoyant caoutchouc», 706294 «Nettoyant de surface»
// Жоден SKU цих категорій не резолвиться в TecDoc (searchType=0=0 або колізія, прив'язана до авто)
// → доказ універсальності на рівні ТИПУ пієси через дерево, згідно з рішенням аудиту.
// DÉPLACÉ (2026-08-02) → lib/matching/universal.ts, SOURCE UNIQUE. Cette liste vivait ici en parallèle
// d'une liste d'ids dans /api/search/results et des `chemicalCats` de l'index V4 : trois définitions
// concurrentes de « universel », d'où des verdicts divergents entre la page plaque et la page catégorie.
// Ré-export conservé pour les consommateurs existants ; ne PAS redéfinir de liste ici.
export { UNIVERSAL_SLUGS as UNIVERSAL_CATEGORIES } from './matching/universal';

// Нормалізує рядок у масив слів для нечіткого порівняння:
// знімає акценти, lowercase, залишає слова > 1 символу, обрізає "s" (французькі множини).
export function normalizeWords(str: string): string[] {
  return str
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1)
    .map(w => w.replace(/s$/, ''));
}

// Частка спільних слів (0–1). Якщо ≥ 0.6 — вважаємо збігом.
export function wordMatchScore(a: string[], b: string[]): number {
  const setB = new Set(b);
  const matched = a.filter(w => setB.has(w)).length;
  return matched / Math.max(a.length, b.length, 1);
}

// Стоп-слова французької мови — ігноруються при нечіткому порівнянні назв категорій
export const FR_STOPWORDS = new Set(['de','du','la','le','les','des','d','l','en','et','un','une','au','aux','par','sur','avec','pour','dans','a']);

// Чи ділять назва продукту та genericArticleDescription(и) джерела слово ТИПУ пієси (≥4 літери)?
// Використовується універсальним гейтом linkage (route.ts) як ЗАПОБІЖНИК хибного негативу: якщо тип
// збігається (напр. продукт «Jeu de plaquettes» vs джерело «Kit de plaquettes de frein») — НЕ
// ховаємо (легітимний продукт правильного типу, просто не прив'язаний до ЦЬОГО авто → обачність).
// Ховаємо ЛИШЕ якщо тип ВІДРІЗНЯЄТЬСЯ (напр. STELLOX «steering rack boot» vs node direction).
// Ідентична логіці підтвердження FP у scripts/full-qa-validation.ts. NB: сигнал genericArticleId
// ВІДХИЛЕНО даними (типовий навіть для справжніх FP) — див. docs/gate-universel-durabilite.md.
export function sharePartType(productTitle: string, descs: string[]): boolean {
  if (descs.length === 0) return false;
  const tw = new Set(normalizeWords(productTitle).filter(w => w.length >= 4));
  return descs.some(d => normalizeWords(d).some(w => w.length >= 4 && tw.has(w)));
}

// Префікси груп TecDoc, що містять ключове слово як підрядок, але механічно не пов'язані
// з категоріями кліматизації/компресора (напр. "Turbocompresseur" ⊃ "compresseur")
export const FALSE_POSITIVE_PREFIXES = ['turbo', 'joint'];

// ── Пряме відображення slug → nodeIds для категорій із нечітким скорингом < 0.6
// навіть із синонімом. Перевірено на 449 фасетах kType=119579 (Sprinter 214 CDI) — 2026-06-20.
export const SLUG_NODEID_OVERRIDE: Record<string, number[]> = {
  // "électriques" усічено → "lectriques" ≠ "electriques"; фасета TecDoc відсутня
  'composants-lectriques-de-la-climatisation':                                    [100243],
  // "réservoir" усічено → "rservoir"; TecDoc не має фасети "réservoir direction".
  // 100199=Crémaillère/pompe (11 арт.) + 100012=Direction (30 арт.)
  'rservoir-de-liquide-de-direction-assiste':                                     [100199, 100012],
  // "température" усічено → "temprature"; 100874 (Module refroidissement) — помилковий →
  // замінено на 100553 (Capteurs/Contact, 14 арт., "Sonde, température du liquide…" ×3)
  'capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement': [100553],
  // VW: 101760 "Réservoir de carburant/pièces détachées"
  // Mercedes: 103089 "Unité réservoir"
  // Aucun synonyme unique couvre les deux familles → override explicite.
  'rservoirs-de-carburant-et-composants-associs':                                 [101760, 103089],
  // Slug couvre deux concepts TecDoc distincts : 100578 "Moyeu de roue" (score direct 0.714)
  // + 100579 "Roulement de roue" — absent du résultat direct faute de mot "roulement" dans le nodeId.
  'roulement-de-roue-et-moyeu-de-roue':                                           [100578, 100579],
  // Produits = capteurs/témoins d'usure seuls (pas des plaquettes). Score direct → 100030
  // "Plaquette de frein" (0.600) — insuffisant car les titres contiennent "plaquette" (ambiguïté).
  // Garde les deux nodeIds : 100631 "Témoin d'usure" (précis) + 100030 (filet de sécurité OEM).
  'tmoin-d-usure-plaquette-de-frein':                                             [100030, 100631],
  // ── Groupe C — corrections 2026-06-26 ────────────────────────────────────────
  // 100601/100603 = "Barre de connexion" (biellette de direction) → FAUX pour barre stab.
  // Correct : 100573 "Stabilisateur" + 100210 "Pièce de stabilisateur/pièces de fixation".
  'barre-stabilisatrice-et-composants-associs':                                   [100573, 100210],
  // 100243 "Climatisation" trop large (tout le système AC).
  // 100354 "Compresseur/composants" + 100391 "Compresseur/composants" sont les nodeIds précis.
  'compresseur-de-climatisation':                                                  [100354, 100391],
  // 100121 "Amortisseurs" + 100381 "Jambe de suspension" trop larges.
  // 100371 "Coupelle de suspension/d'amortisseur" est exact.
  'coupelle-d-amortisseur':                                                        [100371],
  // 100243 trop large → 100355 "Condenseur" seul.
  'condenseur-de-climatisation':                                                   [100355],
  // keyword fallback renvoyait 14 nodeIds génériques "pompe".
  // 100091 "Pompe à eau" + 100088 "Pompe à eau/joint" sont les nodeIds précis.
  'pompe-eau-et-composants':                                                       [100091, 100088],
  // 100379 "Couvercle de remplissage d'huile/joint" incorrect pour joint spi.
  // 100580 "Bague d'étanchéité d'arbre radial" = joint spi exact.
  'joint-spi-diffrentiel':                                                         [100580],
  // keyword "courroie" + "composants" → nodeIds génériques accessoires.
  // 100431 "Courroie trapézoïdale à nervures" + 100432 "Jeu de courroie" sont les nodeIds courroie.
  // 100630 "Accessoires" conservé pour les composants associés.
  'composants-et-courroie-accessoire':                                             [100431, 100432, 100630],
  // 100393 "Refroidisseur d'air de suralimentation" (intercooler AIR) → complètement faux.
  // Aucun nodeId "Refroidisseur d'huile" dans TecDoc pour ces véhicules → TRONCATURE forcée.
  'refroidisseur-d-huile':                                                         [],
  // Bug 2 (kType 32870, Sprinter) — câble de frein à main.
  // Preuve step 0 : node 100034 "Freins de stationnement" (62 art.) NE contient PAS
  // le câble ; BOSCH 1 987 482 032 / A.B.S. K13406 / ATE / FEBI / HELLA sont sous
  // 100635 "Levier/câble/tirette" (75 art.). 100034 était donc le mauvais node.
  // 100635 = "Tirette à câble, frein de stationnement" visé par Andrij.
  'cble-de-frein-main':                                                            [100635],
  // keyword fallback → 5 nodeIds essuie-glaces. 100135 "Pompe-à-eau/essuie-glaces" précis.
  'pompe-de-lave-glace':                                                           [100135],
  // keyword fallback → 6 nodeIds essieu génériques. 706086 "Support/coussinet/palier" précis.
  'silent-bloc-d-essieu':                                                          [706086],
  // 12 nodeIds actuels = sonde lambda, carburant, pression huile... tous faux.
  // Aucun nodeId "Capteur ABS/vitesse de roue" dans TecDoc pour ces véhicules → TRONCATURE forcée.
  'capteur-abs':                                                                   [],
  // ── Gel complet — audit 2026-06-26 — resolveNodeIds() heuristique désactivé ──
  // Toutes les catégories ci-dessous ont été vérifiées (Groupes A/B/C) et
  // figées ici. resolveNodeIds() ne calcule plus jamais rien à la volée.
  // Catégories parent (sans sub) : nodeIds couvrent toutes les sous-catégories TecDoc.
  // Catégories leaf : nodeId(s) précis validé(s) lors de l'audit.
  // Gaps TecDoc réels (aucune facette) : [] → TRONCATURE OEM-match global.
  'filtres-air':                                                                   [100260],
  'filtres-carburant':                                                             [100261],
  'filtres-huiles':                                                                [100259],
  'filtration':                                                                    [],
  'essieu-diffrentiel-transmission':                                               [],
  // Bugs 3/4 (kType 106635 Passat B8 / 59067 Golf VII) — kit courroie de distribution.
  // Preuve step 0 : 100411 ABSENT de l'arbre VW → figé [100411] renvoie 0 article
  // (linkageTargetType 'P' comme la route). Vrais nodes VW : 100085 "Courroie crantée/
  // kit de courroie crantée" + 100453 "Kit de courroie crantée" → 299 (Passat) / 230 (Golf).
  // FIX-0 (2026-07-04) : couverture CHAÎNE. Le site catégorie 57 « courroie-de-distribution » couvre
  // AUSSI la distribution par chaîne (OM651 Sprinter, TSI, PureTech…). Les nœuds belt seuls renvoyaient
  // ~0 art. pour ces moteurs → 0 résultat. On ajoute les nœuds chaîne : 100403 "Chaîne distribution/
  // tension/guidage", 103278 "Kit de distribution par chaîne", 100411 "Chaîne de distribution",
  // 100414 "Tendeur de chaînes". Inoffensif sur moteur belt (nœuds chaîne ~0 art.). Le filtre
  // GENERIC_IDS (belt ∪ chaîne) écarte les sous-composants (carter, poulie roue libre alternateur…).
  'courroie-de-distribution':                                                      [100085, 100453, 100403, 103278, 100411, 100414],
  'embrayage-bote-de-vitesse':                                                     [100240, 100238, 100239, 706584, 100054, 100079, 101808, 100050, 100060, 100615, 100051, 104163, 706909],
  'plaquettes-de-frein':                                                           [100030],
  'joints-rotule-et-composants-associs':                                           [100581],
  'filtre-de-transmission-automatique':                                            [100240],
  'bras-de-suspension-et-composants-associs':                                      [100208],
  'joints-homocintiques-et-composants-associs':                                    [],
  'climatisation':                                                                 [100243],
  'commande-ventilateur-lectrique-refroidissement-du-moteur':                      [],
  'dmarreur':                                                                      [100359, 100353],
  'composants-de-direction':                                                       [100199, 100012, 100594, 100591],
  'capteurs-relais-units-de-commande':                                             [100307],
  'joint':                                                                         [100321],
  'arbres-de-transmission-et-diffrentiels':                                        [100062],
  'injecteur':                                                                     [102800, 102799],
  'freinage':                                                                      [100006],
  'suspension':                                                                    [100113, 100577, 100208, 100371, 100735, 100381, 706380, 100839, 100581, 100011, 103215, 100013, 101884, 100810, 100370],
  'disques-de-frein':                                                              [100032],
  // Нова категорія 2026-06-30 (tambour-de-frein). TecDoc node 100033 «Tambour de frein»
  // (≠ 100032 «Disque de frein»). Підтверджено на kType Doblo 119852: node 100033 = 56
  // артикулів, 9/9 OE-réfs FIAT для FEBI 183929 (60810025, 7569600, 7769850, 60814839,
  // 51903659, 7763353, 51816526, 52015297, 51860868) прив'язані до Doblo під групою
  // «Tambour de frein». Продукт 183929 перекатегоризовано disques-de-frein → tambour-de-frein
  // (був хибним диском).
  'tambour-de-frein':                                                              [100033],
  'kit-de-rparation-trier-de-frein':                                               [102244],
  'etrier-de-frein':                                                               [100027],
  'kit-d-embrayage-et-volant-moteur':                                              [100051],
  'filtre-d-habitacle':                                                            [100346],
  'thermostat-d-eau-et-botier-du-thermostat':                                      [100095],
  'metteur-d-embrayage':                                                           [100054, 100079, 100061, 100050, 100060, 100812, 100543, 100051, 100077, 103456, 706835],
  'rcepteur-d-embrayage':                                                          [100079],
  'composants-d-embrayage':                                                        [100050],
  'kit-de-vidange-d-huile-pour-transmission-automatique':                          [103475, 706914],
  'vase-d-expansion-liquide-de-refroidissement':                                   [100112],
  'pulseur-d-air':                                                                 [100349],
  'electricit':                                                                    [100708],
  'direction':                                                                     [100012],
  'courroie-refroidissement':                                                      [100100, 706210, 100007, 100338],
  'botier-de-filtre-huile':                                                        [100472],
  'carrosserie':                                                                   [100001],
  'soufflet-de-cardan':                                                            [100074],
  'amortissement':                                                                 [100011, 103215],
  'alternateur':                                                                   [100350],
  'poulie-damper-vilebrequin':                                                     [100759],
  'compresseur-de-suspension-pneumatique':                                         [101884, 100340],
  'crmaillre-de-direction':                                                        [100199, 100012, 100594, 100591],
  'plaquettes-de-frein-de-stationnement':                                          [100034, 102964],
  'dtendeur-de-climatisation':                                                     [100243],
  'moteur':                                                                        [100002],
  // Synonym "nettoyage phare" → 100342 "Nettoyage des phares" (union brute = 11 nodeIds dont
  // steering/water pump → ignorés, seul 100342 est correct pour le lave-phare).
  'pompe-lave-phare':                                                              [100342],
  'composants-de-l-admission':                                                     [100386, 100494],
  'joint-d-tanchit-vilebrequin':                                                   [100521, 100580],
  'composants-de-recirculation-des-gaz-d-chappement':                              [100791, 100542],
  // Audit multi-segment 2026-06-29 — post-freeze sans override → figé sur 100231
  // "Joint de collecteur d'échappement" (match exact). Présent LCV+VL : 32870=11,
  // 7069=12, 59067=10, 119579=10 articles ; stock prod=2.
  'joints-de-collecteur-d-echappement':                                            [100231],
  'joint-d-tanchit-arbre-cames':                                                   [100397],
  'poulie-d-alternateur-et-de-compresseur-de-climatisation':                       [102239, 104330],
  'systme-d-essuie-glaces':                                                        [100134, 100133, 100136, 100135, 100137],
  'cardan':                                                                        [100062, 100805, 100703],
  'batterie':                                                                      [100042],
  'rservoir-lave-glace':                                                           [100133, 100136, 100134, 100135, 100137],
  'support-moteur':                                                                [100538],
  'vrin-de-coffre':                                                                [100862, 102697, 100507],
  'vrin-de-capot':                                                                 [101783, 100184, 101654, 100746, 105584],
  'joint-de-queue-de-soupape':                                                     [100377],
  'joint-de-cache-culbuteurs':                                                     [100227],
  'durite-de-turbo':                                                               [100100],
  'amortisseur':                                                                   [100121],
  'carter-de-distribution':                                                        [100401],
  'culbuteur':                                                                     [100424],
  'botier-papillon':                                                               [102339, 100704, 102796],
  'intercooler':                                                                   [100393],
  'durite-de-refroidissement':                                                     [100100, 706210, 100007, 100338],
  'ressort-d-amortisseur':                                                         [100121, 100371, 100381, 101777, 101752, 101703, 100826, 100810, 100325, 100539, 102693],
  'kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension':                [100371],
  'collecteur-d-admission':                                                        [100386, 100494],
  'bouchons-de-vidange':                                                           [100491],
  'pompe-huile-et-ses-composants':                                                 [100492, 105494, 100476],
  'balai-d-essuie-glace':                                                          [100133],
  'rsistance-pulseur-d-air-habitacle':                                             [100349],
  'dtendeur-systme-rampe-commune':                                                 [],
  // ── Finalisation 8 catégories post-freeze (2026-06-30, re-vérif live) ────────
  // ATTENTION : les nodeId suggérés par l'audit heuristique étaient FAUX pour ces 2 —
  // re-vérification via le genericArticle réel du produit en stock a donné le bon nœud.
  // embrayage-magntique : NRF 380154 = "Embrayage magnétique, compresseur clim" (generic 1236)
  //   → 100354 "Compresseur/composants" (PAS les nœuds embrayage-boîte 100050/100051 de l'audit).
  //   Confirmé : 101 articles sur Sprinter 32870. Stock=1.
  'embrayage-magntique':                                                           [100354],
  // joint-de-turbo : FA1 411-529 = "Joint, sortie d'huile (compresseur)" (generic 3729)
  //   → 100244+100392 "Joint de turbocompresseur" (PAS 100682 "Joint de carburant" de l'audit).
  //   Confirmé : 16 articles sur Sprinter 32870. Stock=1.
  'joint-de-turbo':                                                                [100244, 100392],
  // stock=0 en prod (2026-06-30) → PAS d'override, laissés au fallback dynamique (non un oubli) :
  //   'ressort-lames-arrire', 'lectrovanne-de-turbo', 'capteur-de-pression-de-suralimentation'.
  // 'turbo' (slug nu) : ABSENT de la DB → non-sujet (slugs réels : durite-de-turbo, joint-de-turbo,
  //   lectrovanne-de-turbo). Voir docs/audit-multisegment.md pour le statut final des 8.
};

// ── Перевизначення nodeId за СЕГМЕНТОМ (slug → kType → nodeIds) ────────────────
// Один глобальний nodeId на slug структурно крихкий: TecDoc розкладає ту саму
// логічну категорію під різні assemblyGroupNodeId залежно від сегмента/марки
// (напр. courroie-de-distribution = 100411 на одному véhicule, 100085/100453 на VW).
// Ця структура тримає виключення per-segment, виявлені динамічним fallback
// (NODEID_FALLBACK у route.ts) і додані сюди вручну з логів. Має пріоритет над
// глобальним SLUG_NODEID_OVERRIDE. Ключ сегмента — kType (найдрібніший рівень;
// узагальнюй до vehicleModelSeries при потребі). Порожньо за замовчуванням —
// глобальні overrides + fallback покривають усе, доки лог не виявить розбіжність.
export const SLUG_NODEID_OVERRIDE_BY_SEGMENT: Record<string, Record<string, number[]>> = {};

// ── Цільові синоніми: альтернативна фраза для slug із нечітким скорингом < 0.6.
// Дві причини:
//   A) Slug спотворений: акценти зникли при генерації URL (é→пусто, à→пусто)
//      → нормалізований slug не збігається з назвою TecDoc
//   B) Різна термінологія: англіцизм або термін, відмінний від словника TecDoc FR
// Гарантія незалежності: синонім перевіряється ТІЛЬКИ для цього slug
// і ТІЛЬКИ якщо оригінальний score < 0.6 (вже вирішені категорії незмінні).
export const SLUG_SYNONYMS: Record<string, string> = {
  // ── A) Contractions d' / l' dans les slugs ≠ TecDoc (clés corrigées 2026-06-25) ──
  // "démarreur" → slug "dmarreur" (é→d-); TecDoc "Démarreur" → nw="demarreur"
  'dmarreur':                                              'demarreur',
  // "étanchéité" → slug "d-tanchit" (apostrophe → "-"); TecDoc "Kit-/bague d'étanchéité d'arbre radial" (100521)
  'joint-d-tanchit-vilebrequin':                           'bague etancheite arbre radial',
  // même pour joint arbre à cames → TecDoc "Arbre à cames" (100397)
  'joint-d-tanchit-arbre-cames':                           'arbre came',
  // "échappement" → slug "d-chappement"; TecDoc "Recyclage des gaz d'échappement" (100791)
  'composants-de-recirculation-des-gaz-d-chappement':      'recyclage gaz echappement',
  // "d'expansion" → slug "d-expansion"; TecDoc "Vase d'expansion" (100112)
  'vase-d-expansion-liquide-de-refroidissement':            'vase expansion',
  // "d'embrayage" → slug "d-embrayage"; TecDoc "Kit d'embrayage" (100051)
  'kit-d-embrayage-et-volant-moteur':                      'kit embrayage volant',
  // "d'huile" → slug "d-huile"; TecDoc "Jeu de pièces pour vidange" (103475)
  'kit-de-vidange-d-huile-pour-transmission-automatique':  'jeu pieces vidange',
  // 'filtre-dhabitacle' та 'composants-dembrayage' видалені 2026-06-29 (audit multi-segment) —
  // ці slug-и не існують у БД prod (orphelins), синоніми були мертві.
  // "d'embrayage" → slug "d-embrayage"; TecDoc "Commande d'embrayage" (100079)
  'rcepteur-d-embrayage':                                  'commande embrayage',
  // "de l'admission" → slug "de-l-admission"; TecDoc "Collecteur d'admission/Tuyau" (100386)
  'composants-de-l-admission':                             'collecteur admission',
  // "d'amortisseur"+"élastique" → slug "d-amortisseur"+"lastique"; TecDoc "Coupelle de suspension/d'amortisseur" (100371)
  'kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension': 'coupelle suspension amortisseur',
  // ── B) Terminologie TecDoc FR différente ─────────────────────────────────
  // "cardan" = homokinetische Welle; TecDoc: "Arbre de transmission" (100062, 100703)
  'cardan':                                                'arbre transmission',
  // anglicisme; TecDoc FR: "Refroidisseur d'air de suralimentation" (100393)
  'intercooler':                                           'refroidisseur air suralimentation',
  // culbuteur = culot de soupape; TecDoc: "Réglage de soupape" (100424)
  'culbuteur':                                             'soupape reglage',
  // "rotule" seul score 0.2; TecDoc "Rotule de suspension" (100581)
  'joints-rotule-et-composants-associs':                   'rotule suspension',
  // "arbre de transmission" capte "filtre" mais pas "automatique"; TecDoc "Boîte de vitesse automatique" (100240)
  'filtre-de-transmission-automatique':                    'boite vitesse automatique',
  // "bras oscillant" = terme exact TecDoc (100208) vs "bras de suspension" score 0.33
  'bras-de-suspension-et-composants-associs':              'bras oscillant suspension',
  // TecDoc: "Joint de couvre-culasse" (100227), pas "cache-culbuteurs"
  'joint-de-cache-culbuteurs':                             'joint couvre culasse',
  // slug "lave-phare" ≠ TecDoc "Nettoyage des phares" (100342) → score 0.33 via keyword
  'pompe-lave-phare':                                      'nettoyage phare',
};

// ── Семантичне зіставлення keyword → categoryId (для /search) ─────────────────

export interface CategoryEntry {
  id:       number;
  slug:     string;
  name:     string;
  words:    string[];    // normalizeWords(name) без стоп-слів, унікальні
  synWords: string[];    // слова синоніма slug (окремо — щоб не розбавляти рекол назви)
  childIds: number[];    // прямі діти (для розширення parent → parent+діти)
}

// Слова з фрази: нормалізує, прибирає стоп-слова, дедуплікує.
function phraseWords(s: string): string[] {
  return [...new Set(normalizeWords(s).filter(w => !FR_STOPWORDS.has(w)))];
}

let _lexicon: CategoryEntry[] | null = null;

// Будує лексикон категорій із DB (назва + slug → нормалізовані слова) + синоніми.
// Кешується в пам'яті процесу (як loadBrandSet). Один DB-запит за весь час роботи.
export async function loadCategoryLexicon(): Promise<CategoryEntry[]> {
  if (_lexicon) return _lexicon;
  const { prisma } = await import('./prisma');
  const cats = await prisma.category.findMany({
    select: { id: true, slug: true, name: true, parentId: true },
  });
  const childrenOf = new Map<number, number[]>();
  for (const c of cats) {
    if (c.parentId != null) {
      const arr = childrenOf.get(c.parentId) ?? [];
      arr.push(c.id);
      childrenOf.set(c.parentId, arr);
    }
  }
  _lexicon = cats.map(c => {
    const syn = SLUG_SYNONYMS[c.slug];
    return {
      id: c.id, slug: c.slug, name: c.name,
      words:    phraseWords(c.name),
      synWords: syn ? phraseWords(syn) : [],
      childIds: childrenOf.get(c.id) ?? [],
    };
  });
  logger.info({ size: _lexicon.length }, 'CATEGORY_LEXICON loaded');
  return _lexicon;
}

// Результат семантичного зіставлення: id категорії + її нащадки (для фільтра).
export interface CategoryMatch {
  categoryIds: number[];   // [matched.id, ...childIds] — розширення parent → діти
  slug:        string;
  matchedWords: string[];  // слова keyword, що збіглися (для перевірки «літерал покриває?»)
  score:       number;
}

// Мінімальний рекол по словах КАТЕГОРІЇ (скільки слів назви покрито keywords).
// 0.5 + обов'язкове розпізнавальне слово (≥5 літер) — щоб "freinage" (рекол 1.0) і
// "plaquettes avant" (рекол 0.5, "plaquette" розпізнавальне) проходили, а шум — ні.
export const CATEGORY_MIN_RECALL = 0.5;
const DISTINCTIVE_MIN_LEN = 5;

// Зіставляє залишкові keywords запиту з категорією. Повертає найкращу або null.
// Score = рекол по словах назви категорії; вимагає хоча б одне розпізнавальне слово,
// щоб уникнути збігів лише на коротких/загальних токенах. Чисто: lexicon передається явно.
export function matchCategory(keywords: string[], lexicon: CategoryEntry[]): CategoryMatch | null {
  const kw = new Set(
    keywords.flatMap(k => normalizeWords(k)).filter(w => w.length > 1 && !FR_STOPWORDS.has(w)),
  );
  if (kw.size === 0) return null;

  const kwArr = [...kw];
  const hasDistinctive = kwArr.some(w => w.length >= DISTINCTIVE_MIN_LEN);

  // ── Прохід 1: загальний батьківський запит ────────────────────────────────
  // Якщо ВСІ слова запиту містяться в назві БАТЬКІВСЬКОЇ категорії (має дітей),
  // клієнт шукає всю родину ("embrayage" → всі пієси зчеплення), а не вузький
  // підтип із найвищим реколом. Повертаємо parent + усіх дітей.
  // Якщо ж запит містить слово підтипу ("émetteur embrayage"), він НЕ є підмножиною
  // назви батька → пропускаємо сюди й беремо точний підтип у проході 2.
  if (hasDistinctive) {
    let parentBest: CategoryEntry | null = null;
    for (const cat of lexicon) {
      if (cat.childIds.length === 0 || cat.words.length === 0) continue;
      const set = new Set(cat.words);
      if (!kwArr.every(w => set.has(w))) continue;
      // найширший батько (найбільше дітей) при кількох кандидатах
      if (!parentBest || cat.childIds.length > parentBest.childIds.length) parentBest = cat;
    }
    if (parentBest) {
      return {
        categoryIds:  [parentBest.id, ...parentBest.childIds],
        slug:         parentBest.slug,
        matchedWords: parentBest.words.filter(w => kw.has(w)),
        score:        1,
      };
    }
  }

  // ── Прохід 2: найкращий підтип за реколом ─────────────────────────────────
  // Рекол по набору слів (скільки слів набору покрито keywords).
  const recallOf = (words: string[]): { recall: number; hits: string[] } => {
    if (words.length === 0) return { recall: 0, hits: [] };
    const hits = words.filter(w => kw.has(w));
    return { recall: hits.length / words.length, hits };
  };

  let best: CategoryEntry | null = null;
  let bestRecall = 0;
  let bestHits: string[] = [];
  for (const cat of lexicon) {
    // Рекол назви АБО синоніма (макс) — синонім не розбавляє рекол назви.
    const byName = recallOf(cat.words);
    const bySyn  = recallOf(cat.synWords);
    const { recall, hits } = byName.recall >= bySyn.recall ? byName : bySyn;
    if (hits.length === 0) continue;
    const distinctive = hits.some(w => w.length >= DISTINCTIVE_MIN_LEN);
    if (!distinctive || recall < CATEGORY_MIN_RECALL) continue;
    if (recall > bestRecall || (recall === bestRecall && hits.length > bestHits.length)) {
      best = cat; bestRecall = recall; bestHits = hits;
    }
  }
  if (!best) return null;

  return {
    categoryIds:  [best.id, ...best.childIds],
    slug:         best.slug,
    matchedWords: bestHits,
    score:        +bestRecall.toFixed(3),
  };
}

// ── Резолюція slug → assemblyGroupNodeId[] ────────────────────────────────────
// Спільна для app/api/category/products/route.ts (matching véhicule) і
// scripts/validate-4-vehicles.ts (тест) — щоб гарантувати ОДНАКОВУ логіку (зокрема запобіжник).

export interface ResolveNodeIdsResult {
  nodeIds:   number[];
  bestMatch: string;   // назва(и) фасет TecDoc, на яких базується резолюція (для діагностики)
  bestScore: number;
  via:       string;   // 'cache' | 'override' | 'direct' | 'synonym(...)' | 'keyword' | 'FAILED'
}

// Кеш: number[] усіх релевантних nodeId для пари kType:slug.
// Ключ ВЕРСІОНОВАНИЙ `${tecdocVersion}:${ktype}:${slug}` (getVersion) → bump інвалідує.
const nodeIdCache = new Map<string, number[]>();

// Кеш сегментних nodeId, виявлених динамічним fallback (route.ts → cacheSegmentNodeIds).
// Ключ: `${tecdocVersion}:${ktype}:${slug}`. Живе на час процесу; матеріал для ручного наповнення
// SLUG_NODEID_OVERRIDE_BY_SEGMENT із логів NODEID_FALLBACK.
const segmentNodeIdCache = new Map<string, number[]>();

type Facet = { assemblyGroupNodeId: number; assemblyGroupName: string };

/**
 * Чисте ядро скорингу: arbre de facets (реальне дерево véhicule) + slug → nodeIds.
 * Без кешу й без overrides — щоб resolveNodeIds (figé) і resolveNodeIdsDynamic
 * (fallback) ділили ОДНУ логіку. Шари: нечіткий score ≥ 0.6 → SLUG_SYNONYMS ≥ 0.6
 * → keyword fallback ≥ 0.5 (із запобіжником проти загального слова).
 */
function scoreFacetsToNodeIds(facets: Facet[], sub: string, ktype: number): ResolveNodeIdsResult {
  const subWords = normalizeWords(sub.replace(/-/g, ' '));
  const keyWords = subWords.filter(w => w.length >= 5 && !FR_STOPWORDS.has(w));
  const deaccent = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  const scored = facets.map(f => {
    const gWords   = normalizeWords(f.assemblyGroupName);
    const score    = wordMatchScore(subWords, gWords);
    const gText    = deaccent(f.assemblyGroupName);
    const keyHits  = keyWords.filter(kw => gText.includes(kw)).length;
    const keyScore = keyWords.length > 0 ? keyHits / keyWords.length : 0;
    return { nodeId: f.assemblyGroupNodeId, name: f.assemblyGroupName, score: +score.toFixed(3), keyScore: +keyScore.toFixed(3) };
  });

  if (process.env.TECDOC_DIAG === '1') {
    const top10   = [...scored].sort((a, b) => b.score - a.score).filter(x => x.score > 0).slice(0, 10);
    const keyTop  = scored.filter(x => x.keyScore > 0).sort((a, b) => b.keyScore - a.keyScore).slice(0, 10);
    console.info(JSON.stringify({ msg: 'PROD_DIAG: resolveNodeId scores', ktype, sub, subWords, keyWords, top10, keyHits: keyTop }));
  }

  let bestNodeId: number | null = null, bestScore = 0, bestName = '';
  for (const s of scored) if (s.score > bestScore) { bestScore = s.score; bestNodeId = s.nodeId; bestName = s.name; }

  if (bestScore >= 0.6) {
    return { nodeIds: bestNodeId ? [bestNodeId] : [], bestMatch: bestName, bestScore, via: 'direct' };
  }

  const syn = SLUG_SYNONYMS[sub];
  if (syn) {
    const synWords = normalizeWords(syn);
    let synBest = 0;
    for (const f of facets) { const sc = wordMatchScore(synWords, normalizeWords(f.assemblyGroupName)); if (sc > synBest) synBest = sc; }
    if (synBest >= 0.6) {
      const nodeIds = facets
        .filter(f => wordMatchScore(synWords, normalizeWords(f.assemblyGroupName)) === synBest)
        .map(f => f.assemblyGroupNodeId)
        .filter((id, i, arr) => arr.indexOf(id) === i);
      const name = facets.find(f => wordMatchScore(synWords, normalizeWords(f.assemblyGroupName)) === synBest)?.assemblyGroupName ?? syn;
      return { nodeIds, bestMatch: name, bestScore: synBest, via: `synonym(${syn})` };
    }
  }

  const keyBestScore = Math.max(0, ...scored.map(s => s.keyScore));
  if (keyBestScore >= 0.5) {
    let candidates = scored
      .filter(s => s.keyScore >= 0.5)
      .filter(s => !FALSE_POSITIVE_PREFIXES.some(fp => { const n = deaccent(s.name); return n.startsWith(fp) || n.includes(` ${fp}`); }));

    // Запобіжник проти загального слова: keyword-filler (напр. "composant" → 62 фасети
    // "X/composants") роздуває резолюцію до десятків нерелевантних nodeId. Якщо >10 nodeId
    // і є ≥2 keyword'и, звужуємо до НАЙРОЗРІЗНЯЛЬНІШОГО слова (присутнє в найменшій к-ті фасет).
    if (candidates.length > 10 && keyWords.length > 1) {
      const freq = (kw: string) => scored.filter(s => deaccent(s.name).includes(kw)).length;
      const rarest = [...keyWords].sort((a, b) => freq(a) - freq(b))[0];
      const before = candidates.length;
      candidates = candidates.filter(s => deaccent(s.name).includes(rarest));
      logger.warn({ ktype, sub, before, after: candidates.length, rarest },
        'resolveNodeId: fallback keyScore trop large → resserré sur le mot-clé distinctif');
    }

    const nodeIds = candidates.map(s => s.nodeId).filter((id, i, arr) => arr.indexOf(id) === i);
    return { nodeIds, bestMatch: nodeIds.length > 0 ? candidates.map(s => s.name).join(', ') : bestName, bestScore, via: 'keyword' };
  }

  return { nodeIds: [], bestMatch: bestName, bestScore, via: 'FAILED' };
}

/**
 * Визначає TecDoc assemblyGroupNodeId[] для slug підкатегорії. Порядок шарів:
 *   1. nodeIdCache (пам'ять процесу)
 *   2. segmentNodeIdCache (динамічно виявлені сегментні nodeId)
 *   3. SLUG_NODEID_OVERRIDE_BY_SEGMENT[slug][kType] (ручні сегментні виключення)
 *   4. SLUG_NODEID_OVERRIDE[slug] (глобальний figé)
 *   5. scoreFacetsToNodeIds на реальному дереві véhicule (евристика)
 * getAssemblyGroupFacets має власний кеш (assemblyGroupCache у lib/tecdoc) → фасети не перезавантажуються.
 */
export async function resolveNodeIds(ktype: number, sub: string): Promise<ResolveNodeIdsResult> {
  // ключ префіксований версією даних TecDoc → bump getVersion інвалідує (дерево авто могло змінитись)
  const key = `${await getTecdocVersion()}:${ktype}:${sub}`;
  if (nodeIdCache.has(key)) return { nodeIds: nodeIdCache.get(key)!, bestMatch: '(cached)', bestScore: 0, via: 'cache' };

  const segCached = segmentNodeIdCache.get(key);
  if (segCached) {
    nodeIdCache.set(key, segCached);
    return { nodeIds: segCached, bestMatch: '(SEGMENT-CACHE)', bestScore: 1.0, via: 'segment-cache' };
  }

  const segStatic = SLUG_NODEID_OVERRIDE_BY_SEGMENT[sub]?.[String(ktype)];
  if (segStatic) {
    nodeIdCache.set(key, segStatic);
    return { nodeIds: segStatic, bestMatch: '(SEGMENT-OVERRIDE)', bestScore: 1.0, via: 'segment-override' };
  }

  const override = SLUG_NODEID_OVERRIDE[sub];
  if (override) {
    nodeIdCache.set(key, override);
    return { nodeIds: override, bestMatch: '(OVERRIDE)', bestScore: 1.0, via: 'override' };
  }

  // Тип véhicule réel (inféré, caché) au lieu de 'P' hardcodé. NB: pour un id fixé,
  // l'arbre est identique en P/L/V (prouvé) ; on infère pour conformité + cas limites.
  const linkage = await inferLinkageTargetType(ktype).catch(() => 'P' as LinkageTargetType);
  const facets = await getAssemblyGroupFacets(ktype, linkage, 'FR', 'fr').catch(() => []);
  const result = scoreFacetsToNodeIds(facets, sub, ktype);
  nodeIdCache.set(key, result.nodeIds);
  return result;
}

/**
 * Резолюція nodeId на РЕАЛЬНОМУ дереві assemblyGroup цього véhicule, ІГНОРУЮЧИ
 * figé overrides. Викликається з route.ts як fallback, коли figé nodeId не повертає
 * жодного артикула, хоча сток DB вказує на наявність товарів → figé не маршрутизує
 * для цього сегмента. linkageTargetType за замовч. 'P' (як у getArticlesByVehicle).
 */
export async function resolveNodeIdsDynamic(
  ktype: number,
  sub: string,
  linkageTargetType: LinkageTargetType = 'P',
): Promise<ResolveNodeIdsResult> {
  const facets = await getAssemblyGroupFacets(ktype, linkageTargetType, 'FR', 'fr').catch(() => []);
  return scoreFacetsToNodeIds(facets, sub, ktype);
}

/**
 * Фіксує nodeId, виявлені динамічним fallback, у кешах процесу: наступний запит на
 * ту саму пару (kType+slug) одразу бере правильний node, минаючи fallback. Перезаписує
 * nodeIdCache (де міг лежати figé override, що дав 0 артикулів).
 */
export async function cacheSegmentNodeIds(ktype: number, sub: string, nodeIds: number[]): Promise<void> {
  // même format de clé que resolveNodeIds (version:kType:sub) → cohérence lecture/écriture
  const key = `${await getTecdocVersion()}:${ktype}:${sub}`;
  segmentNodeIdCache.set(key, nodeIds);
  nodeIdCache.set(key, nodeIds);
}
