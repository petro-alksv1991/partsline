import type { NextRequest } from 'next/server';
import { deleteMobileSession } from '../../_lib/auth';
import { ok } from '../../_lib/http';

export async function POST(req: NextRequest) {
  await deleteMobileSession(req).catch(() => {});
  return ok({});
}
