'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getManufacturersPage,
  type ManufacturerListItem,
  type ManufacturersPageData,
} from '@/actions/admin/manufacturer.action';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type ManufacturersTableProps = {
  initial: ManufacturersPageData;
  search: string;
};

export default function ManufacturersTable({ initial, search }: ManufacturersTableProps) {
  const [items, setItems] = useState<ManufacturerListItem[]>(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [hasMore, setHasMore] = useState(initial.page < initial.totalPages);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef(false);
  const hasMoreRef = useRef(hasMore);
  const nextPageRef = useRef(initial.page + 1);

  const loadMore = useCallback(async () => {
    if (loadingRef.current || !hasMoreRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setFailed(false);

    const pageToLoad = nextPageRef.current;
    try {
      const data = await getManufacturersPage(pageToLoad, search);
      if (data.error) {
        setFailed(true);
        return;
      }

      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const extra = data.items.filter((item) => !seen.has(item.id));
        return extra.length ? [...prev, ...extra] : prev;
      });
      setTotal(data.total);
      nextPageRef.current = pageToLoad + 1;
      hasMoreRef.current = pageToLoad < data.totalPages;
      setHasMore(hasMoreRef.current);
    } catch {
      setFailed(true);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    if (!hasMore || failed || loading) return;
    const node = sentinelRef.current;
    if (!node) return;

    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight + 240) {
      void loadMore();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMore();
        }
      },
      { rootMargin: '240px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, failed, loading, loadMore]);

  return (
    <div className="space-y-4">
      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow className="border-t-0">
              <TableHead className="w-20">ID</TableHead>
              <TableHead className="w-28 text-center">Зображення</TableHead>
              <TableHead>Назва</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="text-muted-foreground">{item.id}</TableCell>
                <TableCell>
                  <div className="flex justify-center">
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.image}
                        alt={item.name}
                        loading="lazy"
                        className="h-8 max-w-16 object-contain"
                      />
                    ) : (
                      <div className="flex h-8 items-center justify-center text-xs text-gray-400">
                        нема фото
                      </div>
                    )}
                  </div>
                </TableCell>
                <TableCell>{item.name}</TableCell>
              </TableRow>
            ))}
            {items.length === 0 && (
              <TableRow className="border-t-0 hover:bg-transparent">
                <TableCell colSpan={3} className="py-6 text-center text-gray-500">
                  {search ? 'Нічого не знайдено' : 'Поки немає виробників'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {hasMore && (
        <div
          ref={sentinelRef}
          className="flex h-10 items-center justify-center text-sm text-gray-500"
        >
          {loading && 'Завантаження…'}
          {failed && !loading && (
            <button
              type="button"
              className="text-blue-600 hover:underline"
              onClick={() => setFailed(false)}
            >
              Спробувати ще
            </button>
          )}
        </div>
      )}

      {total > 0 && (
        <p className="text-sm text-gray-600">
          Показано {items.length} з {total} виробників
        </p>
      )}
    </div>
  );
}
