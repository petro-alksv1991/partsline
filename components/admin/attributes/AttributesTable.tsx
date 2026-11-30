'use client';

import type { AttributeListItem } from '@/actions/admin/attribute.action';
import { DeleteAction, EditAction, RowActions } from '@/components/admin/RowActions';
import { DataTable, type DataTableColumn, type DataTablePagination } from '@/components/common/DataTable';

type AttributesTableProps = {
  items: AttributeListItem[];
  emptyMessage: string;
  pagination?: DataTablePagination;
  deletingId?: number | null;
  onEdit: (item: AttributeListItem) => void;
  onDelete: (item: AttributeListItem) => void;
};

function termPreview(item: AttributeListItem) {
  if (item.termCount === 0) return 'Немає значень';
  const hidden = item.termCount - item.termPreview.length;
  const names = item.termPreview.join(', ');
  return hidden > 0 ? `${names} +${hidden}` : names;
}

export default function AttributesTable({
  items,
  emptyMessage,
  pagination,
  deletingId,
  onEdit,
  onDelete,
}: AttributesTableProps) {
  const columns: DataTableColumn<AttributeListItem>[] = [
    {
      header: 'Фільтр',
      cell: (item) => (
        <div className="flex flex-col gap-0.5">
          <span>{item.name}</span>
          <span className="text-xs text-muted-foreground">{item.slug}</span>
        </div>
      ),
    },
    {
      header: 'Значення',
      cell: (item) => <span className="text-muted-foreground">{termPreview(item)}</span>,
    },
    {
      header: 'Товарів',
      headerClassName: 'w-24',
      cell: (item) => item.productCount,
    },
    {
      header: '',
      headerClassName: 'w-px',
      cellClassName: 'text-right',
      cell: (item) => (
        <RowActions>
          <EditAction href={`/admin/attributes/${item.id}`}>Значення</EditAction>
          <EditAction onClick={() => onEdit(item)} />
          <DeleteAction onClick={() => onDelete(item)} disabled={deletingId === item.id} />
        </RowActions>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={items}
      emptyMessage={emptyMessage}
      pagination={pagination}
      getRowKey={(item) => item.id}
    />
  );
}
