import { ChevronRight, Settings } from 'lucide-react';

type SelectedServicesNoticeProps = {
  names: string | null;
};

export function SelectedServicesNotice({ names }: SelectedServicesNoticeProps) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-red-100 bg-[#fff6f6] px-3.5 py-3 shadow-sm sm:px-4 sm:py-3.5">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-brand-red shadow-sm ring-1 ring-red-100">
        <Settings className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-gray-500 sm:text-sm">Services sélectionnés :</p>
        {names && (
          <p className="text-sm leading-snug font-semibold text-gray-900 sm:text-[15px]">{names}</p>
        )}
      </div>
      <ChevronRight className="size-5 shrink-0 text-gray-400" aria-hidden />
    </div>
  );
}
