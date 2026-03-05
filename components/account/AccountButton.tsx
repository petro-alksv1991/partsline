'use client';
import Link from 'next/link';

export default function AccountSidebar() {
  return (
    <aside className="space-y-6">
      <nav>
        <h3 className="text-sm font-semibold mb-2">Commandes et services</h3>
        <ul className="space-y-2">
          <li><Link className="text-blue-600" href="/account/orders">Commandes</Link></li>
        </ul>
      </nav>

      <nav>
        <h3 className="text-sm font-semibold mb-2">Mes données</h3>
        <ul className="space-y-2">
          <li><Link className="text-blue-600" href="/account/address">Adresse</Link></li>
          <li><Link className="text-blue-600" href="/account/vehicles">Mes véhicules</Link></li>
          <li><Link className="text-blue-600" href="/account/password">Modifier le mot de passe</Link></li>
        </ul>
      </nav>
    </aside>
  );
}