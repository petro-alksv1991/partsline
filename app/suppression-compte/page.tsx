// app/suppression-compte/page.tsx — публічна сторінка видалення акаунта.
// Посилання на неї вказується в Google Play (Data safety → Account deletion URL).
import BreadCrumbs from '@/components/common/BreadCrumbs';
import Link from 'next/link';
import DeleteAccountForm from './DeleteAccountForm';

export const metadata = {
  title: 'Suppression du compte | PARTSLINE',
  description: 'Supprimez votre compte PARTSLINE (site partsline.net et application mobile) et les données associées.',
  alternates: { canonical: 'https://partsline.net/suppression-compte' },
};

export default function DeleteAccountPage() {
  return (
    <main className="max-w-2xl mx-auto px-4 py-8">
      <BreadCrumbs>
        / <span>Suppression du compte</span>
      </BreadCrumbs>

      <h1 className="text-3xl font-bold mb-4 mt-6">Suppression du compte</h1>

      <p className="mb-4">
        Cette page permet de supprimer votre compte <strong>PARTSLINE</strong>, utilisé sur le site partsline.net et
        dans l&apos;application mobile PARTSLINE. Vous pouvez aussi le faire dans l&apos;application :
        <em> Mon compte → Supprimer mon compte</em>.
      </p>

      <h2 className="text-lg font-semibold mt-6 mb-2">Données supprimées immédiatement</h2>
      <ul className="list-disc pl-6 mb-4 space-y-1">
        <li>profil : e-mail, mot de passe, nom, téléphone, société et numéro de TVA ;</li>
        <li>adresses enregistrées et panier ;</li>
        <li>sessions de connexion et jetons de notification des appareils.</li>
      </ul>

      <h2 className="text-lg font-semibold mt-6 mb-2">Données conservées</h2>
      <p className="mb-6">
        Les commandes et factures sont conservées 10 ans, dissociées de votre compte, pour respecter nos obligations
        comptables. Les rendez-vous atelier et l&apos;historique d&apos;entretien du véhicule sont conservés 3 ans après la
        dernière intervention. Pour en demander l&apos;effacement anticipé, contactez-nous via la page{' '}
        <Link className="text-blue-600 underline" href="/contact">Contact</Link>. Détails dans notre{' '}
        <Link className="text-blue-600 underline" href="/confidentialite">politique de confidentialité</Link>.
      </p>

      <DeleteAccountForm />
    </main>
  );
}
