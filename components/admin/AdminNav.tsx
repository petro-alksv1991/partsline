'use client';

import Link from 'next/link';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from '@/components/ui/navigation-menu';
import AdminLogoutButton from '@/components/admin/AdminLogoutButton';

const navItems = [
  { href: '/admin/users', label: 'Користувачі' },
  { href: '/admin/feedback', label: "Зворотній зв'язок" },
];

const settingsItems = [
  { href: '/admin/profile', label: 'Профіль' },
  { href: '/admin/contacts', label: 'Контакти' },
  { href: '/admin/discount', label: 'Знижка' },
  { href: '/admin/oil', label: 'Кількість оливи' },
];

const catalogItems = [
  { href: '/admin/categories', label: 'Категорії' },
  { href: '/admin/products', label: 'Товари' },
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
  return (
    <div className="flex items-center gap-2">
      <NavigationMenu>
        <NavigationMenuList className="gap-4">
          <NavigationMenuItem>
            <NavigationMenuLink
              className="rounded-md border px-3 py-1.5"
              render={<Link href="/admin/sales" />}
            >
              Продаж
            </NavigationMenuLink>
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
          <NavigationMenuItem>
            <NavigationMenuLink
              render={<Link href="/admin/orders" />}
              className="relative rounded-md border px-3 py-1.5 hover:bg-muted"
            >
              Замовлення
              {hasPendingOrders && (
                <span
                  className="absolute top-0.5 right-0.5 size-2 rounded-full bg-green-500"
                  aria-hidden="true"
                />
              )}
            </NavigationMenuLink>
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
  );
}
