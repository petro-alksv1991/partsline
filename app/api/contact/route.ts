// app/api/contact/route.ts
import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// GET: віддати один запис контактів (або створити дефолтний)
export async function GET() {
  try {
    let row = await prisma.contactInfo.findFirst();
    if (!row) {

      const response = NextResponse.json(
        {
          title: '',
          subtitle: '',
          phone: '',
          email: '',
          updatedAt: null,
        },
        { status: 200 }
      );

      response.headers.set("Cache-Control", "no-store");
      return response
    }

    return NextResponse.json(
      {
        title: row.title,
        subtitle: row.subtitle,
        phone: row.phone,
        email: row.email,
        updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
      },
      { status: 200 }
    );
  } catch (e: any) {
    console.error('Contacts GET error:', e);
    return NextResponse.json({ error: e?.message ?? 'Server error' }, { status: 500 });
  }
}