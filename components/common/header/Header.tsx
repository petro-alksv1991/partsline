'use client';

import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import CartButton from '@/components/cart/CartButton';
import SideMenu, { type SideMenuCategory } from '@/components/common/header/SideMenu';
import SearchAutocomplete from '@/components/common/header/SearchAutocomplete';
import { useSession } from 'next-auth/react';
import { cn } from '@/lib/utils';
import { useHasAppointmentNotification } from '@/context/AppointmentNotificationContext';

const MOBILE_MQ = '(max-width: 767px)';

function SearchBarFallback() {
  return (
    <div className="relative w-full">
      <div className="flex items-center w-full">
        <input
          className="border rounded-md px-3 py-1.5 w-full min-w-0 bg-white"
          placeholder="Recherche"
          aria-hidden
          readOnly
        />
        <span className="ml-2 inline-flex h-9 w-9 shrink-0" aria-hidden />
      </div>
    </div>
  );
}

export default function Header({ categories }: { categories: SideMenuCategory[] }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSearchHidden, setMobileSearchHidden] = useState(false);
  const { status } = useSession();
  const pathname = usePathname();
  const accountHref = status === 'authenticated' ? '/account' : '/login';
  const hasAppointmentNotification = useHasAppointmentNotification();
  const lastScrollYRef = useRef(0);
  const ignoreScrollRef = useRef(false);
  const userScrollRef = useRef(false);
  const releaseTimerRef = useRef(0);
  const pinToTopRef = useRef<() => void>(() => {});

  // #page-scroll is the scroller, not the window. Next.js only resets window
  // scroll, so a tap at the bottom of a long page keeps the footer in view
  // while the next route loads and those jumps hide and show the search bar.
  pinToTopRef.current = () => {
    const scroller = document.getElementById('page-scroll');
    ignoreScrollRef.current = true;
    userScrollRef.current = false;
    setMobileSearchHidden(false);
    if (scroller && scroller.scrollTop !== 0) scroller.scrollTo(0, 0);
    lastScrollYRef.current = 0;
    window.clearTimeout(releaseTimerRef.current);
    releaseTimerRef.current = window.setTimeout(() => {
      ignoreScrollRef.current = false;
      lastScrollYRef.current = scroller?.scrollTop ?? 0;
    }, 400);
  };

  useLayoutEffect(() => {
    pinToTopRef.current();
  }, [pathname]);

  useEffect(() => {
    const scroller = document.getElementById('page-scroll');
    if (!scroller) return;

    const mq = window.matchMedia(MOBILE_MQ);
    lastScrollYRef.current = scroller.scrollTop;
    let ticking = false;
    let idleTimer = 0;
    let suppressUntil = 0;

    const markUserScroll = () => {
      userScrollRef.current = true;
    };

    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const anchor = (event.target as Element | null)?.closest('a');
      if (!anchor || anchor.hasAttribute('download')) return;
      if (anchor.target && anchor.target !== '_self') return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#')) return;

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      pinToTopRef.current();
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = scroller.scrollTop;

        if (ignoreScrollRef.current || performance.now() < suppressUntil) {
          lastScrollYRef.current = y;
          return;
        }

        if (!mq.matches || y < 16) {
          setMobileSearchHidden(false);
          lastScrollYRef.current = y;
          return;
        }

        // Height changes while a route loads also move scrollTop. Only a
        // real touch or wheel gesture should hide or show the search field.
        if (!userScrollRef.current) {
          lastScrollYRef.current = y;
          return;
        }

        window.clearTimeout(idleTimer);
        idleTimer = window.setTimeout(() => {
          userScrollRef.current = false;
          lastScrollYRef.current = scroller.scrollTop;
        }, 180);

        const delta = y - lastScrollYRef.current;
        lastScrollYRef.current = y;

        const active = document.activeElement;
        if (
          active instanceof HTMLElement &&
          active.closest('header') &&
          active.tagName === 'INPUT'
        ) {
          return;
        }
        if (Math.abs(delta) > 6) {
          // The bar's own height animation moves the scroller. Ignore that
          // bounce, otherwise hide and show chase each other.
          suppressUntil = performance.now() + 240;
          setMobileSearchHidden(delta > 0);
        }
      });
    };

    const onMqChange = () => {
      if (!mq.matches) setMobileSearchHidden(false);
    };

    document.addEventListener('click', onClick, true);
    scroller.addEventListener('wheel', markUserScroll, { passive: true });
    scroller.addEventListener('touchmove', markUserScroll, { passive: true });
    scroller.addEventListener('scroll', onScroll, { passive: true });
    mq.addEventListener('change', onMqChange);
    return () => {
      window.clearTimeout(idleTimer);
      window.clearTimeout(releaseTimerRef.current);
      document.removeEventListener('click', onClick, true);
      scroller.removeEventListener('wheel', markUserScroll);
      scroller.removeEventListener('touchmove', markUserScroll);
      scroller.removeEventListener('scroll', onScroll);
      mq.removeEventListener('change', onMqChange);
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 shrink-0 px-4 py-3 border-b border-gray-800 bg-black header-dark">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Menu"
              onClick={() => setMenuOpen(true)}
              className="md:hidden inline-flex items-center justify-center rounded-md p-1.5 text-white hover:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-500"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="512"
                height="512"
                viewBox="0 0 512 512"
                className="h-7 w-7"
              >
                <path
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeMiterlimit="10"
                  strokeWidth="48"
                  d="M88 152h336M88 256h336M88 360h336"
                />
              </svg>
            </button>
            <Link href="/" className="flex shrink-0 items-center" aria-label="PartsLine">
              <Image
                src="/logo.png"
                alt="PARTSLINE"
                width={180}
                height={40}
                className="w-48 sm:w-56 object-contain select-none"
                priority
              />
            </Link>
          </div>

          {/* Search bar — tablet and desktop */}
          <div className="hidden md:flex flex-1 justify-center max-w-xl">
            <Suspense fallback={<SearchBarFallback />}>
              <SearchAutocomplete />
            </Suspense>
          </div>

          <nav className="flex shrink-0 items-center gap-4">
            <Link href={accountHref} aria-label="Compte" className="relative text-white">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 512 512"
                className="h-7 w-7 sm:h-8 sm:w-8"
              >
                <path
                  d="M344 144c-3.92 52.87-44 96-88 96s-84.15-43.12-88-96c-4-55 35-96 88-96s92 42 88 96z"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="32"
                />
                <path
                  d="M256 304c-87 0-175.3 48-191.64 138.6C62.39 453.52 68.57 464 80 464h352c11.44 0 17.62-10.48 15.65-21.4C431.3 352 343 304 256 304z"
                  fill="none"
                  stroke="currentColor"
                  strokeMiterlimit="10"
                  strokeWidth="32"
                />
              </svg>
              {hasAppointmentNotification && (
                <span
                  className="absolute -top-0.5 left-1   size-2 rounded-full bg-brand-red ring-2 ring-black"
                  aria-label="Nouvelles informations sur vos rendez-vous"
                />
              )}
            </Link>
            <CartButton />
          </nav>
        </div>

        {/* Search bar — mobile only, full-width second row */}
        <div
          className={cn(
            'grid md:hidden transition-[grid-template-rows,margin] duration-200 ease-out',
            mobileSearchHidden ? 'mt-0 grid-rows-[0fr]' : 'mt-2 grid-rows-[1fr]',
          )}
          aria-hidden={mobileSearchHidden}
        >
          <div className="min-h-0 overflow-hidden">
            <Suspense fallback={<SearchBarFallback />}>
              <SearchAutocomplete />
            </Suspense>
          </div>
        </div>
      </div>

      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} categories={categories} />
    </header>
  );
}
