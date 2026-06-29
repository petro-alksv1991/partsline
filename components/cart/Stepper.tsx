const STEPS = [
  "Contenu du panier",
  "Mode de livraison",
  "Informations client",
  "Paiement",
] as const;

export function Stepper({ step }: { step: 1 | 2 | 3 | 4 }) {
  const cls = (n: number) =>
    [
      "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs sm:text-sm whitespace-nowrap",
      step === n ? "bg-black text-white" : "bg-gray-100 text-gray-700",
    ].join(" ");

  return (
    <div className="mb-6">
      {/* Mobile: compact progress */}
      <div className="sm:hidden">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium text-gray-900">
            {step} / {STEPS.length} — {STEPS[step - 1]}
          </span>
          <span className="text-xs text-gray-400">
            Étape {step} sur {STEPS.length}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
          <div
            className="h-full rounded-full bg-black transition-all duration-300"
            style={{ width: `${(step / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Desktop: full step list */}
      <div className="hidden sm:flex flex-wrap items-center gap-2">
        <div className={cls(1)}>1 — Contenu du panier</div>
        <span className="text-gray-400 text-sm">→</span>
        <div className={cls(2)}>2 — Mode de livraison</div>
        <span className="text-gray-400 text-sm">→</span>
        <div className={cls(3)}>3 — Informations client</div>
        <span className="text-gray-400 text-sm">→</span>
        <div className={cls(4)}>4 — Paiement</div>
      </div>
    </div>
  );
}
