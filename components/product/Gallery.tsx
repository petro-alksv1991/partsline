"use client";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

const getGallery = (images: any[]) => {
  const urls: string[] = [];
  const imgs: any[] = Array.isArray(images) ? images : [];
  for (const im of imgs) {
    const u = im?.url ?? null;
    if (u) urls.push(String(u));
  }
  return Array.from(new Set(urls.filter(Boolean)));
};

export default function Gallery({ images, title }) {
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
      <div className="relative rounded-xl bg-white">
        {current ? (
          <button
            type="button"
            onClick={() => openOverView(active)}
            className="block w-full"
          >
            <img
              src={current}
              alt={title}
              className="mx-auto max-h-[280px] w-auto object-contain cursor-zoom-in transition-transform duration-200 hover:scale-[1.02] md:max-h-[420px]"
            />
          </button>
        ) : (
          <div className="flex min-h-[160px] items-center justify-center text-muted-foreground">
            Photo indisponible
          </div>
        )}
        {gallery.length > 1 && (
          <span className="absolute right-3 bottom-3 rounded-md bg-background/90 px-2 py-0.5 text-xs text-muted-foreground ring-1 ring-foreground/10">
            {active + 1}/{gallery.length}
          </span>
        )}
      </div>

      {gallery.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto md:flex-wrap">
          {gallery.slice(0, 12).map((u, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActive(i)}
              onDoubleClick={() => openOverView(i)}
              className={cn(
                "size-16 shrink-0 overflow-hidden rounded-lg border bg-white md:size-20",
                i === active ? "border-foreground" : "border-border",
              )}
            >
              <img
                src={u}
                alt={`${title} aperçu ${i + 1}`}
                className="size-full object-contain"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
