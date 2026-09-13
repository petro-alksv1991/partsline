"use client";

import { useState } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type ProductImage = {
  url?: string | null;
};

const getGallery = (images: ProductImage[]) => {
  const urls: string[] = [];
  const imgs: ProductImage[] = Array.isArray(images) ? images : [];
  for (const im of imgs) {
    const u = im?.url ?? null;
    if (u) urls.push(String(u));
  }
  return Array.from(new Set(urls.filter(Boolean)));
};

export default function Gallery({
  images,
  title,
}: {
  images: ProductImage[];
  title: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const gallery = getGallery(images);
  const [active, setActive] = useState(0);
  const current = gallery[active] ?? gallery[0];

  const openOverView = (i: number) => {
    router.push(`${pathname}?photo=${i}`);
  };

  return (
    <div className="lg:col-span-5">
      <Card className="relative gap-3 overflow-hidden bg-background py-3">
        <CardContent className="px-4">
          {current ? (
            <button
              type="button"
              onClick={() => openOverView(active)}
              aria-label="Agrandir la photo"
              className="relative block h-65 w-full cursor-zoom-in md:h-95 lg:h-105"
            >
              <Image
                src={current}
                alt={title}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="object-contain transition-transform duration-200 hover:scale-[1.02]"
              />
            </button>
          ) : (
            <div className="flex h-65 items-center justify-center text-muted-foreground md:h-95 lg:h-105">
              Photo indisponible
            </div>
          )}
        </CardContent>

        {gallery.length > 1 && (
          <div className="relative flex items-center justify-center px-4 pb-2">
            <div className="flex max-w-[calc(100%-3rem)] flex-wrap justify-center gap-2">
              {gallery.slice(0, 12).map((u, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActive(i)}
                  onDoubleClick={() => openOverView(i)}
                  aria-label={`${title} aperçu ${i + 1}`}
                  aria-pressed={i === active}
                  className={cn(
                    "size-16 shrink-0 overflow-hidden rounded-lg bg-muted md:size-20",
                    i === active ? "ring-1 ring-foreground/20" : "ring-1 ring-transparent",
                  )}
                >
                  <Image
                    src={u}
                    alt={`${title} aperçu ${i + 1}`}
                    width={80}
                    height={80}
                    className="size-full object-contain"
                  />
                </button>
              ))}
            </div>
            <span className="absolute right-3 bottom-3 text-xs text-muted-foreground">
              {active + 1}/{gallery.length}
            </span>
          </div>
        )}
      </Card>
    </div>
  );
}
