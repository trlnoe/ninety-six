"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Grid3X3, Mic, RefreshCw } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Bài học", icon: BookOpen },
  { href: "/pronunciation", label: "Phát âm IPA", icon: Mic },
  { href: "/review", label: "Ôn tập", icon: RefreshCw },
  { href: "/word-map", label: "Bản đồ 5.062 từ", icon: Grid3X3 },
];

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm">
            96%
          </span>
          <div>
            <div className="text-base font-bold tracking-tight text-slate-900">Ninety-Six</div>
            <div className="text-[11px] text-slate-500">5.000 từ · 96% tiếng Anh giao tiếp</div>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
