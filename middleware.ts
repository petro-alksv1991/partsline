// middleware.ts
import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { Role } from "@prisma/client";

function getUserRoles(): Role[] {
  return  Object.values(Role)
}

export async function middleware(req) {
  const { pathname } = req.nextUrl;

  const isAdminRoute =
    pathname.startsWith("/admin") && pathname !== "/admin/login";
  const isUserRoute = pathname.startsWith("/account") && pathname !== "/login";

  // PUBLIC ROUTES
  if (pathname === "/login" || pathname === "/admin/login") {
    return NextResponse.next();
  }

  let token = null;

  try {
    token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  } catch (e) {
    console.error("JWT ERROR", e);
    return NextResponse.redirect(
      new URL(
        pathname.startsWith("/admin") ? "/admin/login" : "/login",
        req.url,
      ),
    );
  }

  // Not logged in
  if (!token) {
    return NextResponse.redirect(
      new URL(
        pathname.startsWith("/admin") ? "/admin/login" : "/login",
        req.url,
      ),
    );
  }

  // Admin area
  if (isAdminRoute && token.role !== Role.ADMIN) {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }

  // User area
  if (
    isUserRoute && !getUserRoles().includes(token.role)
  ) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/login", "/admin/login"],
};
