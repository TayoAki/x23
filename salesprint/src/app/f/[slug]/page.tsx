import { notFound } from "next/navigation";
import { formBySlug, questions } from "@/lib/data";
import { submitPublicForm } from "../actions";

export const dynamic = "force-dynamic";

export default async function PublicForm({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string>> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const f = formBySlug(slug);
  if (!f) notFound();
  const qs = questions(f.id);
  return (
    <main className="min-h-dvh bg-[var(--bg)] px-4 py-12">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 text-sm font-medium text-[var(--muted)]">{f.workspace_name}</div>
        <h1 className="text-2xl font-semibold tracking-tight">{f.title}</h1>
        {f.intro && <p className="mt-2 text-[var(--muted)]">{f.intro}</p>}
        {!f.active ? (
          <p className="mt-8 rounded-lg border border-[var(--line)] bg-white p-4 text-sm">This form isn&apos;t accepting answers right now.</p>
        ) : (
          <form action={submitPublicForm} className="mt-8 space-y-6 rounded-2xl border border-[var(--line)] bg-white p-6">
            {sp.error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-900">{sp.error === "details" ? "Please add your name and a valid email." : "Please answer every question."}</p>}
            <input type="hidden" name="slug" value={f.slug} />
            <div className="hidden" aria-hidden>
              <label>Company website<input name="company_website" tabIndex={-1} autoComplete="off" /></label>
            </div>
            {qs.map((q, i) => (
              <fieldset key={q.id}>
                <legend className="mb-2 text-sm font-semibold">{i + 1}. {q.label}</legend>
                <div className="space-y-2">
                  {q.options.map((o, j) => (
                    <label key={j} className="flex cursor-pointer items-center gap-3 rounded-lg border border-[var(--line)] px-3 py-2 text-sm has-[:checked]:border-indigo-400 has-[:checked]:bg-indigo-50/60">
                      <input type="radio" name={`q_${q.id}`} value={j} required />
                      {o.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><span className="label">Your name</span><input name="name" required className="input" autoComplete="name" /></label>
              <label className="block"><span className="label">Email</span><input name="email" type="email" required className="input" autoComplete="email" /></label>
            </div>
            <button className="btn btn-primary w-full">Submit</button>
            <p className="text-center text-xs text-[var(--muted)]">By submitting, you agree to {f.workspace_name} contacting you about this.</p>
          </form>
        )}
      </div>
    </main>
  );
}
