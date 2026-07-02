// Адмін-сторінка /admin/vis-quota — читабельний показ залишку квоти VIS.
// Читає VisQuotaSnapshot напряму (захищено сесією ADMIN — токен /api/vis-quota НЕ потрібен).
// Значення НЕ реального часу: це lastClickCount останнього СПРАВЖНЬОГО виклику VIS сайту
// (розшифровка плаки без кешу). Оновлюється usage'ом, не цією сторінкою.

import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const VIS_TOTAL = 2500; // повний обсяг кліків VIS (див. README §9)

// Людиночитана давність значення (UA).
function staleness(since: Date): string {
  const min = Math.floor((Date.now() - since.getTime()) / 60_000);
  if (min < 1) return "щойно";
  if (min < 60) return `${min} хв тому`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} год тому`;
  return `${Math.floor(h / 24)} дн тому`;
}

export default async function VisQuotaPage() {
  const session = await requireAdminSession();
  if (!session) redirect("/admin/login");

  const snap = await prisma.visQuotaSnapshot.findUnique({ where: { id: 1 } });

  const remaining = snap?.remaining ?? null;
  const used = remaining != null ? Math.max(0, VIS_TOTAL - remaining) : null;
  const pct = remaining != null ? Math.round((remaining / VIS_TOTAL) * 100) : null;
  // Колір за рівнем залишку: >30% зелений, >10% бурштиновий, інакше червоний.
  const barColor = pct == null ? "bg-gray-300" : pct > 30 ? "bg-green-500" : pct > 10 ? "bg-amber-500" : "bg-red-500";

  return (
    <div className="max-w-xl">
      <h1 className="text-xl font-bold mb-1">Quota VIS</h1>
      <p className="text-sm text-gray-500 mb-6">
        Залишок кредитів розшифровки плаки/VIN (TecAlliance VIS).
      </p>

      {remaining == null ? (
        <div className="rounded-xl border bg-white p-6 text-gray-600">
          Ще не зафіксовано жодного <b>реального</b> виклику VIS. Значення з'явиться після першої
          розшифровки плаки без кешу (у режимі <code>VIS_MOCK=false</code>).
        </div>
      ) : (
        <div className="rounded-xl border bg-white p-6 space-y-4">
          <div className="flex items-baseline justify-between">
            <span className="text-4xl font-bold tabular-nums">{remaining}</span>
            <span className="text-sm text-gray-500">/ {VIS_TOTAL} restants ({pct}%)</span>
          </div>

          <div className="h-3 w-full overflow-hidden rounded-full bg-gray-100">
            <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
          </div>

          <div className="grid grid-cols-2 gap-2 text-sm text-gray-600">
            <div>Utilisés : <b className="tabular-nums">{used}</b></div>
            <div className="text-right">Mis à jour : <b>{staleness(snap!.updatedAt)}</b></div>
          </div>

          <p className="text-xs text-gray-400 border-t pt-3">
            Valeur <b>NON temps-réel</b> : solde connu au dernier vrai appel VIS du site (résolution
            plaque non cachée). Dernière mise à jour : {snap!.updatedAt.toLocaleString("fr-FR")}.
          </p>
        </div>
      )}
    </div>
  );
}
