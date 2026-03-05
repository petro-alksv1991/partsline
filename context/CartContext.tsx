'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export type CartItem = {
  id: string | number;
  title: string;
  price: number;
  image?: string;
  qty: number;
  description?: string,
  productQuantity: number
};

type CartState = {
  items: CartItem[];
  count: number;
  total: number;
  addItem: (item: Omit<CartItem, 'qty'>, qty?: number) => void;
  increment: (id: CartItem['id']) => void;
  decrement: (id: CartItem['id']) => void;
  remove: (id: CartItem['id']) => void;
  clear: () => void;
};

const CartCtx = createContext<CartState | null>(null);
const STORAGE_KEY = 'cart:v1';

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>([]);
  const hydrated = useRef(false);

  // 1) Гідратація з localStorage
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartItem[];
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {}
  }, []);

  // 2) Персист у localStorage
  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {}
  }, [items]);

  // 3) Синхронізація між вкладками
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const next = JSON.parse(e.newValue) as CartItem[];
          setItems(next);
        } catch {}
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const addItem: CartState['addItem'] = (p, qty = 1) => {
    setItems(prev => {
      const idx = prev.findIndex(it => String(it.id) === String(p.id));
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + qty };
        return next;
      }
      return [...prev, { ...p, qty }];
    });
  };

  const increment: CartState['increment'] = (id) =>
    setItems(prev => prev.map(it => String(it.id) === String(id) ? { ...it, qty: it.qty + 1 } : it));

  const decrement: CartState['decrement'] = (id) =>
    setItems(prev => prev.flatMap(it => {
      if (String(it.id) !== String(id)) return [it];
      const q = it.qty - 1;
      return q > 0 ? [{ ...it, qty: q }] : [];
    }));

  const remove: CartState['remove'] = (id) =>
    setItems(prev => prev.filter(it => String(it.id) !== String(id)));

  const clear = () => setItems([]);

  const { count, total } = useMemo(() => {
    const count = items.reduce((a, i) => a + i.qty, 0);
    const total = items.reduce((a, i) => a + i.qty * (Number(i.price) || 0), 0);
  
    return { count, total };
  }, [items]);

  const value = useMemo<CartState>(
    () => ({ items, count, total, addItem, increment, decrement, remove, clear }),
    [items, count, total]
  );

  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
};

export const useCart = () => {
  const v = useContext(CartCtx);
  if (!v) throw new Error('useCart must be used within CartProvider');
  return v;
};