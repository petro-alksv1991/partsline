import Link from 'next/link';

type Props = {
  title: string;
  children: React.ReactNode;
  linkText: string;
  backLink: string;
};

export default function PageEditLayout({ title, linkText, children, backLink }: Props) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold">{title}</h1>
        <Link
          href={backLink}
          className="rounded-md border px-3 py-1.5 text-center whitespace-nowrap hover:bg-gray-50"
        >
          {linkText}
        </Link>
      </div>

      {children}
    </div>
  );
}
