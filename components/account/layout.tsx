import type { ReactNode } from 'react';
import Link from 'next/link';
import CartButton from '@/components/cart/CartButton';
import SignedInAs from '@/components/account/SignedInAs';

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="container mx-auto p-6">
      {/* Верхній рядок: "увійшов як" + кнопка кошика (звʼязок із кошиком) */}
      <div className="flex items-center justify-between mb-4">
        <SignedInAs />
        <CartButton />
      </div>

      <div className="grid grid-cols-12 gap-6">
        {/* Ліва колонка — меню */}
        <aside className="col-span-12 md:col-span-3 space-y-6">
          <nav>
            <h3 className="text-sm font-semibold mb-2">Commandes et services</h3>
            <ul className="space-y-2">
              <li><Link className="text-blue-600" href="/account/orders">Commandes</Link></li>
            </ul>
          </nav>

          <nav>
            <h3 className="text-sm font-semibold mb-2">Mes informations</h3>
            <ul className="space-y-2">
              <li><Link className="text-blue-600" href="/account/address">Adresse</Link></li>
              <li><Link className="text-blue-600" href="/account/vehicles">Mes véhicules</Link></li>
              <li><Link className="text-blue-600" href="/account/password">Modifier le mot de passe</Link></li>
            </ul>
          </nav>
        </aside>

        {/* Права — контент підсторінок */}
        <main className="col-span-12 md:col-span-9">
          {children}
        </main>
      </div>
    </div>
  );
}