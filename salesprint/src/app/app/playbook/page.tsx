import Link from "next/link";
import { PlayCircle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { chapterUrl, VIDEO_URL } from "@/lib/framework";
import { Screen } from "@/components/page";
import { Card, PageHeader } from "@/components/ui";

type Step = { title: string; seconds: number; body: string; href?: string; app?: string };

const SECTIONS: { title: string; intro: string; steps: Step[] }[] = [
  {
    title: "Foundations",
    intro: "Treat sales like a production line: attention goes in, an enthusiastic sale comes out.",
    steps: [
      { title: "What's a sales system?", seconds: 68, body: "Predictable steps from 'never heard of you' to 'excited to buy', so sales don't depend on you." },
      { title: "Sell it before you build it", seconds: 192, body: "Open a waiting list or pre-sale first. Let what people buy decide what you build.", href: "/app/offer", app: "Offer" },
      { title: "Fix lead generation first", seconds: 350, body: "With warm leads you can fix price, package and process by experimenting. Without them, nothing else works.", href: "/app/forms", app: "Lead forms" },
    ],
  },
  {
    title: "System 1: short form → long form → lead form",
    intro: "Noticed, then known, then chosen.",
    steps: [
      { title: "Short form, long form, lead form", seconds: 424, body: "Short posts win attention, long content wins trust, a form captures the opt-in.", href: "/app/content", app: "Content" },
      { title: "Feed the algorithm", seconds: 505, body: "Every short post says who it's for, the outcome they want, and what you add. Post daily." },
      { title: "Post from a personal brand", seconds: 630, body: "People follow people. Expect about 11 exposures before someone notices you." },
      { title: "Lead with proof", seconds: 692, body: "Long form: proof, then principles, then process, then the lead form ('will this work for me?')." },
      { title: "Batch your content", seconds: 853, body: "One filming day a month. Daily short posts, monthly long form, a quarterly campaign." },
    ],
  },
  {
    title: "System 2: LAPS (leads, appointments, presentations, sales)",
    intro: "Turn an opted-in lead into a sale, one step at a time.",
    steps: [
      { title: "Segment your leads", seconds: 961, body: "Ask situation, desired outcome and constraints. Plan for 50–150 leads per sale.", href: "/app/forms", app: "Lead forms" },
      { title: "Book the appointment", seconds: 1111, body: "A call, an event or a self-guided group. The first sale is their time.", href: "/app/leads", app: "Pipeline" },
      { title: "Present your value", seconds: 1189, body: "Features, benefits, proof, guarantees and options. Help them connect the dots." },
      { title: "Get people to commit time", seconds: 1316, body: "Ten more people a week spending time on your offer changes everything." },
      { title: "Ask what they've already tried", seconds: 1354, body: "And whether they've formed an opinion on what will work." },
      { title: "Earn 2–7 hours of trust", seconds: 1416, body: "Time plus positive interactions, live or recorded.", href: "/app/trust", app: "Trust library" },
    ],
  },
  {
    title: "System 3: the sales conversation",
    intro: "Every meeting follows the same structure.",
    steps: [
      { title: "Learn how people buy", seconds: 1488, body: "Do the one-to-one meetings yourself before you systemise." },
      { title: "Set the frame", seconds: 1669, body: "Rapport and an agenda, as equals.", href: "/app/meetings", app: "Meeting runner" },
      { title: "Fill the three baskets", seconds: 1743, body: "Current reality, desired reality, obstacles and criteria. Don't rush." },
      { title: "Share an insight first", seconds: 1853, body: "Ask permission, then insight → method → solution." },
      { title: "Anchor your price", seconds: 2071, body: "Show the top package first, then the options that fit.", href: "/app/offer?tab=packages", app: "Packages" },
      { title: "Invite every objection", seconds: 2150, body: "'Anything less than perfect?' Your 3–7 recurring objections are data.", href: "/app/objections", app: "Objections" },
      { title: "Discuss and complete", seconds: 2270, body: "Every meeting ends with payment, a booked follow-up, or a note on why not." },
    ],
  },
  {
    title: "Mindset",
    intro: "The beliefs that quietly kill sales efforts within weeks.",
    steps: [
      { title: "Kill your limiting beliefs", seconds: 2345, body: "Sales is a profession, you're in control, and confidence comes from reps.", href: "/app/mindset", app: "Mindset" },
      { title: "If you're still skeptical", seconds: 2443, body: "Replace doubt with ambition: what will you celebrate in 12 months?" },
    ],
  },
];

export default async function PlaybookPage() {
  await requireUser();
  return (
    <Screen coach="dashboard">
      <PageHeader
        title="Playbook"
        subtitle={<>The framework this app implements, summarised from Daniel Priestley&apos;s video &ldquo;How to Build a Sales System That Prints Money&rdquo;. Each step links to the part of the <a href={VIDEO_URL} target="_blank" rel="noreferrer" className="underline">video</a> and to where you do it in the app.</>}
      />
      <div className="space-y-6">
        {SECTIONS.map((s) => (
          <Card key={s.title} title={s.title}>
            <p className="mb-3 text-sm text-[var(--muted)]">{s.intro}</p>
            <ol className="divide-y divide-[var(--line)]">
              {s.steps.map((st) => (
                <li key={st.title} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{st.title}</div>
                    <div className="text-sm text-[var(--muted)]">{st.body}</div>
                  </div>
                  <div className="flex gap-2">
                    {st.href && <Link href={st.href} className="btn btn-secondary btn-sm">Open {st.app}</Link>}
                    <a href={chapterUrl(st.seconds)} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm"><PlayCircle size={14} /> {Math.floor(st.seconds / 60)}:{String(st.seconds % 60).padStart(2, "0")}</a>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        ))}
      </div>
    </Screen>
  );
}
