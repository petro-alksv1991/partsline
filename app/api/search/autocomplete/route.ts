import { NextResponse } from "next/server";
import { rawAutocomplete } from "@/lib/crosscodes";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();

  if (q.length < 2) {
    return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const rows = await rawAutocomplete(q);

    const items = rows.map((r) => ({
      id: Number(r.id),
      title: r.title,
      slug: r.slug,
      sku: r.sku,
      code: r.code,
      images: r.image_url ? [{ url: r.image_url }] : [],
    }));

    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Search error";
    return NextResponse.json({ items: [], error: msg }, { status: 500 });
  }
}
