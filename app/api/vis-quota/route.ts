// GET /api/vis-quota — останній відомий залишок квоти VIS (НЕ реального часу).
// Захищено секретним токеном (VIS_QUOTA_TOKEN). Значення = lastClickCount останнього
// реального виклику VIS, збережене в VisQuotaSnapshot (оновлюється usage'ом сайту, не цим endpoint).

import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';

// Порівняння токенів за СТАЛИЙ час (анти-timing-attack). SHA-256 обох → завжди 32 байти:
// без витоку довжини й без винятку на різній довжині буферів.
function tokenMatches(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function humanStaleness(since: Date): string {
  const ms  = Date.now() - since.getTime();
  const min = Math.floor(ms / 60_000);
  if (min < 1)  return "à l'instant";
  if (min < 60) return `il y a ${min} minute(s)`;
  const h = Math.floor(min / 60);
  if (h < 24)   return `il y a ${h} heure(s)`;
  return `il y a ${Math.floor(h / 24)} jour(s)`;
}

export async function GET(req: Request) {
  const token    = new URL(req.url).searchParams.get('token') ?? req.headers.get('x-quota-token');
  const expected = process.env.VIS_QUOTA_TOKEN;

  // 404 (et non 401) si token absent/invalide ou endpoint non configuré :
  // ne révèle pas l'existence de l'endpoint à qui n'a pas le secret.
  if (!expected || !token || !tokenMatches(token, expected)) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }

  const snap = await prisma.visQuotaSnapshot.findUnique({ where: { id: 1 } });
  if (!snap) {
    return NextResponse.json(
      { ok: false, error: 'Aucun vrai appel VIS encore enregistré' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return NextResponse.json(
    {
      remaining:     snap.remaining,
      lastUpdatedAt: snap.updatedAt.toISOString(),
      staleness:     humanStaleness(snap.updatedAt),
      note: "Valeur NON temps-réel : c'est le solde connu au dernier vrai appel VIS du site " +
            "(résolution plaque non cachée). Peut dater de quelques minutes à plusieurs jours " +
            "selon l'activité et le cache.",
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
