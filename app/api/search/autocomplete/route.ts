import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildStorefrontSearchWhere } from "@/lib/product-search";
import { compareStorefrontProducts } from "@/lib/storefront-search";

export const runtime = "nodejs";

const AUTOCOMPLETE_LIMIT = 8;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();

  if (!q) {
    return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const where = await buildStorefrontSearchWhere(q);
    if (!where) {
      return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
    }

    const items = await prisma.product.findMany({
      where,
      select: {
        id: true,
        title: true,
        slug: true,
        sku: true,
        code: true,
        images: { select: { url: true }, take: 1 },
      },
    });

    items.sort((a, b) => compareStorefrontProducts(a, b, q));

    return NextResponse.json(
      { items: items.slice(0, AUTOCOMPLETE_LIMIT) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Search error";
    return NextResponse.json({ items: [], error: msg }, { status: 500 });
  }
}
