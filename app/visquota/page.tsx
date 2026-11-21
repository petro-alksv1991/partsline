// Публічний endpoint /visquota — залишок квоти VIS + історія плаки + вплив економайзера. БЕЗ логіну.
// Читає VisQuotaSnapshot та VehicleIdentifier (type = PLATE) напряму (без токена/сесії).
// ⚠ RGPD: плаки показані В ЧИСТОМУ вигляді на публічній сторінці — свідомий вибір власника.
// Значення квоти НЕ реального часу (lastClickCount останнього справжнього виклику VIS).

import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const VIS_TOTAL = 2500; // повний обсяг кліків VIS (див. README §9)

function staleness(since: Date): string {
  const min = Math.floor((Date.now() - since.getTime()) / 60_000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.floor(h / 24)} j`;
}

interface Data {
  remaining: number | null;
  updatedAt: Date | null;
  plates: number;          // distinct plaques = ≈ appels VIS réels
  totalLookups: number;    // consultations totales (hits + 1er appel)
  saved: number;           // crédits économisés par le cache
  rows: Array<{ plate: string; mfrName: string; carName: string; kTypeNumber: number; lookups: number; createdAt: Date }>;
}

// Lecture défensive : si la table/colonne manque (migration non appliquée) → dégrade sans crash.
async function load(): Promise<{ data: Data | null; error: string | null }> {
  try {
    const snap = await prisma.visQuotaSnapshot.findUnique({ where: { id: 1 } });
    const where = { type: "PLATE" } as const;
    const agg  = await prisma.vehicleIdentifier.aggregate({ where, _count: { _all: true }, _sum: { lookups: true } });
    const rows = (await prisma.vehicleIdentifier.findMany({
      where,
      orderBy: [{ lookups: "desc" }, { createdAt: "desc" }],
      take: 500,
      select: { value: true, mfrName: true, carName: true, kTypeNumber: true, lookups: true, createdAt: true },
    })).map(({ value, ...rest }) => ({ plate: value, ...rest }));
    const plates = agg._count._all;
    const totalLookups = agg._sum.lookups ?? 0;
    return {
      data: {
        remaining: snap?.remaining ?? null,
        updatedAt: snap?.updatedAt ?? null,
        plates,
        totalLookups,
        saved: Math.max(0, totalLookups - plates),
        rows,
      },
      error: null,
    };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : String(e) };
  }
}

export default async function VisQuotaPublicPage() {
  const { data, error } = await load();

  const remaining = data?.remaining ?? null;
  const pct = remaining != null ? Math.round((remaining / VIS_TOTAL) * 100) : null;
  const barColor = pct == null ? "bg-gray-300" : pct > 10 ? "bg-[#FF6B00]" : "bg-red-500";
  const econPct = data && data.totalLookups > 0 ? Math.round((data.saved / data.totalLookups) * 100) : 0;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center p-6">
      <div className="w-full max-w-5xl mt-10 space-y-6">
        <div>
          <h1 className="text-xl font-bold mb-1">Quota VIS</h1>
          <p className="text-sm text-gray-500">Crédits restants de décodage plaque / VIN (TecAlliance VIS).</p>
        </div>

        {error && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
            Données indisponibles : {error}
          </div>
        )}

        {/* ── Bloc quota ── */}
        {remaining == null ? (
          <div className="rounded-xl border bg-white p-6 text-gray-600">
            Aucun appel VIS <b>réel</b> encore enregistré. La valeur apparaîtra après la première
            résolution de plaque non mise en cache (mode <code>VIS_MOCK=false</code>).
          </div>
        ) : (
          <div className="rounded-xl border bg-white p-6 space-y-4 shadow-sm">
            <div className="flex items-baseline justify-between">
              <span className="text-4xl font-bold tabular-nums">{remaining}</span>
              <span className="text-sm text-gray-500">/ {VIS_TOTAL} restants ({pct}%)</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-gray-100">
              <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm text-gray-600">
              <div>Utilisés : <b className="tabular-nums">{VIS_TOTAL - remaining}</b></div>
              <div className="text-right">Mis à jour : <b>{data?.updatedAt ? staleness(data.updatedAt) : "—"}</b></div>
            </div>
            <p className="text-xs text-gray-400 border-t pt-3">
              Valeur <b>NON temps-réel</b> : solde connu au dernier vrai appel VIS du site (résolution
              plaque non cachée){data?.updatedAt ? ` — ${data.updatedAt.toLocaleString("fr-FR")}` : ""}.
            </p>
          </div>
        )}

        {/* ── Bloc impact de l'économiseur (cache plaques) ── */}
        {data && (
          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <h2 className="font-semibold mb-1">Impact de l'économiseur VIS</h2>
            <p className="text-xs text-gray-400 mb-4">
              Chaque plaque n'appelle VIS qu'<b>une fois</b> (1er décodage) ; les consultations
              suivantes sont servies par le cache → crédits économisés.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
              <Stat label="Plaques enregistrées" value={data.plates} hint="≈ appels VIS réels" />
              <Stat label="Consultations totales" value={data.totalLookups} />
              <Stat label="Crédits économisés" value={data.saved} accent="text-[#FF6B00]" />
              <Stat label="Taux d'économie" value={`${econPct}%`} accent="text-[#FF6B00]" />
            </div>
          </div>
        )}

        {/* ── Bloc historique des plaques ── */}
        {data && data.rows.length > 0 && (
          <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h2 className="font-semibold">Historique des plaques ({data.rows.length}{data.plates > data.rows.length ? ` sur ${data.plates}` : ""})</h2>
              <p className="text-xs text-gray-400">Triées par nombre de consultations (les plus fréquentes en tête).</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-500 text-left">
                  <tr>
                    <th className="px-4 py-2 font-medium">Plaque</th>
                    <th className="px-4 py-2 font-medium">Véhicule</th>
                    <th className="px-4 py-2 font-medium text-right">Consultations</th>
                    <th className="px-4 py-2 font-medium text-right">économisés</th>
                    <th className="px-4 py-2 font-medium">kType</th>
                    <th className="px-4 py-2 font-medium">1er décodage</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.plate} className="border-t">
                      <td className="px-4 py-2 font-mono font-semibold">{r.plate}</td>
                      <td className="px-4 py-2 text-gray-600">{[r.mfrName, r.carName].filter(Boolean).join(" ") || "—"}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{r.lookups}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-[#FF6B00]">{Math.max(0, r.lookups - 1)}</td>
                      <td className="px-4 py-2 text-gray-500 tabular-nums">{r.kTypeNumber}</td>
                      <td className="px-4 py-2 text-gray-500">{r.createdAt.toLocaleDateString("fr-FR")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, hint, accent }: { label: string; value: number | string; hint?: string; accent?: string }) {
  return (
    <div>
      <div className={`text-2xl font-bold tabular-nums ${accent ?? ""}`}>{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
      {hint && <div className="text-[10px] text-gray-400">{hint}</div>}
    </div>
  );
}
