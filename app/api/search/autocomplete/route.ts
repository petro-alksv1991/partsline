import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildProductSearchWhere } from "@/lib/product-search";

export const runtime = "nodejs";

const MIN_CODE_LEN = 3;

// Extracts exact part codes from a colon-separated string such as
// "BOSCH: 1234ABC, FEBI: 5678DEF". Used for exact-match lookups when the
// user pastes a cross-code list.
function extractCodesPairs(raw: string): { raw: string; norm: string }[] {
  if (!raw) return [];
  const src = raw.toUpperCase();
  const re = /:\s*([A-Z0-9][A-Z0-9._-]*)/g;
  const out: { raw: string; norm: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const rawCode = m[1].trim();
    if (!/\d/.test(rawCode)) continue;
    const norm = rawCode.replace(/[^A-Z0-9]/g, "");
    if (norm.length < MIN_CODE_LEN) continue;
    out.push({ raw: rawCode, norm });
  }
  const seen = new Set<string>();
  return out.filter(({ norm }) =>
    seen.has(norm) ? false : (seen.add(norm), true)
  );
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const plate = (searchParams.get("q") ?? "").trim();

  if (!plate) {
    return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  const colonPairs = plate.includes(":") ? extractCodesPairs(plate) : [];
  const colonRawList = Array.from(new Set(colonPairs.map((p) => p.raw)));

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let where: any;

    if (colonPairs.length > 0) {
      // Exact-match path: user pasted a multi-code cross-code list.
      const ors = colonRawList.flatMap((r) => [
        { sku: { equals: r, mode: "insensitive" } },
        { code: { equals: r, mode: "insensitive" } },
      ]);
      if (ors.length) where = { isActive: true, OR: ors };
    } else {
      // Standard path: use the same WHERE logic as the repair-order search.
      where = buildProductSearchWhere(plate);
    }

    if (!where || Object.keys(where).length === 0) {
      return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
    }

    const items = await prisma.product.findMany({
      where,
      take: 8,
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        slug: true,
        sku: true,
        code: true,
        images: { select: { url: true }, take: 1 },
      },
    });

    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Search error";
    return NextResponse.json({ items: [], error: msg }, { status: 500 });
  }
}
