import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { searchStorefrontProductIds } from "@/lib/product-search";

export const runtime = "nodejs";

const AUTOCOMPLETE_LIMIT = 8;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();

  if (!q) {
    return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const found = await searchStorefrontProductIds(q, AUTOCOMPLETE_LIMIT, 0);
    if (!found || found.ids.length === 0) {
      return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
    }

    const rows = await prisma.product.findMany({
      where: { id: { in: found.ids } },
      select: {
        id: true,
        title: true,
        slug: true,
        sku: true,
        code: true,
        images: { select: { url: true }, take: 1, orderBy: { position: "asc" } },
      },
    });

    const order = new Map(found.ids.map((id, index) => [id, index]));
    rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

    return NextResponse.json(
      { items: rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Search error";
    return NextResponse.json({ items: [], error: msg }, { status: 500 });
  }
}
