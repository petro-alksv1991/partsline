"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import {
  ShoppingBag,
  MapPin,
  User,
  Lock,
  LogOut,
  ChevronRight,
  Car,
} from "lucide-react";

const navLinks = [
  { href: "/account/orders", label: "Commandes", icon: ShoppingBag },
  { href: "/account/garage", label: "Mon garage", icon: Car },
  { href: "/account/address", label: "Adresse", icon: MapPin },
  { href: "/account/vehicles", label: "Mes informations", icon: User },
  { href: "/account/password", label: "Mot de passe", icon: Lock },
];

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data: session, status } = useSession();

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 py-6 md:py-10">
        {/* Page heading */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Mon compte</h1>
          {status !== "loading" && session?.user?.email && (
            <p className="text-sm text-gray-500 mt-0.5">{session.user.email}</p>
          )}
        </div>

        <div className="flex flex-col md:flex-row gap-6 relative">
          {/* ── Sidebar (desktop) ── */}
          <aside className="hidden md:flex flex-col w-60 shrink-0 self-start">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              {/* Blue header band */}
              <div className="bg-blue-600 px-4 py-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-white text-sm font-semibold leading-tight truncate">
                    {session?.user?.name ?? "Compte"}
                  </p>
                  <p className="text-blue-200 text-xs truncate">
                    {session?.user?.email ?? ""}
                  </p>
                </div>
              </div>

              {/* Nav links */}
              <nav className="p-2 space-y-0.5">
                {navLinks.map(({ href, label, icon: Icon }) => {
                  const active = pathname === href;
                  return (
                    <Link
                      key={href}
                      href={href}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                        active
                          ? "bg-blue-50 text-blue-700 font-medium"
                          : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? "text-blue-600" : "text-gray-400"
                        }`}
                      />
                      <span className="flex-1">{label}</span>
                      {active && (
                        <ChevronRight className="w-3.5 h-3.5 text-blue-400" />
                      )}
                    </Link>
                  );
                })}
              </nav>

              {/* Divider */}
              <div className="border-t border-gray-100 mx-3" />

              {/* Sign out */}
              <div className="p-2">
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-rose-600 hover:bg-rose-50 transition-colors"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Se déconnecter</span>
                </button>
              </div>
            </div>
          </aside>

          {/* ── Main content ── */}
          <main className="flex-1 min-w-0 pb-20 md:pb-0">{children}</main>
        </div>
      </div>

      {/* ── Mobile bottom navigation bar ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-[0_-2px_12px_rgba(0,0,0,0.07)]">
        <div className="flex items-stretch h-16">
          {navLinks.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  active
                    ? "text-blue-600"
                    : "text-gray-500 hover:text-gray-800"
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-blue-600 rounded-b-full" />
                )}
                <span
                  className={`flex items-center justify-center w-9 h-6 rounded-full transition-colors ${
                    active ? "bg-blue-50" : ""
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="leading-tight truncate max-w-14 text-center">
                  {label}
                </span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-rose-500 hover:text-rose-700 transition-colors"
          >
            <span className="flex items-center justify-center w-9 h-6">
              <LogOut className="w-5 h-5" />
            </span>
            <span className="leading-tight">Quitter</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
