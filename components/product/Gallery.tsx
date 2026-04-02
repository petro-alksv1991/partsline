"use client";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";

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

  const openOverView = (i: number) => {
    router.push(`${pathname}?photo=${i}`);
  };
  return (
    <div className="md:col-span-5">
      <div className="rounded-xl">
        {gallery.length ? (
          <a onClick={() => openOverView(0)} className="block">
            <Image
              src={gallery[0]}
              alt={title}
              width={665}
              height={443}
              sizes="(max-width: 768px) 100vw, 45vw"
              priority
              className="mx-auto w-auto max-h-[380px] object-contain cursor-zoom-in transition-transform duration-200 hover:scale-[1.02]"
            />
          </a>
        ) : (
          <div className="flex min-h-[160px] items-center justify-center text-gray-400">
            Photo indisponible
          </div>
        )}
      </div>

      {gallery.length > 1 && (
        <div className="mt-3 grid grid-cols-5 gap-2">
          {gallery.slice(0, 12).map((u, i) => (
            <a
              key={i}
              onClick={() => openOverView(i)}
              className="block border rounded-lg overflow-hidden bg-white hover:opacity-90"
            >
              <Image
                src={u}
                alt={`${title} preview ${i + 1}`}
                width={128}
                height={64}
                sizes="(max-width: 768px) 20vw, 9vw"
                className="h-16 w-full object-cover"
              />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
