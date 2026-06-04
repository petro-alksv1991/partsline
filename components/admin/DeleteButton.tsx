'use client';

import { Status } from '@/utils/common/status-action.utils';
import { runAdminAction } from '@/utils/admin/admin-action.client';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

interface Props {
  onDelete: () => Promise<unknown>;
}

export default function DeleteButton({ onDelete }: Props) {
  const router = useRouter();

  const onClick = async () => {
    const result: any = await runAdminAction(() => onDelete());

    if (!result) return;

    if (result && result.status === Status.ERROR) {
     // console.error('Remove error', (result as { message?: string }).message);
     toast.error(result.message);
     return;
    }

    router.refresh();
  };

  return (
    <div className="text-blue-600 hover:underline cursor-pointer" onClick={onClick}>
      Видалити
    </div>
  );
}
