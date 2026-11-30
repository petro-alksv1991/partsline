import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { ProductAttributeSelection } from '../types/product-attribute';

const selectionSchema = z.object({
  attributeId: z.number().int().positive(),
  visible: z.boolean(),
  termIds: z.array(z.number().int().positive()).max(100),
});

const selectionsSchema = z.array(selectionSchema).max(30);

export class ProductAttributeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProductAttributeError';
  }
}

export function parseProductAttributes(
  raw: FormDataEntryValue | null,
): { ok: true; value: ProductAttributeSelection[] | null } | { ok: false; error: string } {
  if (raw == null || typeof raw !== 'string' || !raw.trim()) {
    return { ok: true, value: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Некоректні фільтри' };
  }

  const result = selectionsSchema.safeParse(parsed);
  if (!result.success) {
    return { ok: false, error: 'Некоректні фільтри' };
  }

  const byAttribute = new Map<number, ProductAttributeSelection>();
  for (const item of result.data) {
    const termIds = [...new Set(item.termIds)];
    const existing = byAttribute.get(item.attributeId);
    if (!existing) {
      byAttribute.set(item.attributeId, {
        attributeId: item.attributeId,
        visible: item.visible,
        termIds,
      });
      continue;
    }
    existing.visible = item.visible;
    existing.termIds = [...new Set([...existing.termIds, ...termIds])];
  }

  return { ok: true, value: [...byAttribute.values()] };
}

export async function writeProductAttributes(
  tx: Prisma.TransactionClient,
  productId: number,
  items: ProductAttributeSelection[],
) {
  if (items.length > 0) {
    const attributes = await tx.productAttribute.findMany({
      where: { id: { in: items.map((item) => item.attributeId) } },
      select: { id: true, terms: { select: { id: true } } },
    });
    const termsByAttribute = new Map(
      attributes.map((attribute) => [attribute.id, new Set(attribute.terms.map((term) => term.id))]),
    );

    for (const item of items) {
      const terms = termsByAttribute.get(item.attributeId);
      if (!terms) {
        throw new ProductAttributeError('Обраний фільтр більше не існує');
      }
      if (item.termIds.some((termId) => !terms.has(termId))) {
        throw new ProductAttributeError('Одне зі значень не належить цьому фільтру');
      }
    }
  }

  await tx.productAttributeAssignment.deleteMany({ where: { productId } });

  for (const [index, item] of items.entries()) {
    await tx.productAttributeAssignment.create({
      data: {
        productId,
        attributeId: item.attributeId,
        visible: item.visible,
        sort: index,
        ...(item.termIds.length
          ? { selections: { create: item.termIds.map((termId) => ({ termId })) } }
          : {}),
      },
    });
  }
}
