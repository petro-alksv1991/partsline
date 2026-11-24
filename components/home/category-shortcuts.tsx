import Image from "next/image";
import Link from "next/link";

const SHORTCUTS = [
  {
    label: "Moteur",
    href: "/category/moteur",
    icon: "/images/category-shortcuts/moteur.png",
  },
  {
    label: "Freinage",
    href: "/category/freinage",
    icon: "/images/category-shortcuts/freinage.png",
  },
  {
    label: "Suspension",
    href: "/category/suspension",
    icon: "/images/category-shortcuts/suspension.png",
  },
  {
    label: "Embrayage",
    href: "/category/embrayage-bote-de-vitesse",
    icon: "/images/category-shortcuts/embrayage.png",
  },
  {
    label: "Filtres",
    href: "/category/filtration",
    icon: "/images/category-shortcuts/filtres.png",
  },
  {
    label: "Huiles",
    href: "/category/lubrifiants",
    icon: "/images/category-shortcuts/huiles.png",
  },
  {
    label: "Électricité",
    href: "/category/electricit",
    icon: "/images/category-shortcuts/electricite.png",
  },
] as const;

export function CategoryShortcuts() {
  return (
    <nav
      aria-label="Familles de pièces"
      className="mx-auto w-full max-w-7xl bg-white px-0 pt-3 pb-1 sm:px-4"
    >
      <ul className="flex gap-1 sm:gap-2">
        {SHORTCUTS.map((item) => (
          <li key={item.label} className="min-w-0 flex-1">
            <Link
              href={item.href}
              className="flex h-[4.75rem] flex-col items-center rounded-2xl bg-neutral-950 px-1 pt-1 pb-1.5 text-center transition-colors hover:bg-neutral-800 sm:h-28 sm:px-1.5 sm:pt-2 sm:pb-2"
            >
              <span className="flex min-h-0 w-full flex-1 items-center justify-center">
                <Image
                  src={item.icon}
                  alt=""
                  width={120}
                  height={110}
                  sizes="(min-width: 640px) 96px, 56px"
                  className="h-full w-auto max-w-full object-contain"
                />
              </span>
              <span className="mt-2 text-[6.5px] font-medium leading-none tracking-tighter whitespace-nowrap text-white min-[360px]:text-[8px] sm:mt-2 sm:text-xs sm:tracking-tight md:text-sm">
                {item.label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
