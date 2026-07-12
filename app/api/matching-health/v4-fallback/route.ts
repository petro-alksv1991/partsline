// I8 — експорт CSV для SKU «без ідентичності TecDoc» (v3_fallback). Лише читання, статично (індекс × сток).
// Це механічні деталі, показані через V3 за браком pair-based ідентичності — перекваліфікувати при перебудові.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeV4Coverage } from "@/lib/matching/v4-coverage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const products = await prisma.product.findMany({
      where: { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
      select: { sku: true, code: true, category: { select: { slug: true } } },
    });
    const { fallbackSkus } = computeV4Coverage(products.map((p) => ({ sku: p.sku, code: p.code, slug: p.category?.slug ?? "" })));
    const csv = ["sku,categorie", ...fallbackSkus.map((r) => `${JSON.stringify(r.sku)},${JSON.stringify(r.slug)}`)].join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="v4-fallback-skus.csv"`,
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "сток недоступний" }, { status: 503 });
  }
}
