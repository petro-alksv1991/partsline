"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

type Child = {
  slug: string;
  name: string;
};

type RootCategory = {
  slug: string;
  name: string;
  children: Child[];
};

type Props = {
  roots: RootCategory[];
  selectedCat: string;
  selectedSub: string;
};

export default function CategorySidebar({ roots, selectedCat, selectedSub }: Props) {
  const [openSlugs, setOpenSlugs] = useState<Set<string>>(
    () => new Set(roots.filter((c) => c.slug === selectedCat).map((c) => c.slug))
  );

  function toggle(slug: string) {
    setOpenSlugs((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug); else next.add(slug);
      return next;
    });
  }

  return (
    <div className="mt-3 divide-y">
      {roots.map((c) => {
        const active     = c.slug === selectedCat;
        const isOpen     = openSlugs.has(c.slug);
        const hasChildren = c.children.length > 0;

        return (
          <div key={c.slug} className="py-3">
            {/* Батьківська категорія — лише розгортання, без навігації */}
            <button
              onClick={() => toggle(c.slug)}
              className={`w-full flex items-center justify-between gap-1 text-sm font-medium text-left cursor-pointer ${
                active ? "text-black" : "text-gray-700 hover:text-black"
              }`}
            >
              <span>{c.name}</span>
              {hasChildren && (
                <span className="p-0.5 text-gray-400 flex-shrink-0">
                  {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </span>
              )}
            </button>

            {hasChildren && isOpen && (
              <ul className="mt-2 space-y-1">
                {c.children.map((sub) => {
                  const isSubActive = active && selectedSub === sub.slug;
                  return (
                    <li key={sub.slug}>
                      <Link
                        href={`/category/${c.slug}?sub=${sub.slug}`}
                        className={`text-sm ${
                          isSubActive ? "text-black font-medium" : "text-gray-600 hover:text-black"
                        }`}
                      >
                        {sub.name}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
