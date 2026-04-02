import Link from "next/link"

export default function BreadCrumbs({ children }) {
    return (
        <nav className="inline-flex items-center gap-1 text-sm text-gray-500">
            <Link href="/" className="hover:underline" aria-label="Home page">
                <svg height="24px" viewBox="0 0 24 24" width="24px" fill="#1f1f1f">
                    <path d="M0 0h24v24H0z" fill="none" />
                    <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
                </svg>
            </Link>
            {children}
        </nav>

    );
}