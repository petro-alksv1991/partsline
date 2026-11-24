import { getServerSession, NextAuthOptions, Session } from "next-auth";
import { getToken } from "next-auth/jwt";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { cookies } from "next/headers";
import { StatusAction, Status } from "@/utils/common/status-action.utils";

function getAuthSecret() {
  return process.env.NEXTAUTH_SECRET || "";
}

const isProd = process.env.NODE_ENV === "production";

if (getAuthSecret().length < 32) {
  console.warn(
    "[auth] NEXTAUTH_SECRET is missing or too short; tokens/cookies decryption may fail."
  );
}

const SESSION_COOKIE_NAMES = [
  "next-auth.session-token",
  "__Secure-next-auth.session-token",
  "__Host-next-auth.session-token",
];

async function clearInvalidSessionCookies() {
  try {
    const cookieStore = await cookies();
    for (const name of SESSION_COOKIE_NAMES) {
      cookieStore.delete(name);
    }
  } catch {
    // cookies() is unavailable outside a request context
  }
}

async function getSessionFromToken(): Promise<Session | null> {
  const cookieStore = await cookies();
  const token = await getToken({
    req: {
      cookies: Object.fromEntries(
        cookieStore.getAll().map((cookie) => [cookie.name, cookie.value]),
      ),
    } as Parameters<typeof getToken>[0]["req"],
    secret: getAuthSecret(),
    secureCookie: isProd,
  });

  if (!token?.email) return null;

  return {
    expires: token.exp
      ? new Date(Number(token.exp) * 1000).toISOString()
      : "",
    user: {
      id: String(token.id ?? token.sub ?? ""),
      email: token.email,
      role: String(token.role ?? ""),
    },
  };
}

export async function getAuthSession(): Promise<Session | null> {
  try {
    const session = await getServerSession(authOptions);
    if (session?.user) return session;
  } catch (error) {
    console.warn("[auth] getServerSession failed:", error);
    await clearInvalidSessionCookies();
  }

  try {
    return await getSessionFromToken();
  } catch (error) {
    console.warn("[auth] getToken fallback failed:", error);
    await clearInvalidSessionCookies();
    return null;
  }
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt",  maxAge: 8 * 60 * 60}, //8h  8 * 60 * 60 
  trustHost: true, // коректна робота за проксі/localhost
  secret: getAuthSecret() || undefined,
  useSecureCookies: isProd, // ← Вимикаємо secure cookies
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        try {
          const email = credentials?.email ?? "";
          const password = credentials?.password ?? "";

          const user = await prisma.user.findUnique({
            where: { email },
          });

          if (!user || !user?.passwordHash) return  null


          const ok = await bcrypt.compare(password, user.passwordHash);

          if (!ok) return null

          if (!user.verified) {
            throw new Error("EmailNotVerified");
          }

          return { id: String(user.id), email: user.email,  role: user.role };
        } catch (e) {
          if (e instanceof Error && e.message === "EmailNotVerified") {
            throw e;
          }
          console.error("[auth] authorize error:", e);
          // повертаємо null, щоб NextAuth коректно показав /login
          return null;
        }
      },
    }),
  ],
  pages: {
    signIn: "/login",
    error: "/login", 
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
          token.id = user.id;
          token.email = user.email;
          token.role = user.role;
      }  
      return token;
    },
    async session({ session, token }) {
      
      session.user.id= token.id;
      session.user.email= token.email;
      session.user.role= token.role;
      return session;
    },
  },
  logger: {
    error(code, metadata) {
      if (code === "JWT_SESSION_ERROR") {
        console.warn("[auth] Invalid or expired session cookie");
        return;
      }
      console.error("[nextauth:error]", code, metadata);
    },
    warn(code) {
      console.warn("[nextauth:warn]", code);
    },
    debug(code, metadata) {
      if (process.env.NODE_ENV !== "production") {
        console.debug("[nextauth:debug]", code, metadata);
      }
    },
  },
} as any;


export async function requireAdminSession(): Promise<Session | null> {
  const session = await getAuthSession();
  if (session?.user?.role === Role.ADMIN) {
    return session;
  }
  await clearInvalidSessionCookies();
  return null;
}

export async function guardAdminMutation(): Promise<
  Session | ReturnType<typeof StatusAction.unauthorized>
> {
  const session = await requireAdminSession();
  if (!session) {
    return StatusAction.unauthorized();
  }
  return session;
}

export function isAdminUnauthorized(
  result: Session | ReturnType<typeof StatusAction.unauthorized>,
): result is ReturnType<typeof StatusAction.unauthorized> {
  return "status" in result && result.status === Status.UNAUTHORIZED;
}

