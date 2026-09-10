"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import CartButton from "@/components/cart/CartButton";
import SideMenu, { type SideMenuCategory } from "@/components/common/header/SideMenu";
import SearchAutocomplete from "@/components/common/header/SearchAutocomplete";
import { useSession } from "next-auth/react";

export default function Header({ categories }: { categories: SideMenuCategory[] }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { status } = useSession();
  const accountHref = status === "authenticated" ? "/account" : "/login";

  return (
    <header className="sticky top-0 z-40 shrink-0 px-4 py-3 border-b border-gray-800 bg-black header-dark">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Menu"
              onClick={() => setMenuOpen(true)}
              className="md:hidden inline-flex items-center justify-center rounded-md p-1.5 text-white hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-500"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="512"
                height="512"
                viewBox="0 0 512 512"
                className="h-7 w-7"
              >
                <path
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeMiterlimit="10"
                  strokeWidth="48"
                  d="M88 152h336M88 256h336M88 360h336"
                />
              </svg>
            </button>
          <Link href="/" className="flex shrink-0 items-center" aria-label="PartsLine">
            <Image
              src="/logo.png"
              alt="PARTSLINE"
              width={170}
              height={40}
              className="w-48 object-contain select-none"
              priority
            />
          </Link>
          </div>

          {/* Search bar — tablet and desktop */}
          <div className="hidden md:flex flex-1 justify-center max-w-xl">
            <SearchAutocomplete />
          </div>

          <nav className="flex shrink-0 items-center gap-4">
            <Link href={accountHref} aria-label="Compte" className="relative text-white">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 512 512"
                className="h-7 w-7 sm:h-8 sm:w-8"
              >
                <path
                  d="M344 144c-3.92 52.87-44 96-88 96s-84.15-43.12-88-96c-4-55 35-96 88-96s92 42 88 96z"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="32"
                />
                <path
                  d="M256 304c-87 0-175.3 48-191.64 138.6C62.39 453.52 68.57 464 80 464h352c11.44 0 17.62-10.48 15.65-21.4C431.3 352 343 304 256 304z"
                  fill="none"
                  stroke="currentColor"
                  strokeMiterlimit="10"
                  strokeWidth="32"
                />
              </svg>
            </Link>
            <CartButton />
          </nav>
        </div>

        {/* Search bar — mobile only, full-width second row */}
        <div className="mt-2 md:hidden">
          <SearchAutocomplete />
        </div>
      </div>

      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} categories={categories} />
    </header>
  );
}
