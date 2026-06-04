"use client";

import Link from "next/link";
import { useCart } from "@/context/CartContext";

type CartItem = { qty?: number };

export default function CartButton() {
  const { items } = useCart();

  const count =
    items?.reduce((n: number, it: CartItem) => n + (it?.qty ?? 1), 0) ?? 0;

  return (
    <>
      <Link href="/cart" aria-label="Panier" className="relative text-white">
        <span className="absolute -top-[8px] -right-[8px] h-4 w-4 text-white rounded-full text-[0.7rem] bg-green-500 align-middle text-center font-bold leading-[1.5]">
          {count}
        </span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 512 512"
          className="h-8 w-8"
        >
          <circle
            cx="176"
            cy="416"
            r="16"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="32"
          />
          <circle
            cx="400"
            cy="416"
            r="16"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="32"
          />
          <path
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="32"
            d="M48 80h64l48 272h256"
          />
          <path
            d="M160 288h249.44a8 8 0 007.85-6.43l28.8-144a8 8 0 00-7.85-9.57H128"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="32"
          />
        </svg>
      </Link>
    </>
  );
}
