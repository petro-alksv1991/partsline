'use client';

import type { ManufacturerListItem } from '@/actions/admin/manufacturer.action';
import { DeleteAction, EditAction, RowActions } from '@/components/admin/RowActions';
import {
  DataTable,
  type DataTableColumn,
  type DataTablePagination,
} from '@/components/common/DataTable';

type ManufacturersTableProps = {
  items: ManufacturerListItem[];
  emptyMessage: string;
  pagination?: DataTablePagination;
  deletingId?: number | null;
  onEdit: (item: ManufacturerListItem) => void;
  onDelete: (id: number) => void;
};

export default function ManufacturersTable({
  items,
  emptyMessage,
  pagination,
  deletingId,
  onEdit,
  onDelete,
}: ManufacturersTableProps) {
  const columns: DataTableColumn<ManufacturerListItem>[] = [
    {
      header: 'ID',
      headerClassName: 'w-10',
      cell: (item) => <span className="text-muted-foreground">{item.id}</span>,
    },
    {
      header: '',
      headerClassName: 'w-28 text-center',
      cell: (item) => (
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
      ),
    },
    {
      header: 'Назва',
      cell: (item) => item.name,
    },
    {
      header: '',
      headerClassName: 'w-px',
      cellClassName: 'text-right',
      cell: (item) => (
        <RowActions>
          <EditAction onClick={() => onEdit(item)} />
          <DeleteAction
            onClick={() => onDelete(item.id)}
            disabled={deletingId === item.id}
          />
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
