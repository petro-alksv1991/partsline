'use client';
import { applyGoogleTranslateFix } from '@/utils/common/apply-google-translate';
import { useEffect, useState } from 'react';

type OrderItem = {
  id: number;
  title: string;
  qty: number;
  price: string;
  image?: string | null;
  productDescription?: string | null;
  productSlug?: string | null;
};
type Order = {
  id: number;
  createdAt: string;
  status: string;
  totalGross: string;
  items: OrderItem[];
};

applyGoogleTranslateFix();

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<number, boolean>>({});

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/orders/my', { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || 'Помилка');
        setOrders(data?.orders || []);
      } catch (e: any) {
        setErr(e?.message || 'Server error');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return (
    <div className='container mx-auto p-6 flex h-full justify-center items-center'>
      <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
    </div>
  )

  if (err) return (
     <div className='container mx-auto p-6 flex h-full justify-center items-center'>
      <div className="text-red-600">Error</div>
    </div>
  )

  return (
   
    <div className="container mx-auto p-6">
        <h1 className="text-xl font-bold mb-2">Commandes</h1>
        <a href="/account" className="btn btn-neutral mb-4">← Retour</a>
      {!orders.length ? (
        <div>Aucune commande pour le moment.</div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => {
            const expanded = !!open[o.id];
            return (
              <div key={o.id} className="border rounded p-3">
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                  <div className="text-sm text-gray-600">
                    № {o.id} · {new Date(o.createdAt).toLocaleString('fr-FR')} · {o.status}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="font-semibold">Montant: {o.totalGross}</div>
                    <button
                      className="btn btn-neutral"
                      onClick={() => setOpen((s) => ({ ...s, [o.id]: !expanded }))}
                      aria-expanded={expanded}
                    >
                      {expanded ? 'Masquer' : 'Détails'}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-3 space-y-3">
                    {o.items.map((it) => (
                      <div key={it.id} className="border rounded p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-medium">
                              {it.title} × {it.qty}
                            </div>
                            {it.productDescription ? (
                              <p className="text-sm text-gray-600 mt-1" style={{display:'-webkit-box', WebkitLineClamp:4, WebkitBoxOrient:'vertical', overflow:'hidden'}}>
                                {it.productDescription}
                              </p>
                            ) : (
                              <p className="text-sm text-gray-400 mt-1">Description indisponible.</p>
                            )}
                            {it.productSlug && (
                              <a href={`/product/${it.productSlug}`} className="btn btn-primary mt-2 inline-block">
                                Aller au produit
                              </a>
                            )}
                          </div>
                          <div className="shrink-0 font-medium">{it.price}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div> 
  );
}