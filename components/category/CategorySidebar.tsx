import Link from "next/link";

type RootCategory = {
  slug: string;
  name: string;
};

type Props = {
  roots: RootCategory[];
  selectedCat: string;
};

export default function CategorySidebar({ roots, selectedCat }: Props) {
  return (
    <div className="mt-3 flex flex-col divide-y">
      {roots.map((c) => {
        const active = c.slug === selectedCat;

        return (
          <Link
            key={c.slug}
            href={`/category/${c.slug}`}
            className={`py-3 text-sm font-medium ${
              active ? "text-black" : "text-gray-700 hover:text-black"
            }`}
          >
            {c.name}
          </Link>
        );
      })}
    </div>
  );
}
