// One screen of the app: the tab strip, the main content and the right-hand coach panel.
import Link from "next/link";
import type { ReactNode } from "react";
import { PlayCircle, CheckCircle2, Lightbulb } from "lucide-react";
import { COACH, chapterUrl } from "@/lib/framework";
import { cx } from "./ui";

export type Tab = { key: string; label: string; href: string };

export function Tabs({ tabs, active }: { tabs: Tab[]; active: string }) {
  if (!tabs.length) return null;
  return (
    <div role="tablist" className="flex shrink-0 border-b border-[var(--line)] bg-white">
      {tabs.map((t) => (
        <Link
          key={t.key}
          role="tab"
          aria-selected={t.key === active}
          href={t.href}
          className={cx(
            "flex-1 border-r border-[var(--line)] px-4 py-2.5 text-center text-sm font-medium transition last:border-r-0",
            t.key === active ? "bg-slate-100 text-slate-900 shadow-[inset_0_-2px_0_var(--accent)]" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800",
          )}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function CoachPanel({ module, extra }: { module: keyof typeof COACH | string; extra?: ReactNode }) {
  const c = COACH[module] ?? COACH.dashboard;
  return (
    <aside aria-label="Coach" className="hidden w-72 shrink-0 overflow-y-auto border-l border-[var(--line)] bg-white p-4 xl:block">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Coach</div>
      <h2 className="mt-1 text-sm font-semibold">{c.title}</h2>
      <div className="mt-3 rounded-lg border border-[var(--line)] p-3">
        <ul className="space-y-2">
          {c.checklist.map((x) => (
            <li key={x} className="flex gap-2 text-sm text-slate-700">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-indigo-400" />
              <span>{x}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Watch this part</div>
      <a
        href={chapterUrl(c.chapter.seconds)}
        target="_blank"
        rel="noreferrer"
        className="mt-2 grid aspect-video place-items-center rounded-lg border border-[var(--line)] bg-[linear-gradient(135deg,#eef2ff,#f8fafc)] text-indigo-700 transition hover:border-indigo-300"
      >
        <span className="flex flex-col items-center gap-1 text-center text-xs font-medium">
          <PlayCircle size={28} strokeWidth={1.5} />
          {c.chapter.label}
          <span className="text-[10px] text-slate-500">Opens the video at this chapter</span>
        </span>
      </a>
      <ul className="mt-5 space-y-2">
        {c.tips.map((t) => (
          <li key={t} className="flex gap-2 text-sm text-slate-600">
            <Lightbulb size={15} className="mt-0.5 shrink-0 text-amber-500" />
            <span>{t}</span>
          </li>
        ))}
      </ul>
      {extra && <div className="mt-5">{extra}</div>}
    </aside>
  );
}

export function Screen({ tabs = [], active = "", coach, coachExtra, children }: { tabs?: Tab[]; active?: string; coach: string; coachExtra?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <Tabs tabs={tabs} active={active} />
        <div className="min-h-0 flex-1 overflow-y-auto p-6">{children}</div>
      </div>
      <CoachPanel module={coach} extra={coachExtra} />
    </div>
  );
}

export function tabsFor(base: string, list: [string, string][]): Tab[] {
  return list.map(([key, label]) => ({ key, label, href: `${base}?tab=${key}` }));
}

export function pickTab(tab: string | string[] | undefined, allowed: string[]): string {
  const t = Array.isArray(tab) ? tab[0] : tab;
  return t && allowed.includes(t) ? t : allowed[0]!;
}
