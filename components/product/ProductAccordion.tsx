"use client";

import type { ReactNode } from "react";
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

const COMPATIBILITY_INFO =
  "La compatibilité d'une pièce avec votre véhicule ne peut être confirmée qu'à l'aide de sa référence OE (numéro d'origine constructeur). Les caractéristiques indiquées sur la fiche produit sont fournies à titre informatif et ne garantissent pas une compatibilité exacte. Avant toute commande, nous vous invitons à comparer la référence OE proposée avec celle de votre pièce d'origine.";

export default function ProductAccordion({
  description,
  crossCode,
}: {
  description: string | null | undefined;
  crossCode: string | null | undefined;
}) {
  const specRows = description ? parseDescriptionRows(description) : [];
  const crossCodes = normalizeCrossCodes(crossCode);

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

      <Accordion className="gap-3">
        <AccordionItem value="vehicules" className={itemClass}>
          <AccordionTrigger className={triggerClass}>
            <AccordionLabel icon={Car}>Véhicules compatibles</AccordionLabel>
          </AccordionTrigger>
          <AccordionContent className="px-4 pb-3" />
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
          <AccordionContent className="px-0 pb-0">
            {crossCodes.length > 0 ? (
              <SpecTable
                rows={crossCodes.map((item) => ({
                  label: item.name,
                  value: item.code,
                }))}
              />
            ) : null}
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="equivalentes" className={itemClass}>
          <AccordionTrigger className={triggerClass}>
            <AccordionLabel icon={RefreshCw}>
              Références équivalentes
            </AccordionLabel>
          </AccordionTrigger>
          <AccordionContent className="px-4 pb-3" />
        </AccordionItem>
      </Accordion>
    </div>
  );
}
