/**
 * Journal des événements matching — masquages par gate V4 (strict_scoped_hidden / t2_dimension_mismatch)
 * et anomalies transport (linked_set_truncated : HARD_ARTICLE_CAP atteint → set de vérité v3_fallback
 * tronqué = FN potentiels ; « slug » porte alors la clé nodeIds, « skus » les compteurs p/m/pages).
 * Même doctrine que fallback-log.ts : fire-and-forget, throttlé, tolérant aux erreurs DB (table absente /
 * migration non appliquée → silencieux). AUCUNE décision ne lit cette table ; c'est un signal de
 * surveillance : une catégorie au compteur anormal = candidat FN à instruire via explain → allowlist.
 */
import { prisma } from '../prisma';

// Anti-write-storm : ≤1 écriture DB par bucket / 30 s (« hits » = borne basse, comme fallback-log).
const lastWrite = new Map<string, number>();
const THROTTLE_MS = 30_000;
const SAMPLE_MAX = 10;

export async function recordGateHides(kType: number, slug: string, reason: string, skus: string[]): Promise<void> {
  if (!skus.length) return;
  const bucket = `${kType}|${slug}|${reason}`;
  const now = Date.now();
  if (now - (lastWrite.get(bucket) ?? 0) < THROTTLE_MS) return;
  lastWrite.set(bucket, now);
  const sampleSkus = [...new Set(skus)].slice(0, SAMPLE_MAX).join(',');
  try {
    await prisma.matchingGateLog.upsert({
      where: { bucket },
      update: { hits: { increment: skus.length }, sampleSkus },
      create: { bucket, kType, slug, reason, hits: skus.length, sampleSkus },
    });
  } catch { /* table absente / DB indispo → on n'échoue jamais le matching pour un log */ }
}
