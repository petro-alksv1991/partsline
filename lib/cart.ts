'use client';

// ===== Types =====
export type CartItem = {
  productId: string;
  name: string;
  price: number;
  image?: string;
  qty: number;
};

// ===== Constants =====
const STORAGE_KEY = 'cart';
export const VAT_RATE = 0.2; // 20% ПДВ

// ===== Helpers =====
function safeParse(raw: string | null): CartItem[] {
  try {
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const arr = Array.isArray(parsed) ? parsed : (parsed?.lines ?? []);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function read(): CartItem[] {
  if (typeof window === 'undefined') return [];
  return safeParse(localStorage.getItem(STORAGE_KEY));
}

function write(items: CartItem[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  // Подією сповіщаємо всі віджети (бейдж, лінк кошика тощо)
  window.dispatchEvent(new Event('cart:changed'));
}

// Гроші у форматі UAH, напр. "₴1 234"
export function formatUAH(value: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'UAH',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

// ===== Public API: читання =====
export function getCart(): CartItem[] {
  return read();
}

export function getCount(): number {
  return read().reduce((n, l) => n + (Number(l.qty) || 0), 0);
}

export function clearCart() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event('cart:changed'));
}

// ===== Public API: зміни =====
export function addToCart(item: {
  id: any,
  slug?:any,
  productId: any;
  name: string;
  price: number | string;
  image?: string;
  qty?: number | string;
  title?:any;
  description?: string
}) {
  if (typeof window === 'undefined') return;

  // Нормалізація
  const productId = String(item.productId);
  const qty = Math.max(1, Number(item.qty ?? 1) || 1);
  const price = Number(item.price) || 0;
  const name = String(item.name || '');

  const items = read();
  const i = items.findIndex((l) => String(l.productId) === productId);

  if (i >= 0) {
    items[i].qty += qty;
  } else {
    items.push({
      productId,
      name,
      price,
      image: item.image,
      qty,
    });
  }

  write(items);
  window.dispatchEvent(
    new CustomEvent('cart:toast', { detail: { message: `${name} додано в кошик` } }),
  );
}

export function updateQty(productId: string | number, qty: number | string) {
  if (typeof window === 'undefined') return;
  const items = read();
  const id = String(productId);
  const i = items.findIndex((l) => String(l.productId) === id);
  if (i < 0) return;

  const n = Math.max(0, Number(qty) || 0);
  if (n <= 0) {
    items.splice(i, 1);
  } else {
    items[i].qty = n;
  }
  write(items);
}

export function removeItem(productId: string | number) {
  updateQty(productId, 0);
}

// ===== Підсумки =====
export function calcSubtotal(items?: CartItem[]): number {
  const arr = items ?? read();
  return arr.reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.qty) || 0), 0);
}

export function calcVat(subtotal?: number): number {
  const base = typeof subtotal === 'number' ? subtotal : calcSubtotal();
  return base * VAT_RATE;
}

export function calcTotal(items?: CartItem[]): number {
  const sub = calcSubtotal(items);
  return sub + calcVat(sub);
}
