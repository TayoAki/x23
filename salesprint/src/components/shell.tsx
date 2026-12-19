"use client";
// The persistent chrome from the wireframe: left rail, module sidebar and bottom bar.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Bell, FileText, Settings, LogOut } from "lucide-react";
import { cx } from "./ui";

export type NavItem = { href: string; label: string; sub: string; step: number; progress: number };

export function LeftRail({ initials, alerts, logout }: { initials: string; alerts: number; logout: (fd: FormData) => void }) {
  const path = usePathname();
  const items = [
    { href: "/app", icon: Home, label: "Home", exact: true },
    { href: "/app/search", icon: Search, label: "Search" },
    { href: "/app/notifications", icon: Bell, label: "Notifications", badge: alerts },
    { href: "/app/playbook", icon: FileText, label: "Playbook" },
    { href: "/app/settings", icon: Settings, label: "Settings" },
  ];
  return (
    <nav aria-label="Main" className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-[var(--line)] bg-white py-3">
      <Link href="/app" className="mb-3 grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white" title="Salesprint">
        S
      </Link>
      {items.map(({ href, icon: Icon, label, exact, badge }) => {
        const active = exact ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            title={label}
            aria-label={label}
            className={cx("relative grid h-10 w-10 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900", active && "bg-indigo-50 text-indigo-700")}
          >
            <Icon size={19} strokeWidth={1.8} />
            {badge ? (
              <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">{badge > 9 ? "9+" : badge}</span>
            ) : null}
          </Link>
        );
      })}
      <div className="flex-1" />
      <form action={logout}>
        <button className="mb-2 grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Log out" aria-label="Log out">
          <LogOut size={17} />
        </button>
      </form>
      <Link href="/app/settings" title="Account" className="grid h-9 w-9 place-items-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">
        {initials}
      </Link>
    </nav>
  );
}

function Ring({ step, progress, active }: { step: number; progress: number; active: boolean }) {
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative grid h-8 w-8 shrink-0 place-items-center">
      <svg width="32" height="32" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="16" cy="16" r={r} fill="none" stroke="#e5e7eb" strokeWidth="3" />
        <circle cx="16" cy="16" r={r} fill="none" stroke={progress >= 1 ? "#10b981" : "#6366f1"} strokeWidth="3" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, progress)))} strokeLinecap="round" />
      </svg>
      <span className={cx("text-xs font-semibold", active ? "text-indigo-700" : "text-slate-600")}>{step}</span>
    </span>
  );
}

export function Sidebar({ items, workspace }: { items: NavItem[]; workspace: string }) {
  const path = usePathname();
  return (
    <aside aria-label="System" className="hidden w-64 shrink-0 flex-col border-r border-[var(--line)] bg-white md:flex">
      <Link href="/app/settings" className="m-3 flex items-center justify-between rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium hover:bg-slate-200">
        <span className="truncate">{workspace}</span>
        <span aria-hidden className="text-slate-400">›</span>
      </Link>
      <div className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Your sales system</div>
      <ul className="flex-1 overflow-y-auto px-2 pb-3">
        {items.map((it) => {
          const active = path.startsWith(it.href);
          return (
            <li key={it.href}>
              <Link href={it.href} className={cx("flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-slate-50", active && "bg-indigo-50/70")}>
                <Ring step={it.step} progress={it.progress} active={active} />
                <span className="min-w-0">
                  <span className={cx("block truncate text-sm font-medium", active && "text-indigo-800")}>{it.label}</span>
                  <span className="block truncate text-xs text-[var(--muted)]">{it.sub}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

export function BottomBar({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  return (
    <footer className="flex h-8 shrink-0 items-center justify-between border-t border-[var(--line)] bg-white px-3 text-xs text-[var(--muted)]">
      <div className="flex items-center gap-3">{left}</div>
      <div className="flex items-center gap-3">{right}</div>
    </footer>
  );
}
