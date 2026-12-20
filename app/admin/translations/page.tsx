'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { EditAction, RowActions } from '@/components/admin/RowActions';
import { useTranslationsModal } from '@/components/admin/TranslationsDialog';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';
import PageLayout from '@/components/common/layout/PageLayout';
import { Button } from '@/components/ui/button';
import {
  getTranslationsOverview,
  type TranslationOverviewItem,
  type TranslationsOverview,
} from '@/actions/admin/translation.action';
import { handleAdminActionResult } from '@/utils/admin/admin-action.client';
import {
  TRANSLATABLE_ENTITIES,
  TRANSLATION_LOCALES,
  TRANSLATION_LOCALE_LABELS,
  type TranslatableEntity,
} from '@/validators/translation.schema';

const MODULE_LABELS: Record<TranslatableEntity, string> = {
  category: 'Категорії',
  serviceType: 'Типи послуг',
  maintenanceCategory: 'Категорії ТО',
};

function parseModule(value: string | null): TranslatableEntity {
  return TRANSLATABLE_ENTITIES.find((item) => item === value) ?? 'category';
}

function buildHref(entity: TranslatableEntity, page = 1, search = '') {
  const params = new URLSearchParams();
  if (entity !== 'category') params.set('entity', entity);
  if (page > 1) params.set('page', String(page));
  if (search) params.set('search', search);
  const qs = params.toString();
  return `/admin/translations${qs ? `?${qs}` : ''}`;
}

export default function TranslationsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const entity = parseModule(searchParams.get('entity'));
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
  const search = searchParams.get('search')?.trim() ?? '';

  const queryKey = `${entity}|${page}|${search}`;
  const [data, setData] = useState<TranslationsOverview | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const loading = loadedKey !== `${queryKey}|${reloadToken}`;

  const reload = useCallback(() => setReloadToken((t) => t + 1), []);
  const openTranslations = useTranslationsModal(reload);

  useEffect(() => {
    let cancelled = false;
    const key = `${queryKey}|${reloadToken}`;
    getTranslationsOverview(entity, page, search).then(async (result) => {
      if (cancelled) return;
      if ('status' in result) {
        await handleAdminActionResult(result);
        return;
      }
      setData(result);
      setLoadedKey(key);
    });
    return () => {
      cancelled = true;
    };
  }, [entity, page, search, queryKey, reloadToken]);

  const hasParent = entity !== 'serviceType';

  const columns: DataTableColumn<TranslationOverviewItem>[] = [
    {
      header: 'Назва (FR)',
      cell: (item) =>
        item.parentName ? (
          <span>
            <span className="text-muted-foreground">{item.parentName} → </span>
            {item.name}
          </span>
        ) : (
          <span className="font-medium">{item.name}</span>
        ),
    },
    ...TRANSLATION_LOCALES.map<DataTableColumn<TranslationOverviewItem>>((locale) => ({
      header: TRANSLATION_LOCALE_LABELS[locale],
      cell: (item) =>
        item.translations[locale] ?? <span className="text-muted-foreground">—</span>,
    })),
    {
      header: '',
      headerClassName: 'w-32',
      cell: (item) => (
        <RowActions>
          <EditAction onClick={() => openTranslations(entity, item)}>Перекласти</EditAction>
        </RowActions>
      ),
    },
  ];

  const pagination: DataTablePagination | undefined = data
    ? {
        page,
        totalPages: data.totalPages,
        total: data.total,
        pageSize: data.pageSize,
        pageHref: (p) => buildHref(entity, p, search),
      }
    : undefined;

  return (
    <PageLayout
      title="Переклади"
      showSearch={true}
      searchPlaceholder="Пошук за назвою"
      searchValue={search}
      onSearch={(value) => router.push(buildHref(entity, 1, value.trim()))}
      showCreateButton={false}
    >
      <div className="flex flex-wrap gap-2">
        {TRANSLATABLE_ENTITIES.map((item) => (
          <Button
            key={item}
            type="button"
            size="sm"
            variant={item === entity ? 'default' : 'outline'}
            onClick={() => router.push(buildHref(item))}
          >
            {MODULE_LABELS[item]}
          </Button>
        ))}
      </div>

      <p className="text-sm text-muted-foreground">
        Основна мова сайту — французька. Тут задаються переклади назв
        {hasParent ? ' (разом із підкатегоріями)' : ''} на інші мови.
      </p>

      <div className="relative">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-md bg-white/70">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
          </div>
        )}
        <DataTable
          columns={columns}
          data={data?.items ?? []}
          emptyMessage={search ? 'Нічого не знайдено' : 'Поки немає записів'}
          pagination={pagination}
          getRowKey={(item) => item.id}
        />
      </div>
    </PageLayout>
  );
}
