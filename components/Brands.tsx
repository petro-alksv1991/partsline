export const BRANDS = [
  { name: "FEBI BILSTEIN", src: "/brands/logo_615.webp" },
  { name: "BOSCH", src: "/brands/logo_624.webp" },
  { name: "ATE", src: "/brands/logo_628.webp" },
  { name: "MANN-FILTER", src: "/brands/logo_656.webp" },
  { name: "NGK", src: "/brands/logo_658.webp" },
  { name: "ELRING", src: "/brands/logo_796.webp" },
  { name: "MEYLE", src: "/brands/logo_1546.webp" },
  { name: "TRW", src: "/brands/logo_1547.webp" },
];

export default function Brands() {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold">
        Pièces détachées de grandes marques
      </h2>

      <ul className="mt-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-6 items-center">
        {BRANDS.map((b) => (
          <li key={b.name} className="flex items-center justify-center">
            <img
              src={b.src}
              alt={b.name}
              width={254}
              height={186}
              loading="lazy"
              className="h-[4.5rem] w-auto opacity-80 hover:opacity-100 transition"
              onError={(e) => {
                const el = e.currentTarget as HTMLImageElement;
                el.style.display = "none";
                const text = el.nextElementSibling as HTMLElement | null;
                if (text) text.classList.remove("sr-only");
              }}
            />
            <span className="sr-only text-sm font-medium text-gray-700">
              {b.name}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
