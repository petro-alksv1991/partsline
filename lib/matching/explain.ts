/**
 * SPRINT PARITY — classification de PREUVE partagée (source UNIQUE, acceptance #4).
 * Consommée par l'endpoint `GET /api/admin/matching/explain` ET le script `scripts/audit/v4_parity_audit.ts`
 * → aucune dérive entre les deux.
 *
 * READ-ONLY : aucune écriture d'override / d'état de matching.
 * VERDICT = chemin prod (identité pair-based ∩ set lié P∪M, comme classifyStockV4 flag OFF). La PROVENANCE
 * (own vs jumeau, canal P vs M) ne fait que DÉCORER ce verdict — elle ne le change jamais.
 *
 * proofClass (priorité, mutuellement exclusifs) :
 *   OWN_LINK      — un legacyId PROPRE du SKU est lié sur le canal P (parité stricte avec le catalogue TecDoc).
 *   PROXY_M_ONLY  — un legacyId propre est lié UNIQUEMENT via le canal moteur M (aucun lien propre P) [S5].
 *   PROXY_JUMEAU  — visible SEULEMENT via un legacyId analogue (jumeau cross-réf), aucun lien propre [S1].
 *   TOLERANT_REF  — visible via le canal own_ref_tolerant (ref propre du SKU, marque absente de TecDoc).
 *   BRIDGE_SHAFER — visible via le pont Shafer (v3_fallback, reason LINKED_BRIDGE).
 *   V3_FALLBACK   — visible via le chemin V3 (SKU mécanique sans identité pair-based).
 *   NONE          — non matché (visible seulement si forcé par l'allowlist → bloc override le montre).
 */
import { fetchLinkedLegacyIdsByChannel, getEngineIds } from './engine';
import { allV4Candidates } from './v4';
import type { V4Path } from './v4';

export type ProofClass = 'OWN_LINK' | 'PROXY_JUMEAU' | 'PROXY_M_ONLY' | 'BRIDGE_SHAFER' | 'TOLERANT_REF' | 'V3_FALLBACK' | 'NONE';
export type ProofVerdict = 'compatible' | 'incompatible' | 'not_evaluated';
export type OverrideStatus = 'incompatible' | 'compatible' | null;
export type ProofChannel = 'v4_pair' | 'own_ref_tolerant' | 'v3_fallback' | 'shafer_bridge' | 'chemical_excluded';

export interface MatchedLegacy { legacyId: number; via: 'own' | 'jumeau' | 'tolerant'; linkageChannel: 'P' | 'M' }

export interface ProofInput {
  path: V4Path;
  own: number[]; primary: number[]; tolerant: number[];    // identité pair-based (vide pour v3/chimie)
  linkedP: Set<number>; linkedM: Set<number>;              // sets liés par canal (couvrent les candidats du produit)
  v3?: { compatible: boolean; reason: string | null };     // résultat decideBinary (chemin v3_fallback)
  overrideStatus: OverrideStatus;
}

export interface Proof {
  channel: ProofChannel;
  proofClass: ProofClass;
  verdict: ProofVerdict;
  matchedLegacyIds: MatchedLegacy[];
  /** false pour BRIDGE_SHAFER / TOLERANT_REF / chimie → EXCLUS du dénominateur "comparable au catalogue" (LOCK 2). */
  comparable: boolean;
  /** Le SKU a-t-il une identité PROPRE en TecDoc (skusOwn) ? Décompose PROXY_JUMEAU en deux cas très différents :
   *  - true  + PROXY_JUMEAU = own EXISTE mais N'EST PAS lié (jumeau seul) → VRAI suspect S1 / candidat FP.
   *  - false + PROXY_JUMEAU = aucune identité propre (Shafer/aftermarket absent de TecDoc) → ne PEUT être que proxy
   *    (gap de couverture structurel, pas un nouveau FP). Distinction critique pour le risque FN en mode strict. */
  ownIdentityPresent: boolean;
  finalVisible: boolean;
  finalReason: string;
}

// Classes hors catalogue TecDoc (Shafer absent, tolerant = SKU sans marque TecDoc, chimie = pas de fitment).
const NON_COMPARABLE = new Set<ProofChannel>(['shafer_bridge', 'own_ref_tolerant', 'chemical_excluded']);

