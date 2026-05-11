import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import logger from "@/lib/logger";

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const log = logger.child({ handler: 'GET /api/products/[id]' });
  const { id } = params;

  if (!id || !/^\d+$/.test(id)) {
    log.error({ error: 'Invalid id', params: { id } }, 'Validation failed');
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  const idNum = Number(id);
  log.info({ params: { id: idNum } }, 'Get product');

  try {
    const product = await prisma.product.findUnique({
      where: { id: idNum as any },
      include: {
        category: true,
        images: true,
      },
    });

    if (!product) {
      log.error({ error: 'Not found', params: { id: idNum } }, 'Product not found');
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    log.info({ result: { productId: product.id, title: product.title } }, 'Product fetched');

    const json = JSON.stringify(product);

    return new NextResponse(json, {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  } catch (e: any) {
    log.error({ error: e?.message, params: { id: idNum } }, 'Get product failed');
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  } finally {
    await prisma.$disconnect();
  }
}
