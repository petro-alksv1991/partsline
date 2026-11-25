"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { cn } from "@/lib/utils";

const BANNERS = [
  {
    src: "/images/banners/baner_1.jpg",
    alt: "Promotion Partsline 1",
    width: 1280,
    height: 720,
  },
  {
    src: "/images/banners/baner_2.jpeg",
    alt: "Promotion Partsline 2",
    width: 1536,
    height: 768,
  },
  {
    src: "/images/banners/baner_3.jpeg",
    alt: "Promotion Partsline 3",
    width: 1533,
    height: 760,
  },
  {
    src: "/images/banners/baner_4.jpg",
    alt: "Promotion Partsline 3",
    width: 1983,
    height: 793,
  },
] as const;

const AUTOPLAY_INTERVAL_MS = 10_000;

export function BannerCarousel() {
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (!api) return;

    const onSelect = () => {
      setCurrent(api.selectedScrollSnap());
    };

    onSelect();
    api.on("select", onSelect);
    api.on("reInit", onSelect);

    return () => {
      api.off("select", onSelect);
      api.off("reInit", onSelect);
    };
  }, [api]);

  useEffect(() => {
    if (!api) return;

    const interval = setInterval(() => {
      api.scrollNext();
    }, AUTOPLAY_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [api]);

  return (
    <section
      aria-label="Promotions"
      className="mx-auto max-w-7xl px-0 pt-2 sm:px-4 sm:pt-4 lg:pt-6"
    >
      <Carousel
        setApi={setApi}
        opts={{ loop: true }}
        className="aspect-2/1 w-full overflow-hidden rounded-none sm:rounded-xl lg:aspect-auto lg:h-[500px] lg:rounded-2xl"
      >
        <CarouselContent className="ml-0 h-full">
          {BANNERS.map((banner, index) => (
            <CarouselItem key={banner.src} className="h-full pl-0">
              <Image
                src={banner.src}
                alt={banner.alt}
                width={banner.width}
                height={banner.height}
                priority={index === 0}
                sizes="100vw"
                className="h-full w-full object-fill lg:h-[500px]"
              />
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>

      <div
        className="mt-3 flex items-center justify-center gap-2"
        role="tablist"
        aria-label="Banner slides"
      >
        {BANNERS.map((banner, index) => (
          <button
            key={banner.src}
            type="button"
            role="tab"
            aria-label={`Slide ${index + 1}`}
            aria-selected={current === index}
            onClick={() => api?.scrollTo(index)}
            className={cn(
              "size-2.5 rounded-full transition-colors",
              current === index
                ? "bg-orange-600"
                : "bg-gray-300 hover:bg-gray-400"
            )}
          />
        ))}
      </div>
    </section>
  );
}
