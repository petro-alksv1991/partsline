'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { runAdminAction } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import {
  searchSchemeCrossCodes,
  type SchemeCrossCodeOption,
} from '@/actions/admin/scheme.action';

type Props = {
  excludeIds: number[];
  onPick: (option: SchemeCrossCodeOption) => void;
};

export function CrossCodePicker({ excludeIds, onPick }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SchemeCrossCodeOption[]>([]);
  const [loading, setLoading] = useState(false);

  const q = query.trim();

  useEffect(() => {
    if (!q) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      const result = await runAdminAction(() => searchSchemeCrossCodes(q));
      setLoading(false);
      if (cancelled) return;
      setResults(
        result?.status === Status.SUCCESS && 'data' in result
          ? (result.data as SchemeCrossCodeOption[])
          : [],
      );
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);

  const visible = q ? results.filter((r) => !excludeIds.includes(r.id)) : [];

  return (
    <div className="space-y-1">
      <div className="relative">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Пошук крос-коду, напр. wk6044"
        />
        {q && loading && <Spinner className="absolute top-1/2 right-2 -translate-y-1/2" />}
      </div>
      {q && !loading && visible.length === 0 && (
        <p className="px-1 text-xs text-muted-foreground">Нічого не знайдено</p>
      )}
      {visible.length > 0 && (
        <ul className="max-h-56 overflow-y-auto rounded-md border bg-white">
          {visible.map((option) => (
            <li key={option.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(option);
                  setQuery('');
                }}
                className="w-full px-2 py-1.5 text-left text-sm hover:bg-muted"
              >
                <span className="font-medium">{option.crossCode}</span>
                <span className="text-muted-foreground"> — {option.product.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
