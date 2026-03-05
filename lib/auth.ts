import NextAuth, { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

// Потрібен Node.js runtime (bcrypt не працює в Edge)
export const runtime = "nodejs";

// Переконуємось, що секрет заданий і стабільний між рестартами
const NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || "";
if (NEXTAUTH_SECRET.length < 32) {
  console.warn(
    "[auth] NEXTAUTH_SECRET is missing or too short; tokens/cookies decryption may fail."
  );
}

const isProd = process.env.NODE_ENV === 'production'; 

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt",  maxAge: 8 * 60 * 60}, //8h  8 * 60 * 60 
  trustHost: true, // коректна робота за проксі/localhost
  secret: NEXTAUTH_SECRET || undefined,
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

          return { id: String(user.id), email: user.email,  role: user.role };
        } catch (e) {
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

