import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';

export type AttributeFilterSelection = {
  attributeSlug: string;
  termSlugs: string[];
};

export type CategoryAttributeFilter = {
  slug: string;
  name: string;
  terms: { slug: string; name: string; count: number }[];
};

function isFilterSlug(value: string) {
  return value.length > 0 && value.length <= 80 && !/[\s/?#&=:]/.test(value);
}

export function parseAttributeFilters(values: string[]): AttributeFilterSelection[] {
  const byAttribute = new Map<string, string[]>();
  for (const raw of values) {
    const separator = raw.indexOf(':');
    if (separator <= 0) continue;
    const attributeSlug = raw.slice(0, separator);
    const termSlug = raw.slice(separator + 1);
    if (!isFilterSlug(attributeSlug) || !isFilterSlug(termSlug)) continue;
    const terms = byAttribute.get(attributeSlug) ?? [];
    if (!terms.includes(termSlug)) terms.push(termSlug);
    byAttribute.set(attributeSlug, terms);
  }
  return [...byAttribute.entries()].map(([attributeSlug, termSlugs]) => ({
    attributeSlug,
    termSlugs,
  }));
}

export function attributeFilterWhere(
  filters: AttributeFilterSelection[],
): Prisma.ProductWhereInput | undefined {
  if (filters.length === 0) return undefined;
  return {
    AND: filters.map((filter) => ({
      attributeAssignments: {
        some: {
          attribute: { slug: filter.attributeSlug },
          selections: { some: { term: { slug: { in: filter.termSlugs } } } },
        },
      },
    })),
  };
}

export function withAttributeFilters(
  where: Prisma.ProductWhereInput,
  filters: AttributeFilterSelection[],
): Prisma.ProductWhereInput {
  const extra = attributeFilterWhere(filters);
  if (!extra) return where;
  return { AND: [where, extra] };
}

export async function loadCategoryAttributeFilters(
  productWhere: Prisma.ProductWhereInput,
): Promise<CategoryAttributeFilter[]> {
  const grouped = await prisma.productAttributeSelection.groupBy({
    by: ['termId'],
    where: { assignment: { product: productWhere } },
    _count: { _all: true },
  });
  if (grouped.length === 0) return [];

  const counts = new Map(grouped.map((row) => [row.termId, row._count._all]));
  const terms = await prisma.productAttributeTerm.findMany({
    where: { id: { in: [...counts.keys()] } },
    select: {
      id: true,
      name: true,
      slug: true,
      attribute: { select: { name: true, slug: true } },
    },
  });

  const byAttribute = new Map<string, CategoryAttributeFilter>();
  for (const term of terms) {
    const current = byAttribute.get(term.attribute.slug) ?? {
      slug: term.attribute.slug,
      name: term.attribute.name,
      terms: [],
    };
    current.terms.push({
      slug: term.slug,
      name: term.name,
      count: counts.get(term.id) ?? 0,
    });
    byAttribute.set(term.attribute.slug, current);
  }

  return [...byAttribute.values()]
    .map((attribute) => ({
      ...attribute,
      terms: attribute.terms.sort((a, b) => a.name.localeCompare(b.name, 'uk')),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}

export async function filterProductIds(
  ids: number[],
  filters: AttributeFilterSelection[],
): Promise<Set<number>> {
  if (ids.length === 0 || filters.length === 0) return new Set(ids);
  const rows = await prisma.product.findMany({
    where: withAttributeFilters({ id: { in: ids } }, filters),
    select: { id: true },
  });
  return new Set(rows.map((row) => row.id));
}
