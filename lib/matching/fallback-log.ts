/**
 * SENSIBLE_V2 (P2) — enregistrement des fallback du filtre GENERIC_IDS.
 * Quand `buildGenericFilter` n'est pas viable (0 article du produit-type pour ce (kType, catégorie)),
 * le moteur retombe sur OE_BRAND (jamais de masquage). On journalise ce repli = signal de couverture
 * manquante (curation incomplète ou nœud non résolu, ex. chaîne de distribution avant FIX-0).
 * Fire-and-forget, tolérant aux erreurs DB (table absente / migration non appliquée → silencieux).
 */
import { prisma } from '../prisma';

// Anti-write-storm : ≤1 écriture DB par bucket / 30 s (un bucket cassé peut être chaud ; « hits » = borne basse).
const lastWrite = new Map<string, number>();
const THROTTLE_MS = 30_000;

export async function recordGenericFallback(kType: number, slug: string, genericIds: number[], nodeIds: number[]): Promise<void> {
  const bucket = `${kType}|${slug}`;
  const now = Date.now();
  if (now - (lastWrite.get(bucket) ?? 0) < THROTTLE_MS) return;
  lastWrite.set(bucket, now);
  try {
    await prisma.matchingFallbackLog.upsert({
      where: { bucket },
      update: { hits: { increment: 1 }, genericIds: genericIds.join(','), nodeIds: nodeIds.join(',') },
      create: { bucket, kType, slug, genericIds: genericIds.join(','), nodeIds: nodeIds.join(','), hits: 1 },
    });
  } catch { /* table absente / DB indispo → on n'échoue jamais le matching pour un log */ }
}
