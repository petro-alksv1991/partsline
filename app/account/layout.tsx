"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import {
  Calendar,
  CalendarClock,
  Car,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  LogOut,
  User,
} from "lucide-react";

type NavLink = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const garageLink: NavLink = {
  href: "/account/garage",
  label: "Mon garage",
  icon: Car,
};

const ordersLink: NavLink = {
  href: "/account/orders",
  label: "Commandes",
  icon: ClipboardList,
};

const profileHref = "/account/vehicles";

const profileHrefs = ["/account/vehicles", "/account/address", "/account/password"];

const appointmentLinks: NavLink[] = [
  { href: "/account/make-appointment", label: "Prendre rendez-vous", icon: Calendar },
  { href: "/account/appointments", label: "Mes rendez-vous", icon: CalendarClock },
];

function MobileTab({
  label,
  icon: Icon,
  active,
  href,
  onClick,
  tone = "default",
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active?: boolean;
  href?: string;
  onClick?: () => void;
  tone?: "default" | "danger";
}) {
  const className = cn(
    "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors",
    active || tone === "danger" ? "text-brand-red" : "text-gray-500"
  );
  const content = (
    <>
      {active && (
        <span className="absolute top-0 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-b-full bg-brand-red" />
      )}
      <Icon className="size-5" />
      <span className="max-w-full truncate leading-tight">{label}</span>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

function SidebarItem({
  label,
  icon: Icon,
  active,
  href,
  onClick,
  nested = false,
  trailing,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active?: boolean;
  href?: string;
  onClick?: () => void;
  nested?: boolean;
  trailing?: React.ReactNode;
}) {
  const className = cn(
    "flex w-full items-center gap-3 border-l-4 py-3 text-sm transition-colors",
    nested ? "pr-4 pl-8" : "px-4",
    active
      ? "border-brand-red bg-red-50 font-medium text-brand-red"
      : "border-transparent text-gray-900 hover:bg-gray-50"
  );
  const content = (
    <>
      <Icon className={cn("size-4 shrink-0", active ? "text-brand-red" : "text-gray-900")} />
      <span className="flex-1 text-left">{label}</span>
      {trailing}
      {active && !trailing && <ChevronRight className="size-4 text-brand-red" />}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const appointmentActive = appointmentLinks.some(({ href }) => pathname === href);
  const profileActive = profileHrefs.includes(pathname);
  const [appointmentMenuOpen, setAppointmentMenuOpen] = useState(appointmentActive);

  useEffect(() => {
    setAppointmentMenuOpen(appointmentActive);
  }, [pathname, appointmentActive]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Toaster richColors position="top-right" closeButton />
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 md:flex-row md:py-10">
        <aside className="hidden w-64 shrink-0 self-start md:block">
          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-md">
            <div className="flex items-center gap-3 bg-linear-to-b from-red-900 via-brand-red to-red-700 px-4 py-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/40 bg-white/10">
                <User className="size-5 text-white" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm leading-tight font-semibold text-white">Compte</p>
                <p className="truncate text-xs text-white/75">{session?.user?.email ?? ""}</p>
              </div>
            </div>

            <nav className="py-2">
              <SidebarItem
                {...garageLink}
                active={pathname === garageLink.href}
              />
              <SidebarItem
                label="Rendez-vous"
                icon={Calendar}
                active={appointmentActive}
                onClick={() => setAppointmentMenuOpen((open) => !open)}
                trailing={
                  <ChevronDown
                    className={cn(
                      "size-4 shrink-0 transition-transform",
                      appointmentMenuOpen && "rotate-180"
                    )}
                  />
                }
              />
              {appointmentMenuOpen &&
                appointmentLinks.map((item) => (
                  <SidebarItem
                    key={item.href}
                    {...item}
                    nested
                    active={pathname === item.href}
                  />
                ))}
              <SidebarItem {...ordersLink} active={pathname === ordersLink.href} />
              <SidebarItem
                href={profileHref}
                label="Profil"
                icon={User}
                active={profileActive}
              />
            </nav>

            <div className="border-t border-gray-200" />

            <div className="py-2">
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/login" })}
                className="flex w-full items-center gap-3 px-4 py-3 text-sm text-brand-red transition-colors hover:bg-red-50"
              >
                <LogOut className="size-4 shrink-0" />
                <span>Se déconnecter</span>
              </button>
            </div>
          </div>
        </aside>

        <main className={cn("min-w-0 flex-1 pb-24 md:pb-0", appointmentMenuOpen && "max-md:pb-40")}>
          {children}
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_12px_rgba(0,0,0,0.06)] md:hidden"
        data-account-nav
      >
        {appointmentMenuOpen && (
          <div className="grid grid-cols-2 gap-2 border-b border-gray-200 px-3 py-2">
            {appointmentLinks.map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-xl border px-2 py-2.5 text-xs font-medium",
                    active
                      ? "border-red-200 bg-red-50 text-brand-red"
                      : "border-gray-200 bg-white text-gray-600"
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        )}
        <div className="flex h-16 items-stretch">
          <MobileTab
            href={garageLink.href}
            label={garageLink.label}
            icon={garageLink.icon}
            active={pathname === garageLink.href}
          />
          <MobileTab
            label="Rendez-vous"
            icon={Calendar}
            active={appointmentActive || appointmentMenuOpen}
            onClick={() => setAppointmentMenuOpen((open) => !open)}
          />
          <MobileTab
            href={ordersLink.href}
            label={ordersLink.label}
            icon={ordersLink.icon}
            active={pathname === ordersLink.href}
          />
          <MobileTab
            href={profileHref}
            label="Profil"
            icon={User}
            active={profileActive}
          />
          <MobileTab
            label="Quitter"
            icon={LogOut}
            tone="danger"
            onClick={() => signOut({ callbackUrl: "/login" })}
          />
        </div>
      </nav>
    </div>
  );
}
