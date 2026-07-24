// Observabilité v4_1 — compteurs de masquage par gate (strict_scoped_hidden / t2_dimension_mismatch).
// Lecture seule sur MatchingGateLog (alimentée fire-and-forget par classifyStockV4 via gate-log.ts).
// Usage : surveillance post-flip v4_1 — une catégorie au compteur anormal = candidat FN à instruire
// (explain → allowlist). Agrégats par catégorie + détail des buckets les plus chauds.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "100", 10) || 100, 500);
  try {
    const rows = await prisma.matchingGateLog.findMany({ orderBy: { hits: "desc" }, take: limit });
    const byCategory = new Map<string, { slug: string; reason: string; hits: number; kTypes: number }>();
    for (const r of rows) {
      const key = `${r.slug}|${r.reason}`;
      const agg = byCategory.get(key) ?? { slug: r.slug, reason: r.reason, hits: 0, kTypes: 0 };
      agg.hits += r.hits;
      agg.kTypes += 1;
      byCategory.set(key, agg);
    }
    return NextResponse.json({
      ok: true,
      generatedAt: new Date().toISOString(),
      categories: [...byCategory.values()].sort((a, b) => b.hits - a.hits),
      hotBuckets: rows.slice(0, 25).map(r => ({
        kType: r.kType, slug: r.slug, reason: r.reason, hits: r.hits,
        sampleSkus: r.sampleSkus.split(",").filter(Boolean), updatedAt: r.updatedAt,
      })),
    });
  } catch {
    return NextResponse.json({ ok: false, error: "journal indisponible (migration non appliquée ?)" }, { status: 503 });
  }
}
