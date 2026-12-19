import { notFound } from "next/navigation";
import { formBySlug } from "@/lib/data";
import { FORM_KINDS, fitBand } from "@/lib/framework";

export const dynamic = "force-dynamic";

export default async function Thanks({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string>> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const f = formBySlug(slug);
  if (!f) notFound();
  const kind = FORM_KINDS.find((k) => k.key === f.kind) ?? FORM_KINDS[0];
  const score = Number(sp.s);
  const band = Number.isFinite(score) && f.kind === "assessment" ? fitBand(score) : null;
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--bg)] px-4">
      <div className="max-w-md rounded-2xl border border-[var(--line)] bg-white p-8 text-center">
        <div className="text-sm text-[var(--muted)]">{f.workspace_name}</div>
        <h1 className="mt-2 text-xl font-semibold">Thank you</h1>
        <p className="mt-2 text-[var(--muted)]">{kind.thanks}</p>
        {band && (
          <div className="mt-6 rounded-xl bg-indigo-50 p-4">
            <div className="text-xs uppercase tracking-wide text-indigo-700">Your result</div>
            <div className="mt-1 text-3xl font-semibold text-indigo-900">{score}/100</div>
            <div className="text-sm text-indigo-800">{band.label === "Strong fit" ? "You're ready for the next step." : band.label === "Possible fit" ? "You're close. A short call would clarify your next step." : "Start with the free resources; we'll share them by email."}</div>
          </div>
        )}
      </div>
    </main>
  );
}
