import Link from "next/link";
import { AlertCircle, Info } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { notices } from "@/lib/data";
import { Screen } from "@/components/page";
import { PageHeader, Empty } from "@/components/ui";

export default async function NotificationsPage() {
  const { ws } = await requireUser();
  const list = notices(ws.id);
  return (
    <Screen coach="leads">
      <PageHeader title="Notifications" subtitle="Follow-ups that are due, strong leads waiting for an appointment, and days with nothing posted." />
      {!list.length ? (
        <Empty title="You're all caught up" />
      ) : (
        <ul className="space-y-2">
          {list.map((n) => (
            <li key={n.id}>
              <Link href={n.href} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-white p-3 hover:border-slate-300">
                {n.tone === "urgent" ? <AlertCircle size={18} className="shrink-0 text-rose-500" /> : <Info size={18} className="shrink-0 text-indigo-500" />}
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{n.title}</span>
                  <span className="block text-xs text-[var(--muted)]">{n.detail}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
