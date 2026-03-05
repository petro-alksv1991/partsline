"use client";
import { useRouter } from "next/navigation";

interface Props {
  onDelete: () => Promise<unknown>;
}

export default function DeleteButton({ onDelete }: Props) {
  const router = useRouter();

  const onClick = async () => {
    try {
      const result: any = await onDelete();
      if (result && result.message) {
        console.error("Remove error", (result as { message?: string }).message);
      }
    } catch (e: unknown) {
      console.error("Remove error", e instanceof Error ? e.message : e);
    }
    router.refresh();
  };

  return (
    <div
      className="text-blue-600 hover:underline cursor-pointer"
      onClick={onClick}
    >
      Видалити
    </div>
  );
}
