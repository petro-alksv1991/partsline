import Link from "next/link";
import { SchemeEditor } from "@/components/admin/schemes/SchemeEditor";

export default function NewSchemePage() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">Нова схема</h1>
        <Link
          href="/admin/schemes"
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          ← До списку схем
        </Link>
      </div>
      <SchemeEditor />
    </div>
  );
}
