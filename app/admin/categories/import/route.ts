// app/admin/categories/import/route.ts
import { NextResponse } from 'next/server';
import { STATIC_CATEGORIES, CategorySeed } from '@/data/staticCategories';
import { prisma } from '@/lib/prisma';

// простий slugify без залежностей
function slugify(src: string) {
  const map: Record<string, string> = {
    а:'a', б:'b', в:'v', г:'h', ґ:'g', д:'d', е:'e', є:'ie', ж:'zh', з:'z', і:'i',
    ї:'i', й:'i', к:'k', л:'l', м:'m', н:'n', о:'o', п:'p', р:'r', с:'s', т:'t',
    у:'u', ф:'f', х:'kh', ц:'ts', ч:'ch', ш:'sh', щ:'sch', ь:'', ю:'iu', я:'ia',
    А:'a', Б:'b', В:'v', Г:'h', Ґ:'g', Д:'d', Е:'e', Є:'ie', Ж:'zh', З:'z', І:'i',
    Ї:'i', Й:'i', К:'k', Л:'l', М:'m', Н:'n', О:'o', П:'p', Р:'r', С:'s', Т:'t',
    У:'u', Ф:'f', Х:'kh', Ц:'ts', Ч:'ch', Ш:'sh', Щ:'sch', Ь:'', Ю:'iu', Я:'ia',
  };
  const t = src.replace(/[^\u0000-\u007E]/g, (ch) => map[ch] ?? ch);
  return t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

async function upsertCategory(seed: CategorySeed, parentId: number | null, taken: Set<string>) {
  const raw = (seed.slug ?? slugify(seed.name)).trim().toLowerCase() || 'cat';
  let finalSlug = raw;
  let i = 2;
  // не створюємо дублікати slug'ів (враховуючи те, що в БД уже могло бути)
  while (taken.has(finalSlug)) {
    finalSlug = `${raw}-${i++}`;
  }
  taken.add(finalSlug);

  const cat = await prisma.category.upsert({
    where: { slug: finalSlug },
    update: {
      name: seed.name,
      image: seed.image ?? null,
      showOnHome: !!seed.showOnHome,
      sort: seed.sort ?? 0,
      parentId,
    },
    create: {
      name: seed.name,
      slug: finalSlug,
      image: seed.image ?? null,
      showOnHome: !!seed.showOnHome,
      sort: seed.sort ?? 0,
      parentId,
    },
    select: { id: true },
  });

  // діти
  if (seed.children?.length) {
    for (const child of seed.children) {
      await upsertCategory(child, Number(cat.id), taken);
    }
  }
}

export async function POST() {
  // простенька «авторизація» як у решті адмінки
  if (!Array.isArray(STATIC_CATEGORIES) || !STATIC_CATEGORIES.length) {
    return NextResponse.json(
      { error: 'STATIC_CATEGORIES порожній. Заповніть /data/staticCategories.ts' },
      { status: 400 }
    );
  }

  // взяти вже існуючі slug'и з БД, щоб уникнути колізій
  const existing = await prisma.category.findMany({ select: { slug: true } });
  const taken = new Set(existing.map((x) => x.slug));

  for (const root of STATIC_CATEGORIES) {
    await upsertCategory(root, null, taken);
  }

  return NextResponse.json({ ok: true, count: STATIC_CATEGORIES.length });
}