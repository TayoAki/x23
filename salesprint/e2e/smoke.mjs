// End-to-end smoke test: starts the production server on a throwaway database and drives a real
// browser through signup → public lead form → pipeline → meeting → sale, plus billing, export,
// search, auth guards and the Stripe webhook signature check.
// Usage: npm run build && node e2e/smoke.mjs [--shots DIR]
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const shotsDir = process.argv.includes("--shots") ? path.resolve(process.argv[process.argv.indexOf("--shots") + 1]) : null;
const PORT = 3100 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "salesprint-e2e-"));
const WEBHOOK_SECRET = "whsec_test_" + crypto.randomBytes(8).toString("hex");

let passed = 0;
async function step(name, fn) {
  try { await fn(); passed++; console.log(`PASS: ${name}`); }
  catch (e) { console.log(`FAIL: ${name}\n    ${String(e.message).split("\n").slice(0, 6).join("\n    ")}`); throw e; }
}

const server = spawn(path.join(ROOT, "node_modules/.bin/next"), ["start", "-p", String(PORT), "-H", "127.0.0.1"], {
  cwd: ROOT,
  env: { ...process.env, DATA_DIR, INSECURE_COOKIES: "1", STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, APP_URL: BASE, NODE_NO_WARNINGS: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));
for (let i = 0; i < 60; i++) {
  try { if ((await fetch(BASE)).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 500));
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shotsDir ? 2 : 1 });
const page = await ctx.newPage();
const shot = async (name, p = page) => { if (shotsDir) { fs.mkdirSync(shotsDir, { recursive: true }); await p.screenshot({ path: path.join(shotsDir, `${name}.png`) }); } };
const email = `founder+${Date.now()}@example.com`;
let exitCode = 0;

