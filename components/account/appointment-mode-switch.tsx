'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Calendar, ChevronRight, History } from 'lucide-react';
import { cn } from '@/lib/utils';

const modes = [
  {
    href: '/account/make-appointment',
    label: 'Prendre rendez-vous',
    icon: Calendar,
  },
  {
    href: '/account/appointments',
    label: 'Mes rendez-vous',
    icon: History,
  },
] as const;

export function AppointmentModeSwitch() {
  const pathname = usePathname();

  return (
    <div className="grid grid-cols-2 gap-3">
      {modes.map((mode) => {
        const active = pathname === mode.href;
        const Icon = mode.icon;

        return (
          <Link
            key={mode.href}
            href={mode.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-12 items-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs leading-tight font-semibold shadow-sm transition-colors sm:gap-2 sm:px-3 sm:text-sm',
              active
                ? 'bg-brand-red text-white'
                : 'bg-[#FDE8E8] text-brand-red hover:bg-red-100',
            )}
          >
            <Icon className="size-5 shrink-0" />
            <span className="min-w-0 flex-1">{mode.label}</span>
            <ChevronRight className="size-4 shrink-0" />
          </Link>
        );
      })}
    </div>
  );
}
