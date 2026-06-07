import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { Role } from '@prisma/client';

function getUserRoles(): Role[] {
  return Object.values(Role);
}

function isServerAction(req: NextRequest) {
  return req.headers.has('next-action');
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isAdminRoute = pathname.startsWith('/admin') && pathname !== '/admin/login';
  const isUserRoute = pathname.startsWith('/account') && pathname !== '/login';

  if (pathname === '/login' || pathname === '/admin/login') {
    return NextResponse.next();
  }

  // Server Actions must return an action payload, not an HTML redirect.
  if (isServerAction(req)) {
    return NextResponse.next();
  }

  let token = null;

  try {
    token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  } catch (e) {
    console.error('JWT ERROR', e);
    return NextResponse.redirect(
      new URL(pathname.startsWith('/admin') ? '/admin/login' : '/login', req.url),
    );
  }

  if (!token) {
    return NextResponse.redirect(
      new URL(pathname.startsWith('/admin') ? '/admin/login' : '/login', req.url),
    );
  }

  if (isAdminRoute && token.role !== Role.ADMIN) {
    return NextResponse.redirect(new URL('/admin/login', req.url));
  }

  if (isUserRoute && !getUserRoles().includes(token.role as Role)) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/account/:path*', '/login', '/admin/login'],
};
