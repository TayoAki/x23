// Email + password accounts, scrypt hashes, and a stateless HMAC-signed session cookie.
import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { get, run, id, now, sessionSecret, tx } from "./db";
import { seedWorkspace } from "./seed";

const COOKIE = "sp_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export type User = { id: string; email: string; name: string; workspace_id: string };
export type Workspace = {
  id: string;
  name: string;
  plan: string;
  goal_12m: string | null;
  weekly_time_goal: number;
  meetings_goal: number;
  beliefs: string;
  stripe_customer_id: string | null;
};

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const hash = crypto.scryptSync(pw, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(hashHex, "hex");
  return expected.length === hash.length && crypto.timingSafeEqual(expected, hash);
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

export function makeToken(userId: string): string {
  const body = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readToken(token: string | undefined): string | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  if (expected.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof uid !== "string" || typeof exp !== "number" || exp < Date.now()) return null;
    return uid;
  } catch {
    return null;
  }
}

export async function setSession(userId: string) {
  (await cookies()).set(COOKIE, makeToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const uid = readToken((await cookies()).get(COOKIE)?.value);
  if (!uid) return null;
  return get<User>("SELECT id, email, name, workspace_id FROM users WHERE id = ?", uid) ?? null;
}

/** For pages and actions inside the app: the signed-in user and their workspace, or a redirect. */
export async function requireUser(): Promise<{ user: User; ws: Workspace }> {
  const user = await currentUser();
  if (!user) redirect("/login");
  const ws = get<Workspace>("SELECT * FROM workspaces WHERE id = ?", user.workspace_id);
  if (!ws) redirect("/login");
  return { user, ws };
}

export const normEmail = (e: string) => e.trim().toLowerCase();

export function createAccount({ name, email, password, workspace, demo }: { name: string; email: string; password: string; workspace: string; demo: boolean }): string {
  return tx(() => {
    const wsId = id();
    const userId = id();
    run("INSERT INTO workspaces (id, name, created_at) VALUES (?, ?, ?)", wsId, workspace, now());
    run(
      "INSERT INTO users (id, email, name, password_hash, workspace_id, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      userId,
      normEmail(email),
      name,
      hashPassword(password),
      wsId,
      now(),
    );
    seedWorkspace(wsId, { demo });
    return userId;
  });
}
