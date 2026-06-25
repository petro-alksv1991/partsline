import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const MIN_CODE_LEN = 3;

// Нормалізація коду для автокомпліту: бере частину після ":" (бренд-префікс), якщо є,
// потім прибирає всю не-алфанумерику. Окрема роль від normalize (oem-match) — обробляє
// сирий ввід користувача з можливим префіксом марки.
function normalizePartCode(raw: string) {
  const s = (raw || "").toUpperCase().trim();
  const afterColon = s.includes(":") ? s.split(":").pop()! : s;
  return afterColon.replace(/\s/g, "").replace(/[^A-Z0-9]/g, "");
}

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

  const codeRaw = plate.includes(":")
    ? plate.split(":").pop()!.trim().replace(/\s/g, "")
    : plate.replace(/\s/g, "");
  const codeNorm = normalizePartCode(plate);

  const colonPairs = plate.includes(":") ? extractCodesPairs(plate) : [];
  const colonRawList = Array.from(new Set(colonPairs.map((p) => p.raw)));

  const hasQuery = codeNorm.length >= MIN_CODE_LEN;

  if (!hasQuery) {
    return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let where: any;

    if (colonPairs.length > 0) {
      const ors = colonRawList.flatMap((r) => [
        { sku: { equals: r, mode: "insensitive" } },
        { code: { equals: r, mode: "insensitive" } },
      ]);
      if (ors.length) where = { OR: ors };
    } else {
      where = {
        OR: [
          { sku:       { contains: codeRaw,        mode: "insensitive" } },
          { code:      { contains: codeRaw,        mode: "insensitive" } },
          { crossCode: { contains: codeRaw,        mode: "insensitive" } },
          { crossCode: { contains: codeNorm,       mode: "insensitive" } },
          { crossCode: { contains: plate.trim(),   mode: "insensitive" } },
          { title:     { contains: plate.trim(),   mode: "insensitive" } },
        ],
      };
    }

    if (!where) {
      return NextResponse.json({ items: [] }, { headers: { "Cache-Control": "no-store" } });
    }

    const items = await prisma.product.findMany({
      where: { isActive: true, ...where },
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