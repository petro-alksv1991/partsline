import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } },
) {
  const { id } = params;

  // Перевірка id
  if (!id || !/^\d+$/.test(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  const idNum = Number(id);

  try {
    const product = await prisma.product.findUnique({
      where: { id: idNum as any },
      include: {
        category: true,
        images: true,
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Безпечна серіалізація BigInt (якщо є у моделях)
    const json = JSON.stringify(product);

    return new NextResponse(json, {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  } catch (e) {
    console.error("GET /api/products/[id] error:", e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  } finally {
    await prisma.$disconnect();
  }
}
