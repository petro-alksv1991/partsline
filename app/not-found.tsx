import Link from "next/link";

export const metadata = {
  title: "404 — Page introuvable | PARTSLINE",
};

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
      <p className="text-7xl font-bold text-gray-900 mb-2">404</p>
      <h1 className="text-2xl font-semibold text-gray-700 mb-3">
        Page introuvable
      </h1>
      <p className="text-gray-500 max-w-md mb-8">
        La page que vous recherchez n&apos;existe pas ou a été déplacée.
      </p>
      <Link
        href="/"
        className="rounded-xl px-6 py-3 bg-black text-white text-sm font-medium hover:bg-gray-800 transition-colors"
      >
        Retour à l&apos;accueil
      </Link>
    </div>
  );
}
