"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import CartButton from "@/components/cart/CartButton";
import { useSession } from "next-auth/react";

export default function Header() {
  const router = useRouter();
  const [search, setSearch] = useState<string>("");
  const { status } = useSession();
  const accountHref = status === "authenticated" ? "/account" : "/login";

  const onChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(event.target.value);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      const q = (search || "").trim();
      router.push(q ? `/search?plate=${encodeURIComponent(q)}` : "/search");
    }
  };
  const handleSearchClick = () => {
    const q = (search || "").trim();
    router.push(q ? `/search?plate=${encodeURIComponent(q)}` : "/search");
  };

  return (
    <header className="px-4 py-3 border-b border-blue-100 bg-blue-50 header-dark">
      <div className="flex items-center justify-between max-w-7xl mx-auto gap-5">
        <Link
          href="/"
          className="flex items-center"
          aria-label="PartsLine"
        >
          <Image
            src="/logo.png"
            alt="PARTSLINE"
            width={170}
            height={40}
            className="lg:w-[12rem] sm:w-[8rem] object-contain select-none"
            priority
          />
        </Link>

        <div className="flex justify-center">
          <input
            className="border rounded-md px-2 py-1 lg:min-w-[30rem]"
            name="plate"
            placeholder="Recherche"
            value={search}
            onChange={onChange}
            onKeyDown={handleKeyDown}
          />
          <button
            type="button"
            data-search-submit
            aria-label="Rechercher"
            title="Rechercher"
            onClick={handleSearchClick}
            className="ml-2 inline-flex items-center justify-center rounded-full p-2 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
            >
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
          </button>
        </div>
        <nav className="flex items-center gap-5">
          <Link href={accountHref} aria-label="Compte" className="relative">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 512 512"
              className="h-8 w-8"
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
    </header>
  );
}
