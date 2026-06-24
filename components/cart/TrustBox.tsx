export function TrustBox() {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
      <h3 className="text-sm font-semibold text-amber-900 sm:text-base">
        Achats fiables
      </h3>
      <div className="mt-3 space-y-4 text-xs text-amber-900/90 sm:text-sm">
        <div className="flex gap-3">
          <svg
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:h-5 sm:w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 13h13V6H3v7Z" />
            <path d="M16 13h3l3 3v-6h-6v3Z" />
            <circle cx="7.5" cy="17.5" r="2" />
            <circle cx="18.5" cy="17.5" r="2" />
          </svg>
          <div>
            <p className="font-medium">Livraison rapide</p>
            <p className="mt-0.5">
              Nos entrepôts fonctionnent 24&nbsp;h sur 24, 7&nbsp;j sur 7 —
              expédition possible dans les 8&nbsp;h suivant la commande.
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <svg
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:h-5 sm:w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 12a9 9 0 1 0 9-9" />
            <path d="M3 3v6h6" />
          </svg>
          <div>
            <p className="font-medium">Retours des articles</p>
            <p className="mt-0.5">
              Retour possible dans les 30&nbsp;jours sans justification.
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <svg
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:h-5 sm:w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <div>
            <p className="font-medium">Sans défauts</p>
            <p className="mt-0.5">
              Les produits que nous vous livrons sont exempts de défauts.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
