"use server";
import { redirect } from "next/navigation";
import { get } from "@/lib/db";
import { createAccount, verifyPassword, setSession, clearSession, normEmail } from "@/lib/auth";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function signup(fd: FormData) {
  const name = s(fd, "name");
  const email = s(fd, "email");
  const password = String(fd.get("password") ?? "");
  const workspace = s(fd, "workspace") || `${name || "My"} workspace`;
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect("/signup?error=details");
  if (password.length < 8) redirect("/signup?error=password");
  if (get("SELECT id FROM users WHERE email = ?", normEmail(email))) redirect("/signup?error=taken");
  const userId = createAccount({ name, email, password, workspace, demo: fd.get("demo") === "on" });
  await setSession(userId);
  redirect("/app");
}

export async function login(fd: FormData) {
  const email = normEmail(s(fd, "email"));
  const password = String(fd.get("password") ?? "");
  const user = get<{ id: string; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = ?", email);
  if (!user || !verifyPassword(password, user.password_hash)) redirect("/login?error=1");
  await setSession(user.id);
  redirect("/app");
}

export async function logout() {
  await clearSession();
  redirect("/");
}
