"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  FileText,
  Info,
  Car,
  ScrollText,
  RefreshCw,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import OeReferencesTable from "@/components/product/OeReferencesTable";
import CompatibleVehicles from "@/components/product/CompatibleVehicles";
import {
  normalizeCrossCodes,
  parseDescriptionRows,
} from "@/utils/pages/product.helper";

const itemClass = "overflow-hidden rounded-xl border";

const triggerClass = "rounded-none px-4 py-3 hover:no-underline";

function AccordionLabel({
  icon: Icon,
  children,
}: {
  icon: typeof FileText;
  children: ReactNode;
}) {
  return (
    <span className="flex items-center gap-2">
      <Icon />
      {children}
    </span>
  );
}

function SpecTable({
  rows,
}: {
  rows: { label: string; value: string }[];
}) {
  return (
    <div className="flex flex-col gap-3 border-t px-4 py-3">
      {rows.map((row, index) => (
        <div
          key={`${row.label}-${row.value}-${index}`}
          className="flex flex-col gap-0.5"
        >
          <div className="text-muted-foreground">{row.label}</div>
          <div className="leading-relaxed wrap-break-word">{row.value}</div>
        </div>
      ))}
    </div>
  );
}

export type SimilarProduct = {
  id: number;
  slug: string;
  title: string;
  sku: string | null;
  imageUrl: string | null;
  priceLabel: string;
};

const COMPATIBILITY_INFO =
  "La compatibilité d'une pièce avec votre véhicule ne peut être confirmée qu'à l'aide de sa référence OE (numéro d'origine constructeur). Les caractéristiques indiquées sur la fiche produit sont fournies à titre informatif et ne garantissent pas une compatibilité exacte. Avant toute commande, nous vous invitons à comparer la référence OE proposée avec celle de votre pièce d'origine.";

export default function ProductAccordion({
  description,
  crossCode,
  similarProducts,
  sku,
  code,
  brand,
}: {
  description: string | null | undefined;
  crossCode: string | null | undefined;
  similarProducts: SimilarProduct[];
  sku?: string | null;
  code?: string | null;
  brand?: string | null;
}) {
  const specRows = description ? parseDescriptionRows(description) : [];
  const crossCodes = normalizeCrossCodes(crossCode).filter(
    (item) => item.name && item.code,
  );
  const [openItems, setOpenItems] = useState<string[]>([]);

  return (
    <div className="flex flex-col gap-3">
      <Accordion defaultValue={["caracteristiques"]}>
        <AccordionItem value="caracteristiques" className={itemClass}>
          <AccordionTrigger className={triggerClass}>
            <AccordionLabel icon={FileText}>Caractéristiques</AccordionLabel>
          </AccordionTrigger>
          <AccordionContent className="px-0 pb-0">
            {specRows.length > 0 ? (
              <SpecTable rows={specRows} />
            ) : description ? (
              <p className="border-t px-4 py-3 whitespace-pre-wrap text-muted-foreground">
                {description}
              </p>
            ) : null}
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <Card size="sm" className="rounded-xl border py-3 shadow-none ring-1 ring-border">
        <CardHeader className="px-4">
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Info />
            Information sur la compatibilité
          </CardTitle>
          <CardDescription className="text-xs leading-relaxed">
            {COMPATIBILITY_INFO}
          </CardDescription>
        </CardHeader>
      </Card>

      <Accordion className="gap-3" onValueChange={setOpenItems}>
        <AccordionItem value="vehicules" className={itemClass}>
          <AccordionTrigger className={triggerClass}>
            <AccordionLabel icon={Car}>Véhicules compatibles</AccordionLabel>
          </AccordionTrigger>
          <AccordionContent className="px-0 pb-0">
            <CompatibleVehicles
              key={`${sku ?? ""}|${code ?? ""}|${brand ?? ""}`}
              sku={sku ?? null}
              code={code ?? null}
              brand={brand ?? null}
              active={openItems.includes("vehicules")}
            />
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="oe" className={itemClass}>
          <AccordionTrigger className={triggerClass}>
            <AccordionLabel icon={ScrollText}>
              Références OE
              {crossCodes.length > 0 ? (
                <span className="font-normal text-muted-foreground">
                  ({crossCodes.length})
                </span>
              ) : null}
            </AccordionLabel>
          </AccordionTrigger>
          <AccordionContent className="h-auto px-0 pb-0">
            {crossCodes.length > 0 ? (
              <OeReferencesTable items={crossCodes} />
            ) : null}
          </AccordionContent>
        </AccordionItem>

        {similarProducts.length > 0 ? (
          <AccordionItem value="equivalentes" className={itemClass}>
            <AccordionTrigger className={triggerClass}>
              <AccordionLabel icon={RefreshCw}>
                Références équivalentes
                <span className="font-normal text-muted-foreground">
                  ({similarProducts.length})
                </span>
              </AccordionLabel>
            </AccordionTrigger>
            <AccordionContent className="px-0 pb-0">
              <ul className="flex flex-col divide-y border-t">
                {similarProducts.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/product/${item.slug}`}
                      className="flex items-center gap-3 px-4 py-3 no-underline! hover:bg-muted/40"
                    >
                      <div className="relative size-14 shrink-0 overflow-hidden">
                        {item.imageUrl ? (
                          <Image
                            src={item.imageUrl}
                            alt={item.title}
                            fill
                            sizes="56px"
                            className="object-contain"
                          />
                        ) : null}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="line-clamp-2 text-sm font-medium leading-snug">
                          {item.title}
                        </span>
                        {item.sku ? (
                          <span className="truncate text-xs text-muted-foreground">
                            Réf. {item.sku}
                          </span>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-sm font-semibold">
                        {item.priceLabel}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        ) : null}
      </Accordion>
    </div>
  );
}
