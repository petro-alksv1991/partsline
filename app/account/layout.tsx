"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { Toaster } from "@/components/ui/sonner";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import {
  ShoppingBag,
  MapPin,
  User,
  Lock,
  LogOut,
  ChevronRight,
  ChevronDown,
  Car,
  Calendar,
  CalendarClock,
} from "lucide-react";

type NavLink = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const navLinks: NavLink[] = [
  { href: "/account/garage", label: "Mon garage", icon: Car },
];

const ordersLink: NavLink = {
  href: "/account/orders",
  label: "Commandes",
  icon: ShoppingBag,
};

const appointmentLinks: NavLink[] = [
  { href: "/account/make-appointment", label: "Prendre rendez-vous", icon: Calendar },
  { href: "/account/appointments", label: "Mes rendez-vous", icon: CalendarClock },
];

const profileLinks: NavLink[] = [
  { href: "/account/vehicles", label: "Mes informations", icon: User },
  { href: "/account/address", label: "Adresse", icon: MapPin },
  { href: "/account/password", label: "Mot de passe", icon: Lock },
];

function MobileTab({
  label,
  icon: Icon,
  active,
  href,
  onClick,
  truncate = true,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active?: boolean;
  href?: string;
  onClick?: () => void;
  truncate?: boolean;
}) {
  const className = cn(
    "relative flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors",
    active ? "text-brand-red" : "text-gray-600 hover:text-gray-900"
  );
  const content = (
    <>
      {active && (
        <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-brand-red rounded-b-full" />
      )}
      <span
        className={cn(
          "flex items-center justify-center w-9 h-6 rounded-full transition-colors",
          active && "bg-red-50"
        )}
      >
        <Icon className="size-5" />
      </span>
      <span
        className={cn(
          "leading-tight text-center",
          truncate && "truncate max-w-14"
        )}
      >
        {label}
      </span>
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

function SidebarNavGroup({
  label,
  icon: Icon,
  links,
  open,
  onOpenChange,
  pathname,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  links: NavLink[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pathname: string;
}) {
  const active = links.some(({ href }) => pathname === href);

  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <CollapsibleTrigger
        className={cn(
          "w-full flex items-center gap-3 px-4 py-3 text-sm transition-colors border-l-4",
          active
            ? "border-brand-red bg-red-50 text-brand-red font-medium"
            : "border-transparent text-gray-900 hover:bg-gray-50"
        )}
      >
        <Icon
          className={cn(
            "size-4 shrink-0",
            active ? "text-brand-red" : "text-gray-900"
          )}
        />
        <span className="flex-1 text-left">{label}</span>
        <ChevronDown className="size-4 shrink-0 transition-transform in-data-panel-open:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        {links.map((item) => (
          <NavItem
            key={item.href}
            {...item}
            nested
            active={pathname === item.href}
          />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

function NavItem({
  href,
  label,
  icon: Icon,
  active,
  nested = false,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  nested?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-3 py-3 text-sm transition-colors border-l-4",
        nested ? "pl-8 pr-4" : "px-4",
        active
          ? "border-brand-red bg-red-50 text-brand-red font-medium"
          : "border-transparent text-gray-900 hover:bg-gray-50"
      )}
    >
      <Icon
        className={cn(
          "size-4 shrink-0",
          active ? "text-brand-red" : "text-gray-900"
        )}
      />
      <span className="flex-1">{label}</span>
      {active && <ChevronRight className="size-4 text-brand-red" />}
    </Link>
  );
}

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [mobileGroup, setMobileGroup] = useState<"appointments" | "profile" | null>(
    null
  );
  const appointmentActive = appointmentLinks.some(({ href }) => pathname === href);
  const profileActive = profileLinks.some(({ href }) => pathname === href);
  const [appointmentGroupOpen, setAppointmentGroupOpen] = useState(appointmentActive);
  const [profileGroupOpen, setProfileGroupOpen] = useState(profileActive);

  useEffect(() => {
    setMobileGroup(null);
  }, [pathname]);

  useEffect(() => {
    if (appointmentActive) {
      setAppointmentGroupOpen(true);
    }
  }, [appointmentActive]);

  useEffect(() => {
    if (profileActive) {
      setProfileGroupOpen(true);
    }
  }, [profileActive]);

  const mobileGroupLinks =
    mobileGroup === "appointments"
      ? appointmentLinks
      : mobileGroup === "profile"
        ? profileLinks
        : null;

  return (
    <div className="min-h-screen bg-gray-50">
      <Toaster richColors position="top-right" closeButton />
      <div className="max-w-7xl mx-auto px-4 py-6 md:py-10">
        <div className="flex flex-col md:flex-row gap-6 relative">
          <aside className="hidden md:flex flex-col w-64 shrink-0 self-start">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-md overflow-hidden">
              <div className="bg-linear-to-b from-red-900 via-brand-red to-red-700 px-4 py-4 flex items-center gap-3">
                <div className="size-10 rounded-full border border-white/40 bg-white/10 flex items-center justify-center shrink-0">
                  <User className="size-5 text-white" />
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

              <nav className="py-2">
                {navLinks.map((item) => (
                  <NavItem
                    key={item.href}
                    {...item}
                    active={pathname === item.href}
                  />
                ))}

                <SidebarNavGroup
                  label="Rendez-vous"
                  icon={Calendar}
                  links={appointmentLinks}
                  open={appointmentGroupOpen}
                  onOpenChange={setAppointmentGroupOpen}
                  pathname={pathname}
                />
                <NavItem
                  {...ordersLink}
                  active={pathname === ordersLink.href}
                />
                <SidebarNavGroup
                  label="Profil"
                  icon={User}
                  links={profileLinks}
                  open={profileGroupOpen}
                  onOpenChange={setProfileGroupOpen}
                  pathname={pathname}
                />
              </nav>

              <div className="border-t border-gray-200" />

              <div className="py-2">
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-brand-red hover:bg-red-50 transition-colors"
                >
                  <LogOut className="size-4 shrink-0" />
                  <span>Se déconnecter</span>
                </button>
              </div>
            </div>
          </aside>

          <main
            className={cn(
              "flex-1 min-w-0 pb-20 md:pb-0",
              mobileGroup && "pb-36"
            )}
          >
            {children}
          </main>
        </div>
      </div>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 shadow-[0_-2px_12px_rgba(0,0,0,0.07)]">
        {mobileGroupLinks && (
          <div className="flex items-stretch h-16 border-b border-gray-200">
            {mobileGroupLinks.map((item) => (
              <MobileTab
                key={item.href}
                href={item.href}
                label={item.label}
                icon={item.icon}
                active={pathname === item.href}
                truncate={false}
              />
            ))}
          </div>
        )}
        <div className="flex items-stretch h-16">
          {navLinks.map((item) => (
            <MobileTab
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={pathname === item.href}
            />
          ))}
          <MobileTab
            label="Rendez-vous"
            icon={Calendar}
            active={appointmentActive || mobileGroup === "appointments"}
            onClick={() =>
              setMobileGroup((group) =>
                group === "appointments" ? null : "appointments"
              )
            }
          />
          <MobileTab
            href={ordersLink.href}
            label={ordersLink.label}
            icon={ordersLink.icon}
            active={pathname === ordersLink.href}
          />
          <MobileTab
            label="Profil"
            icon={User}
            active={profileActive || mobileGroup === "profile"}
            onClick={() =>
              setMobileGroup((group) => (group === "profile" ? null : "profile"))
            }
          />
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-brand-red hover:text-red-800 transition-colors"
          >
            <span className="flex items-center justify-center w-9 h-6">
              <LogOut className="size-5" />
            </span>
            <span className="leading-tight">Quitter</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
