"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useCart } from "@/context/CartContext";

// util to merge class names without extra deps
const cn = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join(" ");

// --- Ripple utilities (lightweight, no external libs) ---
let __rippleCSSInjected = false;
function ensureRippleCSS() {
  if (typeof document === "undefined" || __rippleCSSInjected) return;
  __rippleCSSInjected = true;
  const style = document.createElement("style");
  style.setAttribute("data-cart-ripple", "true");
  style.textContent = `
    @keyframes cart-ripple-kf {
      to { transform: scale(2.8); opacity: 0; }
    }
  `;
  document.head.appendChild(style);
}

function spawnRipple(e: React.PointerEvent<HTMLButtonElement>) {
  const btn = e.currentTarget;
  const rect = btn.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  const x = e.clientX - rect.left - size / 2;
  const y = e.clientY - rect.top - size / 2;

  const rip = document.createElement("span");
  rip.setAttribute("aria-hidden", "true");
  Object.assign(rip.style, {
    position: "absolute",
    left: `${x}px`,
    top: `${y}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "9999px",
    pointerEvents: "none",
    background: "rgba(255,255,255,.35)",
    transform: "scale(0)",
    opacity: "0.4",
    animation: "cart-ripple-kf 520ms ease-out forwards",
  } as CSSStyleDeclaration);

  // make sure container clips ripple
  if (getComputedStyle(btn).overflow !== "hidden") {
    (btn.style as CSSStyleDeclaration).overflow = "hidden";
  }
  btn.appendChild(rip);
  setTimeout(() => rip.remove(), 520);
}

type BtnProps = {
  product: {
    id?: string | number;
    title?: string;
    price: number;
    image?: string;
    // альтернативні джерела ідентифікатора
    productId?: string | number;
    sku?: string | number;
    slug?: string;
    code?: string | number;
    name?: string; // інколи заголовок лежить тут
    description?: string;
    quantity: number;
  };
  label?: string;
  className?: string;
  qty?: number; // примусова кількість (необовʼязково)
  qtySelector?: string; // CSS-селектор поля кількості (необовʼязково)
  variant?: "default" | "orange";
  icon?: ReactNode;
  iconOnly?: boolean;
};

type MiniToastProps = {
  message: string;
  onClose: () => void;
};

// Невеликий локальний тост без сторонніх бібліотек
function MiniToast({ message, onClose }: MiniToastProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const t = setTimeout(onClose, 1600);
    return () => clearTimeout(t);
  }, [onClose]);

  if (typeof window === "undefined") return null;

  const toast = (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        right: "16px",
        bottom: "16px",
        padding: "10px 14px",
        background: "rgba(0,0,0,.85)",
        color: "#fff",
        borderRadius: 8,
        fontSize: 14,
        boxShadow: "0 6px 18px rgba(0,0,0,.25)",
        zIndex: 9999,
        maxWidth: 360,
        lineHeight: 1.25,
      }}
    >
      {message}
    </div>
  );

  return mounted ? createPortal(toast, document.body) : null;
}

export default function AddToCartButton({
  product,
  label = "Ajouter au panier",
  className,
  qty,
  variant = "default",
  icon,
  iconOnly = false,
}: BtnProps) {
  const { addItem, items } = useCart();
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    ensureRippleCSS();
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    spawnRipple(e);
  };

  const handleAdd = (e?: React.MouseEvent<HTMLButtonElement>) => {
    if (!product) {
      console.warn("AddToCartButton: product is undefined");
      return;
    }
    const {
      id: givenId,
      productId,
      title,
      name,
      price,
      image,
      description,
      quantity,
    } = product ?? ({} as any);

    // 1) Якщо передали qty пропсом — беремо його
    let count = typeof qty === "number" && qty > 0 ? Math.floor(qty) : NaN;

    const qtyToAdd = Number.isFinite(count) && count > 0 ? count : 1;

    const derivedId = givenId ?? productId;

    const id = derivedId != null ? String(derivedId) : "";

    if (!id) {
      console.warn("AddToCartButton: product id is missing", product);
      return;
    }

    const safeTitle = (title ?? name ?? "Товар") as string;
    const numericPrice = Number(price) || 0;

    // миттєве оновлення кошика через контекст
    addItem(
      {
        id,
        title: safeTitle,
        price: numericPrice,
        image,
        description,
        productQuantity: quantity
      },
      qtyToAdd,
    );

    // сповістити інші компоненти (хедер тощо) + показати тост
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("cart:update"));
      window.dispatchEvent(
        new CustomEvent("cart:add", {
          detail: { title: safeTitle, qty: qtyToAdd },
        }),
      );
    }

    setToastMsg(`«${safeTitle}» ajouté au panier (${qtyToAdd} шт.)`);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        (navigator as any).vibrate(12);
      } catch {}
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={!product}
        onClick={(e) => handleAdd(e)}
        onPointerDown={handlePointerDown}
        aria-label={label}
        className={cn(
          "relative inline-flex items-center justify-center font-semibold text-white shrink-0 select-none overflow-hidden touch-manipulation disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-150",
          iconOnly
            ? variant === "orange"
              ? "size-10 rounded-lg border-0 bg-[#FF6B00] p-0 hover:bg-[#e86000] active:translate-y-px"
              : "size-10 rounded-lg border-2 border-red-700 bg-red-600 p-0 shadow-[0_2px_0_rgba(185,28,28,0.9)] hover:bg-red-700 active:translate-y-px"
            : cn(
                "gap-1.5 rounded-full text-sm",
                variant === "orange"
                  ? "h-8 border-0 bg-[#FF6B00] px-3 hover:bg-[#e86000] active:translate-y-px md:h-9 md:px-4"
                  : "h-8 border-2 border-red-700 bg-red-600 px-3 shadow-[0_2px_0_rgba(185,28,28,0.9)] hover:bg-red-700 hover:shadow-[0_1px_0_rgba(185,28,28,0.9)] active:translate-y-px md:px-4",
              ),
          className,
        )}
      >
        {icon}
        {!iconOnly && label}
      </button>
      {toastMsg && (
        <MiniToast message={toastMsg} onClose={() => setToastMsg(null)} />
      )}
    </>
  );
}
