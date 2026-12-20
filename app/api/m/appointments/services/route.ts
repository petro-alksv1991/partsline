import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { MAX_APPOINTMENT_SERVICE_TYPES } from '@/utils/common/service-type.utils';
import { errorMessage, fail, ok } from '@/lib/mobile/http';
import { mobileLocale, translationWhere, trName } from '@/lib/mobile/i18n';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Типи послуг для запису (як getServiceTypes), назви — мовою додатку. */
export async function GET(req: NextRequest) {
  try {
    const rows = await prisma.serviceType.findMany({
      select: {
        id: true,
        name: true,
        duration: true,
        fileUrl: true,
        translations: { ...translationWhere(mobileLocale(req)), select: { name: true } },
      },
      orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    });
    const services = rows.map(({ translations, ...s }) => ({ ...s, name: trName({ name: s.name, translations }) }));
    return ok({ services, max: MAX_APPOINTMENT_SERVICE_TYPES });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
