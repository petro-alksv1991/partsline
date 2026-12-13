import type { NextRequest } from 'next/server';
import { deleteMobileSession } from '@/lib/mobile/auth';
import { ok } from '@/lib/mobile/http';

export async function POST(req: NextRequest) {
  await deleteMobileSession(req).catch(() => {});
  return ok({});
}
