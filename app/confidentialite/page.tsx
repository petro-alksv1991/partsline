// app/confidentialite/page.tsx — Politique de confidentialité (site + application mobile).
import BreadCrumbs from '@/components/common/BreadCrumbs';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Politique de confidentialité | PARTSLINE',
  description:
    "Comment PARTSLINE collecte, utilise et protège vos données personnelles sur le site partsline.net et dans l'application mobile.",
  alternates: { canonical: 'https://partsline.net/confidentialite' },
};

const H2 = 'text-xl font-semibold mt-8 mb-3';
const P = 'mb-4';
const UL = 'list-disc pl-6 mb-4 space-y-1';

export default async function PrivacyPage() {
  const contact = await prisma.contactInfo.findFirst();
  const email = contact?.email || '';

  return (
    <main className="max-w-4xl mx-auto px-4 py-8">
      <BreadCrumbs>
        / <span>Politique de confidentialité</span>
      </BreadCrumbs>

      <h1 className="text-3xl font-bold mb-2 mt-6">Politique de confidentialité</h1>
      <p className="text-sm text-gray-500 mb-6">Dernière mise à jour : 22 décembre 2026</p>

      <p className={P}>
        Cette politique explique comment <strong>PARTSLINE</strong> traite vos données personnelles lorsque vous utilisez
        le site <strong>partsline.net</strong> et l&apos;application mobile <strong>PARTSLINE</strong> (Android et iOS).
        Elle est établie conformément au Règlement général sur la protection des données (RGPD) et à la loi
        « Informatique et Libertés ».
      </p>

      <h2 className={H2}>1. Responsable du traitement</h2>
      <p className={P}>
        PARTSLINE, 17 bis Rue Gay Lussac, 95500 Gonesse, France.
        {email && (
          <>
            {' '}Contact : <a className="text-blue-600 underline" href={`mailto:${email}`}>{email}</a>
          </>
        )}
        {contact?.phone && <> — Téléphone : {contact.phone}</>}
      </p>

      <h2 className={H2}>2. Données que nous collectons</h2>
      <ul className={UL}>
        <li><strong>Compte client</strong> : adresse e-mail, mot de passe (stocké sous forme chiffrée), nom, prénom, téléphone, et le cas échéant nom de société et numéro de TVA.</li>
        <li><strong>Commandes</strong> : produits achetés, montants, adresse de livraison, mode de livraison et de paiement, historique des commandes.</li>
        <li><strong>Paiement</strong> : les données de carte bancaire sont saisies et traitées directement par notre prestataire de paiement Stripe ; PARTSLINE n&apos;y a jamais accès et ne les conserve pas.</li>
        <li><strong>Véhicule</strong> : numéro d&apos;immatriculation, numéro VIN, marque et modèle, utilisés pour trouver les pièces compatibles et pour l&apos;historique d&apos;entretien de votre véhicule.</li>
        <li><strong>Rendez-vous atelier</strong> : prestation choisie, date et heure, nom et numéro de téléphone.</li>
        <li><strong>Messages</strong> : contenu des formulaires de contact et d&apos;avis.</li>
        <li><strong>Notifications</strong> (application mobile) : identifiant technique de l&apos;appareil pour les notifications push (jeton Firebase Cloud Messaging).</li>
      </ul>
      <p className={P}>
        L&apos;application ne collecte pas votre localisation, vos contacts, vos photos ni vos fichiers, et ne contient
        aucune publicité ni outil de suivi publicitaire.
      </p>

      <h2 className={H2}>3. Finalités et bases légales</h2>
      <ul className={UL}>
        <li>Gestion de votre compte, de vos commandes, des livraisons et des retours — <em>exécution du contrat</em>.</li>
        <li>Prise et suivi des rendez-vous atelier, rappels par SMS et notifications — <em>exécution du contrat</em>.</li>
        <li>Recherche de pièces compatibles avec votre véhicule — <em>exécution du contrat</em>.</li>
        <li>Réponse à vos demandes envoyées via le formulaire de contact — <em>intérêt légitime</em>.</li>
        <li>Facturation et obligations comptables — <em>obligation légale</em>.</li>
        <li>Sécurité du site et prévention de la fraude — <em>intérêt légitime</em>.</li>
      </ul>

      <h2 className={H2}>4. Destinataires et sous-traitants</h2>
      <p className={P}>
        Vos données ne sont jamais vendues. Elles sont accessibles au personnel de PARTSLINE et transmises uniquement aux
        prestataires nécessaires au service :
      </p>
      <ul className={UL}>
        <li>Stripe — paiement en ligne ;</li>
        <li>Google Firebase — envoi des notifications push ;</li>
        <li>prestataire d&apos;envoi d&apos;e-mails (Resend) et d&apos;envoi de SMS (SMSFactor) ;</li>
        <li>services d&apos;identification de véhicules (à partir du numéro d&apos;immatriculation ou du VIN) ;</li>
        <li>hébergement du site et stockage des images ;</li>
        <li>transporteurs, pour la livraison de vos commandes.</li>
      </ul>
      <p className={P}>
        Certains prestataires peuvent traiter des données en dehors de l&apos;Union européenne ; ces transferts sont
        encadrés par les clauses contractuelles types de la Commission européenne ou un mécanisme équivalent.
      </p>

      <h2 className={H2}>5. Durée de conservation</h2>
      <ul className={UL}>
        <li>Compte client : jusqu&apos;à sa suppression par vous, ou 3 ans après votre dernière activité.</li>
        <li>Commandes et factures : 10 ans (obligation légale comptable), même après la suppression du compte.</li>
        <li>Rendez-vous et historique d&apos;entretien du véhicule : 3 ans après la dernière intervention.</li>
        <li>Messages de contact : 1 an.</li>
      </ul>

      <h2 className={H2}>6. Suppression de votre compte</h2>
      <p className={P}>
        Vous pouvez supprimer votre compte à tout moment depuis l&apos;application (Mon compte → Supprimer mon compte)
        ou sur la page{' '}
        <Link className="text-blue-600 underline" href="/suppression-compte">Suppression du compte</Link>.
        Votre profil, vos adresses, votre panier, vos sessions et vos jetons de notification sont supprimés immédiatement.
        Les commandes sont conservées de façon dissociée de votre compte pendant la durée légale de conservation.
      </p>

      <h2 className={H2}>7. Vos droits</h2>
      <p className={P}>
        Vous disposez d&apos;un droit d&apos;accès, de rectification, d&apos;effacement, de limitation, d&apos;opposition et de
        portabilité de vos données. Pour les exercer, écrivez-nous
        {email ? <> à <a className="text-blue-600 underline" href={`mailto:${email}`}>{email}</a></> : ' via la page Contact'}.
        Vous pouvez également introduire une réclamation auprès de la CNIL (
        <a className="text-blue-600 underline" href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">www.cnil.fr</a>).
      </p>

      <h2 className={H2}>8. Sécurité</h2>
      <p className={P}>
        Les échanges sont chiffrés (HTTPS), les mots de passe sont stockés sous forme hachée et, dans l&apos;application,
        le jeton de connexion est conservé dans le stockage sécurisé de l&apos;appareil (Keychain / Keystore).
      </p>

      <h2 className={H2}>9. Cookies</h2>
      <p className={P}>
        Le site utilise uniquement des cookies techniques nécessaires à son fonctionnement (session de connexion, panier).
        Aucun cookie publicitaire n&apos;est déposé.
      </p>

      <h2 className={H2}>10. Mineurs</h2>
      <p className={P}>Nos services s&apos;adressent aux personnes majeures. Nous ne collectons pas sciemment de données concernant des mineurs.</p>

      <h2 className={H2}>11. Modifications</h2>
      <p className={P}>
        Nous pouvons mettre à jour cette politique. La date de dernière mise à jour figure en haut de cette page.
      </p>
    </main>
  );
}
