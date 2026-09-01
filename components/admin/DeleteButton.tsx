'use client';

import { useState } from 'react';
import { Status } from '@/utils/common/status-action.utils';
import { runAdminAction } from '@/utils/admin/admin-action.client';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { DeleteAction } from '@/components/admin/RowActions';

interface Props {
  onDelete: () => Promise<unknown>;
}

export default function DeleteButton({ onDelete }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const onClick = async () => {
    setPending(true);
    const result: any = await runAdminAction(() => onDelete());
    setPending(false);

    if (!result) return;

    if (result && result.status === Status.ERROR) {
     toast.error(result.message);
     return;
    }

    router.refresh();
  };

  return <DeleteAction onClick={onClick} disabled={pending} />;
}
