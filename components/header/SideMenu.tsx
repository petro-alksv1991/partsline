"use client";

import { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";

export type SideMenuCategory = {
  name: string;
  slug: string;
  children: { name: string; slug: string }[];
};

interface SideMenuProps {
  open: boolean;
  onClose: () => void;
  categories: SideMenuCategory[];
}

export default function SideMenu({ open, onClose, categories }: SideMenuProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const selectedCat = pathname.startsWith("/category/")
    ? pathname.split("/")[2]
    : "";
  const selectedSub = searchParams.get("sub") ?? "";

  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-300 ${
        open
          ? "opacity-100 pointer-events-auto"
          : "opacity-0 pointer-events-none"
      }`}
    >
      {/* backdrop */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      {/* drawer panel */}
      <nav
        className={`absolute top-0 left-0 h-full w-72 max-w-[80vw] bg-white shadow-xl transform transition-transform duration-300 ${
          open ? "translate-x-0" : "-translate-x-full"
        } flex flex-col`}
      >
        {/* header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
          <Link href="/" aria-label="PartsLine" onClick={onClose}>
            <Image
              src="/logo.png"
              alt="PARTSLINE"
              width={130}
              height={32}
              className="w-28 object-contain select-none"
            />
          </Link>
          <button
            type="button"
            aria-label="Fermer"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-md p-1.5 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-6 w-6"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* categories */}
        <div className="flex-1 overflow-y-auto p-4">
          <h3 className="text-base font-semibold">Catégories</h3>
          <div className="mt-3 divide-y">
            {categories.map((c) => {
              const active = c.slug === selectedCat;
              return (
                <div key={c.slug} className="py-3">
                  <Link
                    href={`/category/${c.slug}`}
                    onClick={onClose}
                    className={`block text-sm font-medium ${
                      active ? "text-black" : "text-gray-700 hover:text-black"
                    }`}
                  >
                    {c.name}
                  </Link>
                  {!!c.children.length && (
                    <ul className="mt-2 space-y-1">
                      {c.children.map((sub) => {
                        const isSubActive =
                          active && selectedSub === sub.slug;
                        return (
                          <li
                            key={sub.slug}
                            className="flex items-center justify-between gap-2"
                          >
                            <Link
                              href={`/category/${c.slug}?sub=${sub.slug}`}
                              onClick={onClose}
                              className={`text-sm ${
                                isSubActive
                                  ? "text-black"
                                  : "text-gray-600 hover:text-black"
                              }`}
                            >
                              {sub.name}
                            </Link>
                            <span className="text-gray-400">+</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </nav>
    </div>
  );
}
