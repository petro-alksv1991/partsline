// Публічна сторінка /matching-health — журнал des fallback du filtre GENERIC_IDS (SENSIBLE_V2, P2).
// Кожен рядок = (kType, catégorie) où le filtre curé a donné 0 article → repli OE_BRAND. hits élevé =
// couverture manquante (curation à compléter / nœud non résolu). БЕЗ логіну (lecture seule, comme /visquota).
// Lecture défensive : table absente (migration non appliquée) → dégrade sans crash.

import { prisma } from "@/lib/prisma";
import { computeV4Coverage, type V4Coverage } from "@/lib/matching/v4-coverage";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// ── I8 : couverture V4 (statique, index × stock — « sans identité TecDoc » ≠ « incompatible ») ──
async function loadV4Coverage(): Promise<{ cov: V4Coverage | null; error: string | null }> {
  try {
    const products = await prisma.product.findMany({
      where: { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
      select: { sku: true, code: true, category: { select: { slug: true } } },
    });
    return { cov: computeV4Coverage(products.map((p) => ({ sku: p.sku, code: p.code, slug: p.category?.slug ?? "" }))), error: null };
  } catch {
    return { cov: null, error: "Stock indisponible (DB) — couverture V4 non calculée." };
  }
}

function staleness(since: Date): string {
  const min = Math.floor((Date.now() - since.getTime()) / 60_000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.floor(h / 24)} j`;
}

interface Row { bucket: string; kType: number; slug: string; genericIds: string; nodeIds: string; hits: number; updatedAt: Date }

async function load(): Promise<{ rows: Row[]; total: number; buckets: number; error: string | null }> {
  try {
    const rows = await prisma.matchingFallbackLog.findMany({ orderBy: [{ hits: "desc" }, { updatedAt: "desc" }], take: 200 });
    const agg = await prisma.matchingFallbackLog.aggregate({ _count: { _all: true }, _sum: { hits: true } });
    return { rows, total: agg._sum.hits ?? 0, buckets: agg._count._all, error: null };
  } catch {
    return { rows: [], total: 0, buckets: 0, error: "Table MatchingFallbackLog absente (migration non appliquée) ou DB indisponible." };
  }
}

export default async function MatchingHealthPage() {
  const { rows, total, buckets, error } = await load();
  const { cov, error: covError } = await loadV4Coverage();
  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: "2rem 1rem", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: "1.5rem", marginBottom: ".25rem" }}>Santé du matching — couverture V4 & fallback</h1>

      {/* ── I8 : couverture V4 (identité pair-based vs sans identité vs chimie) ── */}
      <section style={{ marginBottom: "2.5rem" }}>
        <h2 style={{ fontSize: "1.15rem", marginBottom: ".25rem" }}>Couverture V4 (identité pair-based)</h2>
        <p style={{ color: "#666", marginTop: 0, fontSize: ".9rem" }}>
          Chaque produit en stock classé par <strong>chemin V4</strong> : identité TecDoc présente
          (<code>v4_pair</code>, primaire ou <code>own_ref_tolerant</code>), <strong>sans identité</strong>
          (<code>v3_fallback</code> — affiché via V3, <em>PAS « incompatible »</em>), ou consommable
          (<code>excluded_chemistry</code>). Statique (index figé × stock), aucun appel TecDoc.
        </p>
        {covError || !cov ? (
          <p style={{ background: "#FFF4E5", border: "1px solid #FFB74D", padding: "1rem", borderRadius: 8 }}>⚠ {covError}</p>
        ) : (
          <>
            <div style={{ display: "flex", gap: "1rem", margin: "1rem 0", flexWrap: "wrap" }}>
              <Stat label="v4_pair primaire" value={cov.totals.v4_pair_primary} accent="#2E7D32" />
              <Stat label="v4_pair tolerant" value={cov.totals.v4_pair_tolerant} accent="#1565C0" />
              <Stat label="v3_fallback (sans identité)" value={cov.totals.v3_fallback} accent="#FF6B00" />
              <Stat label="chimie (universel)" value={cov.totals.excluded_chemistry} />
              <Stat label="total stock" value={cov.totals.total} />
            </div>
            <p style={{ fontSize: ".9rem" }}>
              <a href="/api/matching-health/v4-fallback" style={{ color: "#FF6B00" }}>⬇ Exporter la liste des SKU v3_fallback (CSV)</a>
              {" "}— les « sans identité TecDoc » à requalifier au prochain re-build.
            </p>
            <details>
              <summary style={{ cursor: "pointer", fontSize: ".9rem", color: "#555" }}>Détail par catégorie</summary>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: ".85rem", marginTop: ".5rem" }}>
                <thead>
                  <tr style={{ textAlign: "left", borderBottom: "2px solid #ddd" }}>
                    <th style={{ padding: ".4rem" }}>Catégorie</th>
                    <th style={{ padding: ".4rem", textAlign: "right" }}>pair primaire</th>
                    <th style={{ padding: ".4rem", textAlign: "right" }}>pair tolerant</th>
                    <th style={{ padding: ".4rem", textAlign: "right" }}>fallback</th>
                    <th style={{ padding: ".4rem", textAlign: "right" }}>chimie</th>
                    <th style={{ padding: ".4rem", textAlign: "right" }}>total</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(cov.byCategory).sort((a, b) => b[1].v3_fallback - a[1].v3_fallback).map(([slug, c]) => (
                    <tr key={slug} style={{ borderBottom: "1px solid #eee" }}>
                      <td style={{ padding: ".4rem" }}>{slug}</td>
                      <td style={{ padding: ".4rem", textAlign: "right", color: "#2E7D32" }}>{c.v4_pair_primary}</td>
                      <td style={{ padding: ".4rem", textAlign: "right", color: "#1565C0" }}>{c.v4_pair_tolerant}</td>
                      <td style={{ padding: ".4rem", textAlign: "right", color: c.v3_fallback ? "#FF6B00" : "#999", fontWeight: c.v3_fallback ? 600 : 400 }}>{c.v3_fallback}</td>
                      <td style={{ padding: ".4rem", textAlign: "right", color: "#999" }}>{c.excluded_chemistry}</td>
                      <td style={{ padding: ".4rem", textAlign: "right" }}>{c.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
      </section>

      <h2 style={{ fontSize: "1.15rem", marginBottom: ".25rem" }}>Fallback GENERIC_IDS (SENSIBLE_V2)</h2>
      <p style={{ color: "#666", marginTop: 0 }}>
        Chaque ligne = un couple (véhicule kType, catégorie) où le filtre generic curé n&apos;a matché
        <strong> aucun article</strong> → repli sur <code>OE_BRAND</code> (jamais de masquage). Un compteur
        élevé signale une <strong>couverture manquante</strong> à corriger (curation à compléter ou nœud non résolu).
      </p>

      {error ? (
        <p style={{ background: "#FFF4E5", border: "1px solid #FFB74D", padding: "1rem", borderRadius: 8 }}>⚠ {error}</p>
      ) : (
        <>
          <div style={{ display: "flex", gap: "1.5rem", margin: "1rem 0" }}>
            <Stat label="Buckets en fallback" value={buckets} />
            <Stat label="Replis cumulés (hits)" value={total} accent={buckets > 0 ? "#FF6B00" : "#2E7D32"} />
          </div>
          {rows.length === 0 ? (
            <p style={{ background: "#E8F5E9", border: "1px solid #66BB6A", padding: "1rem", borderRadius: 8 }}>
              ✅ Aucun fallback enregistré — toutes les catégories curées couvrent leurs véhicules.
            </p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: ".9rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "2px solid #ddd" }}>
                  <th style={{ padding: ".5rem" }}>Catégorie</th>
                  <th style={{ padding: ".5rem" }}>kType</th>
                  <th style={{ padding: ".5rem", textAlign: "right" }}>hits</th>
                  <th style={{ padding: ".5rem" }}>GENERIC_IDS curés (0 match)</th>
                  <th style={{ padding: ".5rem" }}>nodeIds</th>
                  <th style={{ padding: ".5rem" }}>vu</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.bucket} style={{ borderBottom: "1px solid #eee" }}>
                    <td style={{ padding: ".5rem" }}>{r.slug}</td>
                    <td style={{ padding: ".5rem" }}>{r.kType}</td>
                    <td style={{ padding: ".5rem", textAlign: "right", fontWeight: 600 }}>{r.hits}</td>
                    <td style={{ padding: ".5rem", color: "#666", fontFamily: "monospace" }}>{r.genericIds}</td>
                    <td style={{ padding: ".5rem", color: "#999", fontFamily: "monospace" }}>{r.nodeIds}</td>
                    <td style={{ padding: ".5rem", color: "#999" }}>{staleness(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </main>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div style={{ border: "1px solid #eee", borderRadius: 8, padding: "1rem 1.25rem", minWidth: 160 }}>
      <div style={{ fontSize: "1.75rem", fontWeight: 700, color: accent ?? "#222" }}>{value}</div>
      <div style={{ color: "#777", fontSize: ".85rem" }}>{label}</div>
    </div>
  );
}
