import Link from "next/link";
import { redirect } from "next/navigation";
import { Megaphone, ClipboardList, KanbanSquare, MessagesSquare, ShieldQuestion, Clock3, Sparkles, Target } from "lucide-react";
import { currentUser } from "@/lib/auth";
import { PLANS } from "@/lib/plans";

export const dynamic = "force-dynamic";

const FEATURES = [
  { icon: Target, title: "Offer and packages", body: "Describe the outcome, set three tiers plus a high anchor, and guarantee the start or the result." },
  { icon: Megaphone, title: "Content cadence", body: "Plan daily short posts, monthly long form and quarterly campaigns, each built to the right structure." },
  { icon: ClipboardList, title: "Scorecard lead forms", body: "Public forms that ask situation, outcome and constraints, and score every lead before you spend time on them." },
  { icon: KanbanSquare, title: "LAPS pipeline", body: "Leads → appointments → presentations → sales, with the weekly time-commitment goal front and centre." },
  { icon: MessagesSquare, title: "Meeting runner", body: "Frame, three baskets, insight, method, anchored options, objections, and a completed outcome. Every time." },
  { icon: ShieldQuestion, title: "Objection library", body: "Log every objection, find your recurring 3–7, and write the best answer once." },
  { icon: Clock3, title: "Trust library", body: "Track the 2–7 hours of content a prospect can spend with you before a call." },
  { icon: Sparkles, title: "Mindset and reps", body: "Reframe the beliefs that stall founders, and count your way to 30–150 sales meetings." },
];

export default async function Landing() {
  if (await currentUser()) redirect("/app");
  return (
    <main className="min-h-dvh bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2 font-semibold"><span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-white">S</span> Salesprint</div>
        <nav className="flex items-center gap-2">
          <Link href="/login" className="btn btn-ghost">Log in</Link>
          <Link href="/signup" className="btn btn-primary">Start free</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-4xl px-6 pb-16 pt-14 text-center">
        <p className="mb-4 inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">For founders who sell, including the quiet ones</p>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">A sales system you can actually run</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
          Turn attention into warm leads, leads into sales, and every sales conversation into the same repeatable process. Built on the framework from Daniel Priestley&apos;s talk on sales systems.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/signup" className="btn btn-primary px-5 py-2.5 text-base">Start free</Link>
          <Link href="/signup?demo=1" className="btn btn-secondary px-5 py-2.5 text-base">Try it with demo data</Link>
        </div>
      </section>

      <section className="border-y border-[var(--line)] bg-[var(--bg)] py-16">
        <div className="mx-auto grid max-w-6xl gap-4 px-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-[var(--line)] bg-white p-5">
              <Icon size={20} className="text-indigo-600" />
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 py-16">
        <h2 className="text-center text-2xl font-semibold">Pricing</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {PLANS.map((p) => (
            <div key={p.key} className="rounded-xl border border-[var(--line)] p-6">
              <div className="flex items-baseline justify-between"><h3 className="text-lg font-semibold">{p.name}</h3><span className="text-2xl font-semibold">{p.price}</span></div>
              <ul className="mt-4 space-y-1 text-sm text-slate-600">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
              <Link href="/signup" className={`btn mt-6 w-full ${p.key === "pro" ? "btn-primary" : "btn-secondary"}`}>{p.key === "pro" ? "Start free, upgrade any time" : "Start free"}</Link>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-[var(--line)] py-8 text-center text-xs text-slate-500">
        Salesprint is independent and not affiliated with Daniel Priestley or his companies.
      </footer>
    </main>
  );
}
