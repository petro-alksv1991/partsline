'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { DeleteAction } from '@/components/admin/RowActions';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { runAdminAction } from '@/utils/admin/admin-action.client';
import { Status } from '@/utils/common/status-action.utils';
import { removeScheme } from '@/actions/admin/scheme.action';

export function SchemeDeleteButton({ id, onDeleted }: { id: number; onDeleted?: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function onConfirm() {
    setPending(true);
    const result = await runAdminAction(() => removeScheme(id));
    setPending(false);
    if (!result) return;

    if (result.status !== Status.SUCCESS) {
      toast.error(result.message);
      return;
    }
    setOpen(false);
    onDeleted?.();
    router.refresh();
  }

  return (
    <>
      <DeleteAction onClick={() => setOpen(true)} />
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Видалити схему?"
        description="Схему, її маркери та зображення буде видалено."
        confirmLabel="Видалити"
        pending={pending}
        onConfirm={onConfirm}
      />
    </>
  );
}