function humanReason(cls: ProofClass, finalVisible: boolean, ov: OverrideStatus, matched: MatchedLegacy[]): string {
  const first = matched[0];
  const chan = first ? (first.linkageChannel === 'P' ? 'canal véhicule P' : 'canal moteur M') : '';
  if (ov === 'incompatible') return 'Caché : denylist (override incompatible) — verrou prioritaire sur toute preuve.';
  const forced = ov === 'compatible' ? ' [forcé visible via allowlist]' : '';
  switch (cls) {
    case 'OWN_LINK':     return `Visible : article PROPRE lié (legacyId ${first?.legacyId} sur ${chan}) — parité catalogue.${forced}`;
    case 'PROXY_M_ONLY': return `Visible : article propre lié UNIQUEMENT via moteur (legacyId ${first?.legacyId}, M) — aucun lien P direct [S5].${forced}`;
    case 'PROXY_JUMEAU': return `Visible SEULEMENT via jumeau cross-réf (legacyId ${first?.legacyId} sur ${chan}) ; article propre NON lié — le catalogue montrerait le jumeau, pas ce SKU [S1].${forced}`;
    case 'TOLERANT_REF': return `Visible : canal own_ref_tolerant (ref propre, marque absente de TecDoc) — non comparable au catalogue.${forced}`;
    case 'BRIDGE_SHAFER':return `Visible : pont Shafer (équivalent lié) — non comparable (Shafer absent de TecDoc).${forced}`;
    case 'V3_FALLBACK':  return `Visible : chemin V3 (SKU sans identité pair-based).${forced}`;
    case 'NONE':         return !finalVisible ? `Non matché — caché.` : (ov === 'compatible' ? `Non matché mais visible via override allowlist.` : `Non matché — visible (catégorie universelle / non évaluée).`);
  }
}

/**
 * Classifie la preuve d'un produit. Pure (aucun I/O). Le VERDICT v4_pair recalculé ici
 * (matchedLegacyIds.length>0) == la décision de classifyStockV4 flag OFF (own∪jumeau = primary, + tolerant).
 */
export function classifyProof(inp: ProofInput): Proof {
  const ov = inp.overrideStatus;

  // ── Chimie / consommable : hors fitment TecDoc, non évalué, universel ──
  if (inp.path === 'excluded_chemistry') {
    const finalVisible = ov !== 'incompatible';
    return { channel: 'chemical_excluded', proofClass: 'NONE', verdict: 'not_evaluated', matchedLegacyIds: [], comparable: false, ownIdentityPresent: false, finalVisible, finalReason: humanReason('NONE', finalVisible, ov, []) };
  }

  // ── v3_fallback : SKU mécanique sans identité pair-based → verdict = decideBinary (reason porte le canal) ──
  if (inp.path === 'v3_fallback') {
    const compatible = inp.v3?.compatible ?? false;
    const bridge = inp.v3?.reason === 'LINKED_BRIDGE';
    const proofClass: ProofClass = bridge ? 'BRIDGE_SHAFER' : compatible ? 'V3_FALLBACK' : 'NONE';
    const channel: ProofChannel = bridge ? 'shafer_bridge' : 'v3_fallback';
    const finalVisible = ov !== 'incompatible' && (compatible || ov === 'compatible');
    return { channel, proofClass, verdict: compatible ? 'compatible' : 'incompatible', matchedLegacyIds: [], comparable: !NON_COMPARABLE.has(channel), ownIdentityPresent: false, finalVisible, finalReason: humanReason(proofClass, finalVisible, ov, []) };
  }

  // ── v4_pair : provenance own / jumeau / tolerant × canal P / M ──
  const ownSet = new Set(inp.own);
  const jumeau = inp.primary.filter(id => !ownSet.has(id));
  const pick = (ids: number[], via: MatchedLegacy['via']): MatchedLegacy[] => {
    const out: MatchedLegacy[] = [];
    for (const id of ids) {
      if (inp.linkedP.has(id)) out.push({ legacyId: id, via, linkageChannel: 'P' });
      else if (inp.linkedM.has(id)) out.push({ legacyId: id, via, linkageChannel: 'M' });
    }
    return out;
  };
  const ownMatched = pick(inp.own, 'own');
  const jumMatched = pick(jumeau, 'jumeau');
  const tolMatched = pick(inp.tolerant, 'tolerant');
  const ownHasP = ownMatched.some(m => m.linkageChannel === 'P');
  const ownMonly = !ownHasP && ownMatched.length > 0;
  const matchedLegacyIds = [...ownMatched, ...jumMatched, ...tolMatched];
  // Parité prod (flag OFF) : compatible = (primary ∪ tolerant) ∩ linked. own∪jumeau = primary.
  const compatible = matchedLegacyIds.length > 0;

  let proofClass: ProofClass; let channel: ProofChannel;
  if (ownHasP) { proofClass = 'OWN_LINK'; channel = 'v4_pair'; }
  else if (ownMonly) { proofClass = 'PROXY_M_ONLY'; channel = 'v4_pair'; }
  else if (jumMatched.length) { proofClass = 'PROXY_JUMEAU'; channel = 'v4_pair'; }
  else if (tolMatched.length) { proofClass = 'TOLERANT_REF'; channel = 'own_ref_tolerant'; }
  else { proofClass = 'NONE'; channel = 'v4_pair'; }

  const finalVisible = ov !== 'incompatible' && (compatible || ov === 'compatible');
  return { channel, proofClass, verdict: compatible ? 'compatible' : 'incompatible', matchedLegacyIds, comparable: !NON_COMPARABLE.has(channel), ownIdentityPresent: inp.own.length > 0, finalVisible, finalReason: humanReason(proofClass, finalVisible, ov, matchedLegacyIds) };
}

