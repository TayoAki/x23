import Link from "next/link";
import type { ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({ children, className, title, action }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx("rounded-xl border border-[var(--line)] bg-white", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
          <h3 className="text-sm font-semibold">{title}</h3>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** The wireframe's image card: a picture-like header block, then a value and caption. */
export function StatCard({ label, value, caption, icon, tone = "neutral", href }: { label: string; value: ReactNode; caption?: ReactNode; icon?: ReactNode; tone?: "neutral" | "good" | "warn" | "bad"; href?: string }) {
  const tones = { neutral: "bg-slate-50 text-slate-500", good: "bg-emerald-50 text-emerald-600", warn: "bg-amber-50 text-amber-600", bad: "bg-rose-50 text-rose-600" };
  const body = (
    <div className="h-full rounded-xl border border-[var(--line)] bg-white p-4 transition hover:border-slate-300">
      <div className={cx("mb-3 grid h-10 w-10 place-items-center rounded-lg", tones[tone])}>{icon}</div>
      <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {caption && <div className="mt-1 text-xs text-[var(--muted)]">{caption}</div>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" | "accent" | "hot" | "cold" }) {
  const tones: Record<string, string> = {
    neutral: "bg-slate-100 text-slate-700",
    good: "bg-emerald-100 text-emerald-800",
    warn: "bg-amber-100 text-amber-800",
    bad: "bg-rose-100 text-rose-800",
    accent: "bg-indigo-100 text-indigo-800",
    hot: "bg-emerald-100 text-emerald-800",
    cold: "bg-slate-100 text-slate-600",
  };
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

export function Progress({ value, max, tone = "accent" }: { value: number; max: number; tone?: "accent" | "good" | "warn" }) {
  const pct = Math.max(0, Math.min(100, max ? (value / max) * 100 : 0));
  const color = { accent: "bg-indigo-500", good: "bg-emerald-500", warn: "bg-amber-500" }[tone];
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <div className={cx("h-full rounded-full", color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** The wireframe's bottom callout: avatar, two lines of text, a button. */
export function Callout({ title, detail, href, cta, initials = "→" }: { title: string; detail: string; href: string; cta: string; initials?: string }) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-4 rounded-xl border border-[var(--line)] bg-white p-4">
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-indigo-50 text-sm font-semibold text-indigo-700">{initials}</div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">Next best action</div>
        <div className="truncate font-semibold">{title}</div>
        <div className="truncate text-sm text-[var(--muted)]">{detail}</div>
      </div>
      <Link href={href} className="btn btn-primary">
        {cta}
      </Link>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--line)] bg-white/60 p-8 text-center">
      <div className="font-semibold">{title}</div>
      {children && <div className="mt-1 text-sm text-[var(--muted)]">{children}</div>}
    </div>
  );
}

export function Notice({ children, tone = "good" }: { children: ReactNode; tone?: "good" | "bad" | "warn" }) {
  const tones = { good: "border-emerald-200 bg-emerald-50 text-emerald-900", bad: "border-rose-200 bg-rose-50 text-rose-900", warn: "border-amber-200 bg-amber-50 text-amber-900" };
  return <div className={cx("mb-4 rounded-lg border px-3 py-2 text-sm", tones[tone])}>{children}</div>;
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint mt-1 block">{hint}</span>}
    </label>
  );
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function ago(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days}d ago`;
}
