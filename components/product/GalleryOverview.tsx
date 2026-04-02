"use client";
import Image from "next/image";
import { useRouter, usePathname, useSearchParams } from "next/navigation";

const getGallery = (images: any[]) => {
  const urls: string[] = [];
  const imgs: any[] = Array.isArray(images) ? images : [];
  for (const im of imgs) {
    const u = im?.url ?? null;
    if (u) urls.push(String(u));
  }

  // унікалізуємо та чистимо
  return Array.from(new Set(urls.filter(Boolean)));
};

export default function GalleryOverview({ images, title }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const gallery = getGallery(images);

  const current = searchParams.get("photo");
  const index = current ? Number(current) : null;

  const handleClose = () => {
    router.back();
  };

  const onPrev = (i: number) => {
    const prev = (i - 1 + images.length) % images.length;
    router.replace(`${pathname}?photo=${prev}`);
  };

  const onNext = (i: number) => {
    const next = (i + 1) % images.length
    router.replace(`${pathname}?photo=${next}`);
  };

  return (
    <div>
      <style>{`
        .lb__overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,.75);
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 1;
          pointer-events: auto;
          transition: opacity .18s ease-out;
          z-index: 50;
          padding: 24px;
        }
        .lb__content {
          position: relative;
          max-width: 92vw;
          max-height: 88vh;
          background: #fff;
          border-radius: 12px;
          box-shadow: 0 12px 40px rgba(0,0,0,.35);
          overflow: hidden;
        }
        .lb__img {
          display: block;
          max-width: 92vw;
          max-height: 88vh;
          width: auto;
          height: auto;
          object-fit: contain;
          background: #fff;
        }
        .lb__close, .lb__prev, .lb__next {
          position: absolute;
          top: 50%;
          transform: translateY(-50%);
          width: 44px;
          height: 44px;
          display: grid;
          place-items: center;
          background: rgba(0,0,0,.6);
          color: #fff;
          text-decoration: none;
          border-radius: 9999px;
          font-size: 20px;
          line-height: 1;
        }
         .lb__close {
          cursor: pointer;
          top: 12px;
          right: 12px;
          transform: none;
          background: rgba(0,0,0,.7);
          font-size: 22px;
        }
        .lb__prev { left: 10px; cursor: pointer; }
        .lb__next { right: 10px; cursor: pointer; }
        @media (hover:hover) {
          .lb__close:hover, .lb__prev:hover, .lb__next:hover { background: rgba(0,0,0,.75); }
        }
      `}</style>

      {index !== null && gallery[index] && (
        <div className="lb__overlay" aria-modal="true" role="dialog">
          <a
            onClick={() => handleClose()}
            aria-label="Fermer"
            style={{ position: "absolute", inset: 0 }}
          />

          <div className="lb__content">
            <Image
              src={gallery[index]}
              alt={`${title} image ${index}`}
              width={1536}
              height={1024}
              sizes="92vw"
              quality={90}
              className="lb__img"
            />
            <a
              onClick={() => onPrev(index)}
              className="lb__prev"
              aria-label="Попереднє"
            >
              ‹
            </a>
            <a
              onClick={() => onNext(index)}
              className="lb__next"
              aria-label="Наступне"
            >
              ›
            </a>
            <a
              onClick={() => handleClose()}
              className="lb__close"
              aria-label="Fermer"
            >
              ×
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
