"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import CopySkuButton from "@/components/product/CopySkuButton";

const INITIAL_VISIBLE = 9;

export default function OeReferencesTable({
  items,
}: {
  items: { name: string; code: string }[];
}) {
  const [expanded, setExpanded] = useState(false);
  const remaining = Math.max(0, items.length - INITIAL_VISIBLE);
  const visible = expanded ? items : items.slice(0, INITIAL_VISIBLE);

  return (
    <div className="flex flex-col gap-3 border-t px-4 py-3">
      <div className="overflow-hidden rounded-lg border">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="border-0">
              <TableHead className="w-[45%] text-xs tracking-wide text-muted-foreground uppercase">
                Marque
              </TableHead>
              <TableHead className="text-xs tracking-wide text-muted-foreground uppercase">
                Référence
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((item, index) => (
              <TableRow
                key={`${item.name}-${item.code}-${index}`}
                className={cn("border-0", index % 2 === 1 && "bg-muted/50")}
              >
                <TableCell className="font-semibold uppercase">
                  {item.name}
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-between gap-2">
                    <span>{item.code}</span>
                    <CopySkuButton value={item.code} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {remaining > 0 && !expanded ? (
        <Button
          type="button"
          variant="outline"
          className="w-full rounded-full border-orange-500 text-orange-600 uppercase hover:bg-orange-50 hover:text-orange-600"
          onClick={() => setExpanded(true)}
        >
          Afficher {remaining === 1 ? "l'autre" : `les ${remaining} autres`}
        </Button>
      ) : null}
    </div>
  );
}
