'use client';
import { applyGoogleTranslateFix } from '@/utils/apply-google-translate';
import Link from 'next/link';
applyGoogleTranslateFix();

export default function CartLink({ count = 0 }: { count?: number }) {
  return (
    <Link href="/cart" className="font-extrabold border-2 border-black rounded-full px-3 py-1">
      Panier ({count})
    </Link>
  );
}
