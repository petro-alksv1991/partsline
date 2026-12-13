import { getServiceTypes } from '@/actions/appointment.action';
import { MAX_APPOINTMENT_SERVICE_TYPES } from '@/utils/common/service-type.utils';
import { errorMessage, fail, ok } from '@/lib/mobile/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return ok({ services: await getServiceTypes(), max: MAX_APPOINTMENT_SERVICE_TYPES });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
