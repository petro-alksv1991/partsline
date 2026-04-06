import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { toPlain } from "@/lib/json";
import logger from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  const log = logger.child({ handler: 'GET /api/admin/categories' });
  log.info({}, 'Get admin categories');
  try {
    const categories = await prisma.category.findMany({
      where: { parentId: null },
      orderBy: [{ sort: "asc" }, { name: "asc" }],
      include: {
        children: {
          orderBy: [{ sort: "asc" }, { name: "asc" }],
        },
      },
    });

    const normalized = categories.map((root) => ({
      ...root,
      id: Number(root.id),
      parentId: root.parentId ? Number(root.parentId) : null,
      image: root.image ?? "",
      children: root.children.map((child) => ({
        ...child,
        id: Number(child.id),
        parentId: child.parentId ? Number(child.parentId) : null,
        image: child.image ?? "",
        children: [],
      })),
    }));

    log.info({ result: { count: normalized.length } }, 'Admin categories fetched');
    return NextResponse.json(toPlain(normalized));
  } catch (e: any) {
    log.error({ error: e?.message }, 'Get admin categories failed');
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