// ── Cache channel-split par kType (build sur l'univers COMPLET de l'index, comme le cache prod v4.ts) ──
// Diagnostic uniquement (audit 99×49) : construit une fois {P,M} par kType, réutilisé sur les 49 catégories.
// L'endpoint (véhicule unique) peut au contraire fetch juste les candidats des produits expliqués (plus rapide).
interface ChEntry { P: Set<number>; M: Set<number> }
const memCh = new Map<number, ChEntry>();
const CAND_CHUNK = 1000, BUILD_POOL = 8;

export async function getLinkedByChannelForKType(kType: number, engineIds?: number[]): Promise<ChEntry> {
  const hit = memCh.get(kType);
  if (hit) return hit;
  const eids = engineIds ?? await getEngineIds(kType);
  const all = allV4Candidates();
  const chunks: number[][] = [];
  for (let i = 0; i < all.length; i += CAND_CHUNK) chunks.push(all.slice(i, i + CAND_CHUNK));
  const P = new Set<number>(); const M = new Set<number>();
  for (let i = 0; i < chunks.length; i += BUILD_POOL) {
    const res = await Promise.all(chunks.slice(i, i + BUILD_POOL).map(c =>
      fetchLinkedLegacyIdsByChannel(kType, c, { engineIds: eids }).catch(() => ({ P: new Set<number>(), M: new Set<number>() }))));
    for (const r of res) { for (const id of r.P) P.add(id); for (const id of r.M) M.add(id); }
  }
  const entry: ChEntry = { P, M };
  memCh.set(kType, entry);
  return entry;
}

export function clearExplainCache(): void { memCh.clear(); }

/**
 * Cœur set-math PARTAGÉ « PROXY_JUMEAU pur » : le SKU est montré UNIQUEMENT via un jumeau cross-réf
 * (aucun legacyId propre lié, aucun tolerant lié). Prend un prédicat `isLinked` → réutilisable avec le set
 * fusionné (classifyStockV4 : `id => linked.has(id)`) OU le split P/M (diagnostic). PAS de duplication de la
 * logique own/jumeau (sprint final levers, Workstream A). Le gate strict-scoped masque ces SKU SI own présent.
 */
export function isProxyJumeauOnly(own: number[], primary: number[], tolerant: number[], isLinked: (id: number) => boolean): boolean {
  if (own.some(isLinked)) return false;        // own lié → OWN_LINK/PROXY_M_ONLY, jamais un proxy-jumeau pur
  if (tolerant.some(isLinked)) return false;   // tolerant lié → TOLERANT_REF (conservé)
  return primary.some(isLinked);               // reste : lié via jumeau seul (own exclu ci-dessus)
}
