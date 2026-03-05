// data/staticCategories.ts
export type CategorySeed = {
  name: string;
  slug?: string;
  image?: string | null;
  showOnHome?: boolean;
  sort?: number;
  children?: CategorySeed[];
};

// ⬇️ СЮДИ ВСТАВТЕ ВАШ ІСНУЮЧИЙ СТАТИЧНИЙ МАСИВ
export const STATIC_CATEGORIES: CategorySeed[] = [
  // приклад:
  // {
  //   name: 'Фільтрація',
  //   slug: 'filtratsiya',
  //   image: '/images/categories/filtratsiya.jpg',
  //   showOnHome: true,
  //   sort: 10,
  //   children: [
  //     { name: 'Паливні фільтри', slug: 'palivni-filtry' },
  //     { name: 'Повітряні фільтри', slug: 'povitryani-filtry' },
  //   ],
  // },
];
