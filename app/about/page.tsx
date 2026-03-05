// app/about/page.tsx — About page content (replaces mistaken search code)
import Link from 'next/link';

export const metadata = {
  title: 'Qui Sommes Nous | PARTSLINE',
};

export default function AboutPage() {
  return (
    <main className="max-w-4xl mx-auto px-4 py-8">
      <nav className="mb-6 text-sm text-gray-500">
        <Link href="/" className="hover:underline">Accueil</Link> / <span>Qui Sommes Nous</span>
      </nav>

      <h1 className="text-3xl font-bold mb-4">Qui Sommes Nous</h1>

      <p className="mb-4">🚘 <strong>PARTSLINE</strong> – Pièces détachées de qualité et entretien professionnel pour votre voiture.</p>
      <p className="mb-4"><strong>Magasin et entrepôt de pièces automobiles</strong> : la garantie d'un avenir serein. Notre entrepôt compte plus de 35&nbsp;000 références.</p>
      <p className="mb-4">
        Notre boutique en ligne propose un large choix de pièces automobiles de fabricants renommés. Vous y trouverez tout le nécessaire
        pour l'entretien et la réparation de votre véhicule : moteur, transmission, marchepieds, freins, électricité et plus encore.
        Nous collaborons avec les plus grands fabricants afin de garantir des produits de haute qualité.
      </p>

      <h2 className="text-xl font-semibold mt-8 mb-3">Un catalogue régulièrement mis à jour</h2>
      <p className="mb-4">
        Notre catalogue couvre de nombreuses marques et modèles, et s’enrichit en permanence.
        Descriptions détaillées et spécifications techniques vous aident à faire un choix éclairé.
      </p>

      <h2 className="text-xl font-semibold mt-8 mb-3">Pourquoi acheter des pièces en ligne&nbsp;?</h2>
      <p className="mb-4">
        Nous respectons votre budget : promotions, offres spéciales et réductions régulières.
        La recherche est simple : utilisez la barre de recherche, contactez un conseiller
        ou choisissez par marque de véhicule.
      </p>

      <div className="mt-10">
        <Link href="/" className="inline-flex items-center rounded-xl border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50">
          ← Retour à l’accueil
        </Link>
      </div>
    </main>
  );
}