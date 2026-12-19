import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { leads } from "@/lib/data";

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Quote everything; neutralise spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const rows = leads(user.workspace_id);
  const header = ["name", "email", "stage", "fit_score", "minutes_committed", "source", "next_step", "next_step_at", "value", "created_at", "answers"];
  const lines = [header.join(",")];
  for (const l of rows) {
    const answers = Object.values(JSON.parse(l.answers || "{}")).join(" | ");
    lines.push([l.name, l.email, l.stage, l.fit_score, l.minutes_committed, l.source, l.next_step, l.next_step_at, (l.value_cents / 100).toFixed(2), l.created_at, answers].map(cell).join(","));
  }
  return new NextResponse(lines.join("\n") + "\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
