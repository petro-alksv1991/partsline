import "./globals.css";
import "react-quill-new/dist/quill.snow.css";
import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import Providers from "@/components/common/Providers";
import Header from "@/components/common/header/Header";
import ServiceAppointmentLink from "@/components/common/footer/ServiceAppointmentLink";
import PrefillFromAccount from "@/components/account/PrefillFromAccount.client";
import { prisma } from "@/lib/prisma";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const revalidate = 0;

export const metadata: Metadata = {
  metadataBase: new URL("https://partsline.net"),
  title: "PARTSLINE | Pièces automobiles — Livraison en Europe",
  description:
    "Achetez vos pièces détachées auto en ligne : filtres, freins, embrayage, lubrifiants. +35 000 références Bosch, Mann-Filter, TRW. Recherche par immatriculation, VIN ou véhicule. Livraison rapide en Europe.",
  icons: {
    icon: "/favicon.png",
  },
  verification: {
    google: "gPnWxWR2H_N1JeeFY1l8Uqgf9RAinGTyB3cJ2dbrqf4",
  },
  openGraph: {
    title: "PARTSLINE | Pièces automobiles — Livraison en Europe",
    description:
      "Pièces détachées auto en ligne : +35 000 références, grandes marques. Recherche par immatriculation, VIN ou véhicule.",
    url: "https://partsline.net",
    siteName: "PARTSLINE",
    locale: "fr_FR",
    type: "website",
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [contact, roots] = await Promise.all([
    prisma.contactInfo.findFirst(),
    prisma.category.findMany({
      where: { parentId: null },
      include: { children: { orderBy: [{ sort: "asc" }, { name: "asc" }] } },
      orderBy: [{ sort: "asc" }, { name: "asc" }],
    }),
  ]);

  const categories = roots.map((c) => ({
    name: c.name,
    slug: c.slug,
    children: c.children.map((s) => ({ name: s.name, slug: s.slug })),
  }));

  return (
    <html lang="fr" translate="yes" className={cn("h-dvh overflow-hidden font-sans", geist.variable)}>
      <body className="flex h-dvh min-h-0 flex-col overflow-hidden">
        <Providers>
          <Header categories={categories} />
          <PrefillFromAccount />
          <div id="page-scroll" className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain [overflow-anchor:none]">
            <main className="flex-1">{children}</main>
            <footer className="border-t border-gray-200 bg-gray-50 text-gray-800">
            {/* верхній інфо-бар */}
            <div className="text-sm text-gray-600 border-b border-gray-200">
              <div className="mx-auto max-w-7xl px-4 py-3">
                UNE QUESTION ? Contactez-nous au :{" "}
                <a className="font-medium" href={`tel:${contact?.phone || ""}`}>
                  {contact?.phone || ""}
                </a>{" "}
                du lundi au vendredi de 8h à 20h
              </div>
            </div>

            {/* основна сітка */}
            <div className="bg-black text-white">
              <div className="mx-auto max-w-7xl px-4 py-8 grid gap-8 md:grid-cols-4">
                {/* логотип */}
                <div className="col-span-1">
                  <Link href="/" aria-label="PartsLine">
                    <Image
                      src="/logo.png"
                      alt="PartsLine"
                      width={180}
                      height={48}
                      className="w-auto"
                      sizes="16rem"
                    />
                  </Link>
                </div>

                {/* колонки посилань */}
                <div>
                  <h3 className="text-sm font-semibold mb-3 text-white">A PROPOS DE NOUS</h3>
                  <ul className="space-y-2 text-sm">
                    <li>
                      <Link href="/about" className="text-white hover:text-blue-400">
                        Qui Sommes Nous
                      </Link>
                    </li>
                    <li>
                      <Link href="/careers" className="text-white hover:text-blue-400">
                        Carrière
                      </Link>
                    </li>
                  </ul>
                </div>

                <div>
                  <h3 className="text-sm font-semibold mb-3 text-white">SERVICE CLIENTS</h3>
                  <ul className="space-y-2 text-sm">
                    <li>
                      <ServiceAppointmentLink className="text-white hover:text-blue-400" />
                    </li>
                    <li>
                      <Link href="/livraison" className="text-white hover:text-blue-400">
                        Informations Livraison
                      </Link>
                    </li>
                    <li>
                      <Link href="/retours" className="text-white hover:text-blue-400">
                        Retours et Garantie
                      </Link>
                    </li>
                    <li>
                      <Link href="/contact" className="text-white hover:text-blue-400">
                        Contact
                      </Link>
                    </li>
                  </ul>
                </div>

                {/* розсилка */}
                <div></div>
              </div>
            </div>

            {/* нижня смуга з посиланнями */}
            <div className="bg-blue-700 text-white text-sm">
              <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap gap-4">
                <Link href="/about" className="hover:underline">
                  A PROPOS DE NOUS
                </Link>
                <Link href="/contact" className="hover:underline">
                  CONTACT
                </Link>
                <Link href="/confidentialite" className="hover:underline">
                  CONFIDENTIALITÉ
                </Link>
              </div>
            </div>
            </footer>
          </div>
        </Providers>
      </body>
    </html>
  );
}