try {
  await step("auth guard: /app without a session redirects to /login", async () => {
    const r = await fetch(`${BASE}/app`, { redirect: "manual" });
    assert.ok([303, 307, 302].includes(r.status), `status ${r.status}`);
    assert.match(r.headers.get("location") || "", /\/login/);
    const csv = await fetch(`${BASE}/api/export`);
    assert.equal(csv.status, 401);
  });

  await step("landing → sign up (no demo data) → dashboard with the wireframe layout", async () => {
    await page.goto(BASE);
    await shot("01-landing");
    await page.getByRole("link", { name: "Start free" }).first().click();
    await page.fill('input[name="name"]', "Dana Founder");
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', "correct-horse-battery");
    await page.fill('input[name="workspace"]', "Dana Coaching");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL(`${BASE}/app`);
    for (const label of ["Main", "System", "Coach"]) assert.ok(await page.getByRole("complementary", { name: label }).or(page.getByRole("navigation", { name: label })).count(), `missing ${label}`);
    assert.equal(await page.getByRole("tab").count(), 3);
    await page.getByText("Next best action").waitFor();
    assert.ok(await page.locator("footer").getByText("Dana Coaching").count());
  });

  await step("wrong password is refused; duplicate signup is refused", async () => {
    const c2 = await browser.newContext();
    const p2 = await c2.newPage();
    await p2.goto(`${BASE}/login`);
    await p2.fill('input[name="email"]', email);
    await p2.fill('input[name="password"]', "wrong-password");
    await p2.getByRole("button", { name: "Log in" }).click();
    await p2.getByText("don't match").waitFor();
    await p2.goto(`${BASE}/signup`);
    await p2.fill('input[name="name"]', "Other");
    await p2.fill('input[name="email"]', email.toUpperCase());
    await p2.fill('input[name="password"]', "another-password");
    await p2.getByRole("button", { name: "Create account" }).click();
    await p2.getByText("already has an account").waitFor();
    await c2.close();
  });

  let publicUrl;
  await step("lead forms: the starter scorecard has a public link with 3 segmentation questions", async () => {
    await page.goto(`${BASE}/app/forms?tab=edit`);
    publicUrl = await page.locator('a[href^="/f/"]').first().getAttribute("href");
    assert.match(publicUrl, /^\/f\/[a-z0-9x]+$/);
    assert.equal(await page.getByText(/^Question \d/).count(), 3);
  });

  await step("public form: an anonymous prospect submits and gets an assessment result", async () => {
    const anon = await browser.newContext({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: shotsDir ? 2 : 1 });
    const p = await anon.newPage();
    await p.goto(BASE + publicUrl);
    await shot("05-public-form", p);
    await p.getByText("Established and ready to scale").click();
    await p.getByText("A clear result in the next 3–6 months").click();
    await p.getByText("Getting the right outcome matters more than the budget").click();
    await p.fill('input[name="name"]', "Pat Prospect");
    await p.fill('input[name="email"]', "pat@example.com");
    await p.getByRole("button", { name: "Submit" }).click();
    await p.getByText("Your result", { exact: true }).waitFor();
    assert.ok(await p.getByText("100/100").count(), "20 base + 30 + 30 + 30 = 110, capped at 100");
    // a tight-budget prospect scores low
    await p.goto(BASE + publicUrl);
    await p.getByText("Just getting started").click();
    await p.getByText("Learn the basics first").click();
    await p.getByText("A very tight budget").click();
    await p.fill('input[name="name"]', "Lee Lowfit");
    await p.fill('input[name="email"]', "lee@example.com");
    await p.getByRole("button", { name: "Submit" }).click();
    await p.getByText("0/100").waitFor();
    await anon.close();
  });

  let leadUrl;
  await step("pipeline: the new lead appears, scored; move it Lead → Appointment → Presentation", async () => {
    await page.goto(`${BASE}/app/leads`);
    const card = page.locator("div.rounded-lg", { hasText: "Pat Prospect" }).first();
    await card.waitFor();
    assert.ok(await card.getByText("100").count());
    await card.getByRole("button", { name: /Booked time/ }).click();
    await page.waitForURL(/\/app\/leads$/);
    const card2 = page.locator("div.rounded-lg", { hasText: "Pat Prospect" }).first();
    await card2.getByRole("button", { name: /Presented/ }).click();
    await page.waitForURL(/\/app\/leads$/);
    await page.locator("div.rounded-lg", { hasText: "Pat Prospect" }).first().getByRole("link", { name: "Run meeting" }).waitFor();
    leadUrl = await page.locator('a', { hasText: "Pat Prospect" }).first().getAttribute("href");
    await shot("03-pipeline");
  });

  await step("meeting runner: all seven steps, a package, objections and a 'they bought' outcome close the sale", async () => {
    await page.goto(`${BASE}/app/meetings?lead=${leadUrl.split("/").pop()}`);
    await page.getByRole("heading", { name: "Discovery: fill all three baskets" }).waitFor();
    await shot("04-meeting-runner");
    await page.fill('textarea[name="current_reality"]', "Doing all sales personally; no pipeline");
    await page.fill('textarea[name="desired_reality"]', "Ten booked calls a week");
    await page.fill('textarea[name="obstacles"]', "No time, no system");
    await page.fill('textarea[name="tried_before"]', "Cold email agency");
    await page.getByRole("radio", { name: /^Gold · / }).check();
    await page.locator('label', { hasText: "It's too expensive" }).locator('input[type="checkbox"]').check();
    await page.fill('input[name="new_objection"]', "Need to ask my business partner");
    await page.locator('label', { hasText: "They bought" }).locator('input').check();
    await page.fill('input[name="outcome_note"]', "Paid in full");
    await page.getByRole("button", { name: "Complete meeting" }).click();
    await page.waitForURL(/\/app\/leads\/.+meeting=1/);
    await page.getByText("Meeting completed and logged").waitFor();
    assert.ok(await page.getByRole("button", { name: "Sale", pressed: true }).count(), "lead is now a sale");
  });

  await step("dashboard reflects the sale; objections counted; new objection added", async () => {
    await page.goto(`${BASE}/app`);
    await page.getByText("$14,000").waitFor();
    await page.goto(`${BASE}/app/objections?tab=ranking`);
    await page.getByText("Need to ask my business partner").waitFor();
    const first = await page.locator("ol li").first().innerText();
    assert.match(first, /too expensive/i, "the checked objection now ranks first");
  });

  await step("content, trust library, mindset and offer save", async () => {
    await page.goto(`${BASE}/app/content?tab=short`);
    await page.fill('input[name="title"]', "3 questions every lead form needs");
    await page.fill('input[name="audience"]', "Coaches");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByText("3 questions every lead form needs").waitFor();
    await page.goto(`${BASE}/app/trust?tab=add`);
    await page.fill('input[name="title"]', "Founder podcast episode");
    await page.fill('input[name="minutes"]', "150");
    await page.getByRole("button", { name: "Add to library" }).click();
    await page.getByText("2.5h").first().waitFor();
    await page.goto(`${BASE}/app/mindset?tab=goal`);
    await page.fill('textarea[name="goal_12m"]', "Double revenue, weekends off");
    await page.getByRole("button", { name: "Save goal" }).click();
    await page.getByText("Saved.").waitFor();
    await page.goto(`${BASE}/app/offer`);
    await page.fill('textarea[name="promise"]', "Ten qualified sales calls a week within 90 days");
    await page.getByRole("button", { name: "Save offer" }).click();
    await page.getByText("Saved.").waitFor();
  });

  await step("search, notifications, playbook, billing (Stripe off) and CSV export", async () => {
    await page.goto(`${BASE}/app/search?q=Pat`);
    await page.getByRole("link", { name: "Pat Prospect" }).waitFor();
    await page.goto(`${BASE}/app/notifications`);
    await page.getByRole("heading", { name: "Notifications" }).waitFor();
    await page.goto(`${BASE}/app/playbook`);
    assert.ok((await page.locator('a[href*="youtube.com/watch?v=-PWaoo-dV3Y"]').count()) >= 20);
    await page.goto(`${BASE}/app/settings?tab=billing`);
    await page.getByText("Billing turns on when").waitFor();
    const res = await page.request.get(`${BASE}/api/export`);
    assert.equal(res.status(), 200);
    const csv = await res.text();
    assert.match(csv, /"Pat Prospect","pat@example.com","sale","100"/);
  });

  await step("free plan: a third lead form is refused", async () => {
    await page.goto(`${BASE}/app/forms`);
    await page.fill('input[name="title"]', "Waiting list for the course");
    await page.selectOption('select[name="kind"]', "waitlist");
    await page.getByRole("button", { name: "Create" }).click();
    await page.waitForURL(/tab=edit/);
    await page.goto(`${BASE}/app/forms`);
    await page.fill('input[name="title"]', "One too many");
    await page.getByRole("button", { name: "Create" }).click();
    await page.getByText("The free plan includes 2 forms").waitFor();
  });

  await step("Stripe webhook: bad signatures are rejected; a signed checkout upgrades the workspace", async () => {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(path.join(DATA_DIR, "salesprint.db"));
    const ws = db.prepare("SELECT w.id FROM workspaces w JOIN users u ON u.workspace_id = w.id WHERE u.email = ?").get(email.toLowerCase());
    const body = JSON.stringify({ type: "checkout.session.completed", data: { object: { client_reference_id: ws.id, customer: "cus_test" } } });
    const bad = await fetch(`${BASE}/api/billing/webhook`, { method: "POST", body, headers: { "stripe-signature": "t=1,v1=deadbeef" } });
    assert.equal(bad.status, 400);
    const t = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(`${t}.${body}`).digest("hex");
    const ok = await fetch(`${BASE}/api/billing/webhook`, { method: "POST", body, headers: { "stripe-signature": `t=${t},v1=${sig}` } });
    assert.equal(ok.status, 200);
    assert.equal(db.prepare("SELECT plan FROM workspaces WHERE id = ?").get(ws.id).plan, "pro");
    await page.goto(`${BASE}/app/settings?tab=billing`);
    await page.getByText("Current").waitFor();
    db.close();
  });

  await step("workspaces are isolated: another account can't open this lead", async () => {
    const c3 = await browser.newContext();
    const p3 = await c3.newPage();
    await p3.goto(`${BASE}/signup`);
    await p3.fill('input[name="name"]', "Eve");
    await p3.fill('input[name="email"]', `eve+${Date.now()}@example.com`);
    await p3.fill('input[name="password"]', "eve-password-1");
    await p3.getByRole("button", { name: "Create account" }).click();
    await p3.waitForURL(`${BASE}/app`);
    const r = await p3.goto(BASE + leadUrl);
    assert.equal(r.status(), 404);
    await c3.close();
  });

  await step("demo workspace renders every screen without errors", async () => {
    const c4 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shotsDir ? 2 : 1 });
    const p4 = await c4.newPage();
    const errors = [];
    p4.on("pageerror", (e) => errors.push(e.message));
    await p4.goto(`${BASE}/signup?demo=1`);
    await p4.fill('input[name="name"]', "Demo Founder");
    await p4.fill('input[name="email"]', `demo+${Date.now()}@example.com`);
    await p4.fill('input[name="password"]', "demo-password-1");
    await p4.fill('input[name="workspace"]', "Northwind Coaching");
    await p4.getByRole("button", { name: "Create account" }).click();
    await p4.waitForURL(`${BASE}/app`);
    await shot("02-dashboard", p4);
    const screens = ["/app?tab=funnel", "/app?tab=activity", "/app/offer", "/app/offer?tab=packages", "/app/offer?tab=waitlist", "/app/content", "/app/content?tab=long", "/app/forms", "/app/forms?tab=edit", "/app/forms?tab=submissions", "/app/leads", "/app/leads?tab=list", "/app/leads?tab=add", "/app/meetings", "/app/meetings?tab=history", "/app/objections", "/app/objections?tab=ranking", "/app/trust", "/app/mindset", "/app/mindset?tab=reps", "/app/notifications", "/app/playbook", "/app/search?q=a", "/app/settings", "/app/settings?tab=data"];
    for (const s of screens) {
      const r = await p4.goto(BASE + s);
      assert.equal(r.status(), 200, `${s} -> ${r.status()}`);
    }
    await p4.goto(`${BASE}/app/leads`);
    await shot("06-pipeline-demo", p4);
    await p4.goto(`${BASE}/app?tab=funnel`);
    await shot("07-funnel", p4);
    await p4.goto(`${BASE}/app/objections?tab=ranking`);
    await shot("08-objections", p4);
    assert.deepEqual(errors, []);
    await c4.close();
  });

  await step("log out returns to the landing page and ends the session", async () => {
    await page.goto(`${BASE}/app`);
    await page.getByRole("button", { name: "Log out" }).click();
    await page.waitForURL(`${BASE}/`);
    const r = await page.goto(`${BASE}/app`);
    assert.match(r.url(), /\/login/);
  });
} catch {
  exitCode = 1;
  if (/Error|error/.test(serverLog)) console.log("--- server log (tail) ---\n" + serverLog.split("\n").slice(-30).join("\n"));
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}
console.log(`\nSummary: ${passed} passed, ${exitCode ? 1 : 0} failed`);
process.exit(exitCode);
