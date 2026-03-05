import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from './../../../../lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!(session?.user as any)?.id) {
    return NextResponse.json({ ok: true, loggedIn: false, data: null });
  }
  const userId: string = session.user.id;

  const [user, addr] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        phone: true,
        firstName: true,
        lastName: true,
        companyName: true,
        vatNumber: true,
      },
    }),
    prisma.address.findFirst({
      where: { userId },
      orderBy: { isDefault: 'desc' },
      select: { country: true, zip: true, city: true, house: true, street: true },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    loggedIn: true,
    data: {
      email: user?.email,
      phone: user?.phone,
      firstName: user?.firstName,
      lastName: user?.lastName,
      companyName: user?.companyName,
      vatNumber: user?.vatNumber,
      country: addr?.country,
      street: addr?.street,
      house: addr?.house,
      zip: addr?.zip,
      city: addr?.city,
    },
  });
}