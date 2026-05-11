import { NextResponse } from 'next/server';
import { cookies } from "next/headers";
import logger from '@/lib/logger';

export async function POST() {
  const log = logger.child({ handler: 'POST /api/admin/logout' });
  log.info({}, 'Admin logout');
  const store = await cookies();
  const all = store.getAll();

  all.forEach(c => {
    if (c.name.startsWith("next-auth")) {
      store.set(c.name, "", { expires: new Date(0) });
    }
  });

  log.info({ result: { success: true } }, 'Admin logout success');
  return NextResponse.json({ success: true });
}
