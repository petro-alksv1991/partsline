'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu } from 'lucide-react';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from '@/components/ui/navigation-menu';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import AdminLogoutButton from '@/components/admin/AdminLogoutButton';

const navItems = [
  { href: '/admin/users', label: 'Користувачі' },
  { href: '/admin/feedback', label: "Зворотній зв'язок" },
];

const salesItems = [
  { href: '/admin/sales', label: 'Продаж' },
  { href: '/admin/orders', label: 'Замовлення' },
];

const referenceItems = [
  { href: '/admin/schemes', label: 'Схеми' },
  { href: '/admin/oil', label: 'Кількість оливи' },
  { href: '/admin/manufacturers', label: 'Виробник' },
];

const settingsItems = [
  { href: '/admin/profile', label: 'Профіль' },
  { href: '/admin/contacts', label: 'Контакти' },
  { href: '/admin/discount', label: 'Знижка' },
  { href: '/admin/translations', label: 'Переклади' },
];

const catalogItems = [
  { href: '/admin/categories', label: 'Категорії' },
  { href: '/admin/products', label: 'Товари' },
  { href: '/admin/attributes', label: 'Фільтри' },
  { href: '/admin/invoice', label: 'Прихід' },
];

const clientItems = [
  { href: '/admin/schedule', label: 'Графік' },
  { href: '/admin/service-type', label: 'Типи послуг' },
  { href: '/admin/repair-order', label: 'Кошторис' },
  { href: '/admin/completed-works', label: 'Виконані роботи' },
  { href: '/admin/maintenance', label: 'TO' },
];

type AdminNavProps = {
  hasPendingOrders?: boolean;
};

export function AdminNav({ hasPendingOrders = false }: AdminNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const closeMobile = () => setMobileOpen(false);

  const mobileGroups = [
    { title: 'Продажі', items: salesItems },
    { title: 'Клієнти', items: clientItems },
    { title: 'Каталог', items: catalogItems },
    { title: 'Довідники', items: referenceItems },
    { title: 'Налаштування', items: settingsItems },
  ];

  return (
    <>
      <div className="hidden items-center gap-2 lg:flex">
        <NavigationMenu>
          <NavigationMenuList className="gap-4">
            <NavigationMenuItem>
              <NavigationMenuTrigger className="relative rounded-md border px-3 py-1.5">
                Продажі
                {hasPendingOrders && (
                  <span
                    className="absolute top-0.5 right-0.5 size-2 rounded-full bg-green-500"
                    aria-hidden="true"
                  />
                )}
              </NavigationMenuTrigger>
              <NavigationMenuContent>
                <ul className="flex w-36 flex-col">
                  {salesItems.map((item) => (
                    <li key={item.href}>
                      <NavigationMenuLink
                        render={<Link href={item.href} />}
                        closeOnClick
                        className="relative"
                      >
                        {item.label}
                        {item.href === '/admin/orders' && hasPendingOrders && (
                          <span
                            className="absolute top-1 right-2 size-2 rounded-full bg-green-500"
                            aria-hidden="true"
                          />
                        )}
                      </NavigationMenuLink>
                    </li>
                  ))}
                </ul>
              </NavigationMenuContent>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuTrigger className="rounded-md border px-3 py-1.5">
                Клієнти
              </NavigationMenuTrigger>
              <NavigationMenuContent>
                <ul className="flex w-36 flex-col">
                  {clientItems.map((item, index) => (
                    <li key={item.href + index.toString()}>
                      <NavigationMenuLink render={<Link href={item.href} />} closeOnClick>
                        {item.label}
                      </NavigationMenuLink>
                    </li>
                  ))}
                </ul>
              </NavigationMenuContent>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuTrigger className="rounded-md border px-3 py-1.5">
                Каталог
              </NavigationMenuTrigger>
              <NavigationMenuContent>
                <ul className="flex w-36 flex-col">
                  {catalogItems.map((item) => (
                    <li key={item.href}>
                      <NavigationMenuLink render={<Link href={item.href} />} closeOnClick>
                        {item.label}
                      </NavigationMenuLink>
                    </li>
                  ))}
                </ul>
              </NavigationMenuContent>
            </NavigationMenuItem>
            {navItems.map((item) => (
              <NavigationMenuItem key={item.href}>
                <NavigationMenuLink
                  render={<Link href={item.href} />}
                  className="rounded-md border px-3 py-1.5 hover:bg-muted"
                >
                  {item.label}
                </NavigationMenuLink>
              </NavigationMenuItem>
            ))}
            <NavigationMenuItem>
              <NavigationMenuTrigger className="rounded-md border px-3 py-1.5">
                Довідники
              </NavigationMenuTrigger>
              <NavigationMenuContent>
                <ul className="flex w-44 flex-col">
                  {referenceItems.map((item) => (
                    <li key={item.href}>
                      <NavigationMenuLink render={<Link href={item.href} />} closeOnClick>
                        {item.label}
                      </NavigationMenuLink>
                    </li>
                  ))}
                </ul>
              </NavigationMenuContent>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuTrigger className="rounded-md border px-3 py-1.5">
                Налаштування
              </NavigationMenuTrigger>
              <NavigationMenuContent>
                <ul className="flex w-36 flex-col">
                  {settingsItems.map((item) => (
                    <li key={item.href}>
                      <NavigationMenuLink render={<Link href={item.href} />} closeOnClick>
                        {item.label}
                      </NavigationMenuLink>
                    </li>
                  ))}
                </ul>
              </NavigationMenuContent>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>

        <AdminLogoutButton />
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetTrigger
          render={
            <Button
              variant="outline"
              size="icon"
              aria-label="Меню"
              className="relative lg:hidden"
            />
          }
        >
          <Menu />
          {hasPendingOrders && (
            <span
              className="absolute top-0.5 right-0.5 size-2 rounded-full bg-green-500"
              aria-hidden="true"
            />
          )}
        </SheetTrigger>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Меню</SheetTitle>
          </SheetHeader>

          <nav className="flex flex-col gap-4">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMobile}
                className="rounded-md border px-3 py-2 hover:bg-muted"
              >
                {item.label}
              </Link>
            ))}

            {mobileGroups.map((group) => (
              <div key={group.title} className="flex flex-col gap-1">
                <span className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {group.title}
                </span>
                {group.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeMobile}
                    className="relative rounded-md px-3 py-2 hover:bg-muted"
                  >
                    {item.label}
                    {item.href === '/admin/orders' && hasPendingOrders && (
                      <span
                        className="absolute top-1 right-1 size-2 rounded-full bg-green-500"
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                ))}
              </div>
            ))}
          </nav>

          <div className="mt-auto border-t pt-4">
            <AdminLogoutButton />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
