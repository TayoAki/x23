import Link from "next/link";
import { login } from "../actions";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--bg)] px-4">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2 font-semibold"><span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-white">S</span> Salesprint</Link>
        <form action={login} className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-6">
          <h1 className="text-lg font-semibold">Log in</h1>
          {sp.error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-900">That email and password don&apos;t match.</p>}
          <label className="block"><span className="label">Email</span><input name="email" type="email" required className="input" autoComplete="email" /></label>
          <label className="block"><span className="label">Password</span><input name="password" type="password" required className="input" autoComplete="current-password" /></label>
          <button className="btn btn-primary w-full">Log in</button>
          <p className="text-center text-sm text-[var(--muted)]">New here? <Link href="/signup" className="underline">Create an account</Link></p>
        </form>
      </div>
    </main>
  );
}
