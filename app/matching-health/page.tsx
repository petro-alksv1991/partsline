// Публічна сторінка /matching-health — журнал des fallback du filtre GENERIC_IDS (SENSIBLE_V2, P2).
// Кожен рядок = (kType, catégorie) où le filtre curé a donné 0 article → repli OE_BRAND. hits élevé =
// couverture manquante (curation à compléter / nœud non résolu). БЕЗ логіну (lecture seule, comme /visquota).
// Lecture défensive : table absente (migration non appliquée) → dégrade sans crash.

import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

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
  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: "2rem 1rem", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: "1.5rem", marginBottom: ".25rem" }}>Santé du matching — fallback GENERIC_IDS</h1>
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
