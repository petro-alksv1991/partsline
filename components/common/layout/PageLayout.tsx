'use client';

import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search } from 'lucide-react';
import { useState } from 'react';

type Props = {
  title: string;
  children: React.ReactNode;
  showSearch?: boolean;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearch?: (value: string) => void;
  onCreate?: () => void;
  buttonText?: string;
  showCreateButton?: boolean;
  actions?: React.ReactNode;
};

export default function PageLayout({
  title,
  children,
  searchValue,
  onSearch,
  onCreate,
  showSearch = true,
  searchPlaceholder = 'Пошук',
  showCreateButton = true,
  buttonText = 'Створити',
  actions,
}: Props) {
  const [inputValue, setInputValue] = useState(searchValue ?? '');

  const handleSearchChange = (value: string) => {
    setInputValue(value);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch?.(inputValue);
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">{title}</h1>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          {showSearch && (
            <form
              onSubmit={handleSearchSubmit}
              className="flex w-full items-center gap-2 sm:w-auto"
            >
              <Input
                placeholder={searchPlaceholder}
                value={inputValue}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="h-9 w-full min-w-0 truncate rounded-lg border bg-white border-gray-300 px-3 text-sm placeholder:overflow-hidden placeholder:text-ellipsis placeholder:whitespace-nowrap sm:w-72"
              />
              <Button
                type="submit"
                variant="outline"
                size="icon"
                aria-label="Шукати"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full  border border-gray-300 hover:bg-blue-50"
              >
                <Search className="h-4 w-4" />
              </Button>
            </form>
          )}
          {actions}
          {showCreateButton && (
            <Button
              variant="outline"
              className="h-9 w-full rounded-md border px-3 py-1.5 whitespace-nowrap hover:bg-gray-50 sm:w-auto"
              onClick={() => {
                if (onCreate) {
                  onCreate();
                }
              }}
            >
              {buttonText}
            </Button>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
