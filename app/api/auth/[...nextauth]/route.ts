import NextAuth from "next-auth";
import {authOptions} from '@/lib/auth'

// Потрібен Node.js runtime (bcrypt не працює в Edge)
export const runtime = "nodejs";

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };