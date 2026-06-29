export function Stepper({ step }: { step: 1 | 2 | 3 | 4 }) {
  const cls = (n: number) =>
    [
      "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs sm:text-sm whitespace-nowrap",
      step === n ? "bg-black text-white" : "bg-gray-100 text-gray-700",
    ].join(" ");

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <div className={cls(1)}>1 — Contenu du panier</div>
      <span className="text-gray-400 text-sm">→</span>
      <div className={cls(2)}>2 — Mode de livraison</div>
      <span className="text-gray-400 text-sm">→</span>
      <div className={cls(3)}>3 — Informations client</div>
      <span className="text-gray-400 text-sm">→</span>
      <div className={cls(4)}>4 — Paiement</div>
    </div>
  );
}
