import type { Metadata } from "next";
import BreadCrumbs from "@/components/common/BreadCrumbs";

export const metadata: Metadata = {
  title: "Livraison | PARTSLINE — Frais et délais de livraison en Europe",
  description:
    "Informations livraison PARTSLINE : expédition DHL, UPS, Raben. Délais 2-4 jours ouvrables. Livraison vers la France, Allemagne, Belgique, Italie, Espagne et toute l'UE.",
  openGraph: {
    title: "Livraison | PARTSLINE — Frais et délais",
    description:
      "Expédition DHL, UPS, Raben vers la France et toute l'Europe. Délais 2-6 jours ouvrables.",
    url: "https://partsline.net/livraison",
    siteName: "PARTSLINE",
    locale: "fr_FR",
    type: "website",
  },
};

export default function LivraisonPage() {
  return (
    <main className="max-w-4xl mx-auto p-6">

      <BreadCrumbs>
        / <span>Informations Livraison</span>
      </BreadCrumbs>

      <h1 className="text-3xl font-bold mb-4 mt-6">INFORMATIONS SUR LA LIVRAISON</h1>

      <p className="mb-2">Nous expédions par défaut avec DHL, UPS ou Raben.</p>
      <p className="mb-6">DHL • UPS • Raben</p>

      <h2 className="text-xl font-semibold mt-6 mb-3">France</h2>
      <p className="mb-4">
        Pour les envois en France métropolitaine, nous appliquons un tarif forfaitaire de <strong>12.00 €</strong> par
        commande. La livraison n'est pas possible aux départements français d'outre-mer. Il n'est pas possible de
        récupérer les produits en personne.
      </p>

      <h2 className="text-xl font-semibold mt-6 mb-3">Les frais de port à l’étranger</h2>
      <pre className="bg-gray-50 p-4 rounded border text-sm overflow-auto">
        Allemagne  6,50€
        Autriche  9,50€
        Belgique  11,90€
        Bulgarie  21,95€
        Chypre  21,95€
        Croatie  21,95€
        Danemark  16,95€
        Espagne*  17,85€
        Finlande  14,90€
        Grèce*  21,95€
        Hongrie  21,95€
        Irlande  21,95€
        Italie  11,90€
        Lettonie  21,95€
        Lituanie  21,95€
        Luxembourg  12,95€
        Malte  21,95€
        Pays-Bas  11,90€
        Portugal*  17,50€
        République tchèque  21,95€
        Roumanie  21,95€
        Slovaquie  21,95€
        Slovénie  21,95€
        Suède  17,85€
        * pas de livraison possible aux îles Canaries, aux îles grecques, aux îles portugaises et aux DROM
      </pre>

      <h2 className="text-xl font-semibold mt-6 mb-3">Livraison d'articles encombrants</h2>
      <p className="mb-4">
        Un supplément pour colis volumineux s'applique à chaque article encombrant acheté (indiqué sur la page du
        produit) et s'ajoute aux frais de livraison standard. Lors de la commande d’articles encombrants, indiquez votre
        numéro de téléphone.
      </p>

      <h2 className="text-xl font-semibold mt-6 mb-3">Délais de livraison</h2>
      <p className="mb-2">
        2–4 jours ouvrables en France (si en stock principal) ou 4–6 jours (si à commander dans un autre entrepôt).
        Dans des cas particuliers : 7–14 jours (indiqué sur la page produit concernée).
      </p>
      <p className="mb-2">Pour les autres pays de l'UE, ajouter 1–4 jours au délai français.</p>
      <p>Pas de livraison les samedis, dimanches et jours fériés.</p>
    </main>
  );
}