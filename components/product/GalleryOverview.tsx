"use client";
import { useRouter, usePathname, useSearchParams } from "next/navigation";

const getGallery = (images: any[]) => {
  const urls: string[] = [];
  const imgs: any[] = Array.isArray(images) ? images : [];
  for (const im of imgs) {
    if (typeof im === "string") {
      urls.push(im);
      continue;
    }
    const u = im?.url ?? null;
    if (u) urls.push(String(u));
  }

  return Array.from(new Set(urls.filter(Boolean)));
};

export default function GalleryOverview({
  images,
  title,
  galleryId,
}: {
  images: any[];
  title: string;
  galleryId?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const gallery = getGallery(images);

  const current = searchParams.get("photo");
  const activeGalleryId = searchParams.get("gid");
  const index = current ? Number(current) : null;
  const isActive = !galleryId || activeGalleryId === galleryId;

  const photoHref = (i: number) => {
    const gid = galleryId ? `&gid=${galleryId}` : "";
    return `${pathname}?photo=${i}${gid}`;
  };

  const handleClose = () => {
    router.back();
  };

  const onPrev = (i: number) => {
    const prev = (i - 1 + gallery.length) % gallery.length;
    router.replace(photoHref(prev));
  };

  const onNext = (i: number) => {
    const next = (i + 1) % gallery.length;
    router.replace(photoHref(next));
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

      {isActive && index !== null && gallery[index] && (
        <div className="lb__overlay" aria-modal="true" role="dialog">
          <a
            onClick={() => handleClose()}
            aria-label="Fermer"
            style={{ position: "absolute", inset: 0 }}
          />

          <div className="lb__content">
          <img
              src={gallery[index]}
              alt={`${title} image ${index}`}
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
