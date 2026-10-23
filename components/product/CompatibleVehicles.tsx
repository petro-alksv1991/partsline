"use client";

import { useEffect, useState } from "react";
import type { CompatibleBrands } from "@/lib/product-vehicles-types";

const EMPTY_MESSAGE = "Aucun véhicule compatible trouvé pour cette référence.";
const LOAD_ERROR = "Impossible de charger les véhicules compatibles.";

function Note({ children }: { children: string }) {
  return (
    <p className="border-t px-4 py-3 text-sm text-muted-foreground">{children}</p>
  );
}

const brandsMemory = new Map<string, string[]>();

function brandsKey(sku: string, code: string, brand: string) {
  return `${sku}|${code}|${brand}`;
}

export default function CompatibleVehicles({
  sku,
  code,
  brand,
  active,
}: {
  sku: string | null;
  code: string | null;
  brand: string | null;
  active: boolean;
}) {
  const lookupKey = brand ? brandsKey(sku ?? "", code ?? "", brand) : "";
  const [brands, setBrands] = useState<string[] | null>(
    () => (lookupKey ? brandsMemory.get(lookupKey) ?? null : null),
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!active || !brand || brands || (!sku && !code)) return;
    const key = brandsKey(sku ?? "", code ?? "", brand);
    const cached = brandsMemory.get(key);
    if (cached) {
      setBrands(cached);
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams();
    if (sku) params.set("sku", sku);
    if (code) params.set("code", code);
    params.set("brand", brand);

    fetch(`/api/product/vehicles?${params.toString()}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const data = (await response.json()) as CompatibleBrands & { ok?: boolean };
        if (!response.ok || !data.ok || !Array.isArray(data.brands)) return null;
        return data.brands;
      })
      .then((result) => {
        if (result == null) {
          setFailed(true);
          return;
        }
        brandsMemory.set(key, result);
        setBrands(result);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setFailed(true);
      });

    return () => controller.abort();
  }, [active, brand, brands, code, sku]);

  if (!brands) {
    if (!active) return null;
    if (failed) return <Note>{LOAD_ERROR}</Note>;
    if (!brand || (!sku && !code)) return <Note>{EMPTY_MESSAGE}</Note>;
    return (
      <p className="border-t px-4 py-3 text-sm text-muted-foreground">Chargement…</p>
    );
  }
  if (brands.length === 0) return <Note>{EMPTY_MESSAGE}</Note>;

  return (
    <ul className="flex flex-col divide-y border-t">
      {brands.map((name) => (
        <li key={name} className="px-4 py-2.5 text-sm">
          {name}
        </li>
      ))}
    </ul>
  );
}
