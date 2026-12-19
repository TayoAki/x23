import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { metrics, notices, forms, objections, offer } from "@/lib/data";
import { TARGETS } from "@/lib/framework";
import { LeftRail, Sidebar, BottomBar, type NavItem } from "@/components/shell";
import { initials } from "@/components/ui";
import { logout } from "../(auth)/actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, ws } = await requireUser();
  const m = metrics(ws.id);
  const o = offer(ws.id);
  const fs = forms(ws.id);
  const obj = objections(ws.id).filter((x) => x.response);
  const beliefs = JSON.parse(ws.beliefs || "{}") as Record<string, boolean>;
  const offerReady = o && o.promise && !/^The outcome you deliver/.test(o.promise) ? 1 : 0.4;
  const items: NavItem[] = [
    { href: "/app/offer", label: "Offer", sub: o ? o.name : "Sell it before you build it", step: 1, progress: offerReady },
    { href: "/app/content", label: "Content", sub: `${m.shortDays}/7 days posted this week`, step: 2, progress: m.shortDays / 7 },
    { href: "/app/forms", label: "Lead forms", sub: `${fs.length} form${fs.length === 1 ? "" : "s"} · ${m.leadsWeek} leads this week`, step: 3, progress: fs.length ? Math.min(1, m.leadsWeek / 10) : 0 },
    { href: "/app/leads", label: "Pipeline", sub: `${m.total} leads · ${m.sales} sales`, step: 4, progress: Math.min(1, m.commitsWeek / ws.weekly_time_goal) },
    { href: "/app/meetings", label: "Meetings", sub: `${m.meetingsDone} of ${ws.meetings_goal} reps`, step: 5, progress: m.meetingsDone / ws.meetings_goal },
    { href: "/app/objections", label: "Objections", sub: `${obj.length} with a best answer`, step: 6, progress: Math.min(1, obj.length / 3) },
    { href: "/app/trust", label: "Trust library", sub: `${m.trustHours}h of ${TARGETS.trustHoursMin}–${TARGETS.trustHoursMax}h`, step: 7, progress: m.trustHours / TARGETS.trustHoursMin },
    { href: "/app/mindset", label: "Mindset", sub: ws.goal_12m ? "12-month goal set" : "Set your 12-month goal", step: 8, progress: (Number(Boolean(ws.goal_12m)) + Object.values(beliefs).filter(Boolean).length) / 4 },
  ];
  const alerts = notices(ws.id).filter((n) => n.tone === "urgent").length;
  return (
    <div className="flex h-dvh flex-col">
      <div className="flex min-h-0 flex-1">
        <LeftRail initials={initials(user.name)} alerts={alerts} logout={logout} />
        <Sidebar items={items} workspace={ws.name} />
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </div>
      <BottomBar
        left={
          <>
            <span className="font-medium text-slate-700">{ws.name}</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 uppercase">{ws.plan}</span>
            <span>Signed in as {user.email}</span>
          </>
        }
        right={
          <>
            <Link href="/app/playbook" className="hover:text-slate-800">Playbook</Link>
            <Link href="/app/settings?tab=billing" className="hover:text-slate-800">Billing</Link>
            <span>v0.1</span>
          </>
        }
      />
    </div>
  );
}
