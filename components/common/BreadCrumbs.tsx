import type { ReactNode } from "react";
import Link from "next/link";
import { Home } from "lucide-react";

export default function BreadCrumbs({ children }: { children: ReactNode }) {
  return (
    <nav
      aria-label="Fil d'Ariane"
      className="flex w-full min-w-0 items-center gap-1.5 text-xs text-muted-foreground sm:text-sm"
    >
      <Link
        href="/"
        className="shrink-0 text-foreground hover:text-foreground/80"
        aria-label="Accueil"
      >
        <Home className="size-4 sm:size-5" />
      </Link>
      <div className="min-w-0 flex-1 truncate">{children}</div>
    </nav>
  );
}
