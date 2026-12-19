import Link from "next/link";
import { signup } from "../actions";

const ERRORS: Record<string, string> = {
  details: "Add your name and a valid email.",
  password: "Use a password of at least 8 characters.",
  taken: "That email already has an account. Log in instead.",
};

export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--bg)] px-4">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2 font-semibold"><span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-white">S</span> Salesprint</Link>
        <form action={signup} className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-6">
          <h1 className="text-lg font-semibold">Create your workspace</h1>
          {sp.error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-900">{ERRORS[sp.error] ?? "Something went wrong."}</p>}
          <label className="block"><span className="label">Your name</span><input name="name" required className="input" autoComplete="name" /></label>
          <label className="block"><span className="label">Email</span><input name="email" type="email" required className="input" autoComplete="email" /></label>
          <label className="block"><span className="label">Password</span><input name="password" type="password" minLength={8} required className="input" autoComplete="new-password" /></label>
          <label className="block"><span className="label">Business or workspace name</span><input name="workspace" className="input" placeholder="Acme Coaching" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="demo" defaultChecked={sp.demo === "1"} /> Fill it with demo data to explore</label>
          <button className="btn btn-primary w-full">Create account</button>
          <p className="text-center text-sm text-[var(--muted)]">Have an account? <Link href="/login" className="underline">Log in</Link></p>
        </form>
      </div>
    </main>
  );
}
