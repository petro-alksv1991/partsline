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
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{title}</h1>
        <div className="flex items-center gap-3">
          {showSearch && (
            <>
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <Input
                  placeholder={searchPlaceholder}
                  value={inputValue}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="h-9 w-72 truncate rounded-lg border bg-white border-gray-300 px-3 text-sm placeholder:overflow-hidden placeholder:text-ellipsis placeholder:whitespace-nowrap"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="icon"
                  aria-label="Шукати"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full  border border-gray-300 hover:bg-blue-50"
                >
                  <Search className="h-4 w-4" />
                </Button>
              </form>
            </>
          )}
          {showCreateButton && (
            <Button
              variant="outline"
              className="rounded-md border px-3 py-1.5  hover:bg-gray-50"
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
