"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  {
    href: "/",
    label: "Gruplar",
    icon: (
      <path d="M4 20v-1a6 6 0 0 1 6-6h.5a6 6 0 0 1 6 6v1M14.5 7.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3.5 9.9a4.5 4.5 0 0 1 2-8.34M16 4.6a3 3 0 0 1 0 5.8" />
    ),
  },
  {
    href: "/activity",
    label: "Hareketler",
    icon: <path d="M3 12h4l2.5-7 4 14L16 12h5" />,
  },
  {
    href: "/account",
    label: "Hesabım",
    icon: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M5 20c1.5-3.5 4-5 7-5s5.5 1.5 7 5" />
      </>
    ),
  },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur border-t border-zinc-200 dark:border-zinc-800">
      <div className="max-w-lg mx-auto flex pb-safe">
        {TABS.map((tab) => {
          const active =
            tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex-1 flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                active
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-zinc-400 dark:text-zinc-500"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={active ? 2.2 : 1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-6 h-6"
              >
                {tab.icon}
              </svg>
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function PageHeader({
  title,
  back,
  right,
}: {
  title: React.ReactNode;
  back?: string;
  right?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 pt-safe bg-background/90 backdrop-blur border-b border-zinc-200/60 dark:border-zinc-800">
      <div className="max-w-lg mx-auto flex items-center gap-2 h-14 px-4">
        {back && (
          <Link
            href={back}
            className="-ml-2 w-9 h-9 flex items-center justify-center rounded-full active:bg-zinc-100 dark:active:bg-zinc-800"
            aria-label="Geri"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>
        )}
        <h1 className="flex-1 truncate font-semibold">{title}</h1>
        {right}
      </div>
    </header>
  );
}
