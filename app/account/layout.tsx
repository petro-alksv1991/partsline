"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { Toaster } from "@/components/ui/sonner";
import {
  ShoppingBag,
  MapPin,
  User,
  Lock,
  LogOut,
  ChevronRight,
  Car,
  Calendar,
  CalendarClock,
} from "lucide-react";
const navLinks = [
  { href: "/account/orders", label: "Commandes", icon: ShoppingBag },
  { href: "/account/garage", label: "Mon garage", icon: Car },
  { href: "/account/make-appointment", label: "Prendre rendez-vous", icon: Calendar },
  { href: "/account/appointments", label: "Mes rendez-vous", icon: CalendarClock },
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
      <Toaster richColors position="top-right" closeButton />
      <div className="max-w-7xl mx-auto px-4 py-6 md:py-10">
        {/* Page heading */}
        <div className="flex flex-col md:flex-row gap-6 relative">
          {/* ── Sidebar (desktop) ── */}
          <aside className="hidden md:flex flex-col w-64 shrink-0 self-start">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-md overflow-hidden">
              {/* Header */}
              <div className="bg-linear-to-b from-red-900 via-brand-red to-red-700 px-4 py-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full border border-white/40 bg-white/10 flex items-center justify-center shrink-0">
                  <User className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="text-white text-sm font-semibold leading-tight truncate">
                    Compte
                  </p>
                  <p className="text-white/75 text-xs truncate">
                    {session?.user?.email ?? ""}
                  </p>
                </div>
              </div>

              {/* Nav links */}
              <nav className="py-2">
                {navLinks.map(({ href, label, icon: Icon }) => {
                  const active = pathname === href;
                  return (
                    <Link
                      key={href}
                      href={href}
                      className={`flex items-center gap-3 px-4 py-3 text-sm transition-colors border-l-4 ${
                        active
                          ? "border-brand-red bg-red-50 text-brand-red font-medium"
                          : "border-transparent text-gray-900 hover:bg-gray-50"
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? "text-brand-red" : "text-gray-900"
                        }`}
                      />
                      <span className="flex-1">{label}</span>
                      {active && (
                        <ChevronRight className="w-4 h-4 text-brand-red" />
                      )}
                    </Link>
                  );
                })}
              </nav>

              {/* Divider */}
              <div className="border-t border-gray-200" />

              {/* Sign out */}
              <div className="py-2">
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-brand-red hover:bg-red-50 transition-colors"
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
                    ? "text-brand-red"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-brand-red rounded-b-full" />
                )}
                <span
                  className={`flex items-center justify-center w-9 h-6 rounded-full transition-colors ${
                    active ? "bg-red-50" : ""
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
            className="flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-brand-red hover:text-red-800 transition-colors"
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
