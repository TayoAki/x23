# Salesprint

A SaaS app that implements the sales-system framework from Daniel Priestley's video *How to Build a Sales System That Prints Money*: attention → warm leads → sales, with every sales meeting run the same way. Salesprint is independent and not affiliated with Daniel Priestley or his companies.

The layout follows the wireframe:

- **Left rail:** home, search, notifications, playbook, settings, log out, account.
- **Sidebar:** the eight parts of the system, each with a progress ring.
- **Tabs** across the top of each screen.
- **Main content:** stat cards, sections, and a "next best action" callout.
- **Right sidebar:** a coach panel with a checklist, a link to the matching chapter of the video, and tips.
- **Bottom bar:** workspace, plan and account.

## What's in it

| Module | What it does |
|---|---|
| **Offer** | Outcome, audience, two guarantees (getting started, results); four packages including a high anchor; pre-sell via waiting-list forms |
| **Content** | Daily short posts (who it's for / outcome / what's new), monthly long form (proof → principles → process → lead form), quarterly campaigns; cadence tracking |
| **Lead forms** | Public scorecard, event, waiting-list or offer forms at `/f/<slug>`. Three segmentation questions (situation, outcome, constraints) with editable scoring; a fit score on every lead; a result page for assessments |
| **Pipeline** | LAPS board (Lead → Appointment → Presentation → Sale, plus "Not now"), lead pages with next steps, time logged and history; weekly goal for new time commitments (appointments, events, groups) |
| **Meetings** | Seven-step runner: rapport and frame → three baskets (+ "what have you tried", "formed an opinion") → permission and insight → method → anchored packages → objections → discuss and complete. Every meeting must end in a sale, a booked follow-up or a "not now" note, and updates the lead |
| **Objections** | Library with best answers, counts from meetings, and a ranked top 3–7 |
| **Trust library** | Content a prospect can consume, measured against the 2–7 hour target |
| **Mindset** | The three limiting beliefs and their reframes, a reps counter toward 30–150 meetings, and a 12-month goal |
| **Plumbing** | Email + password accounts, one isolated workspace each, search, notifications (overdue follow-ups, strong leads waiting, no post today), in-app playbook linking each step to the video, CSV export, Free/Pro plans with Stripe Checkout and a webhook, and demo data |

## Run it

Needs **Node 22.13+**: the database is Node's built-in SQLite (`node:sqlite`), so there's no database server to install.

```bash
npm install
npm run dev            # http://localhost:3000
```

```bash
npm run build && npm start   # production
```

```bash
npm run build && npm run test:e2e   # 15 end-to-end checks in a real browser, on a throwaway database
```

Sign up with "Fill it with demo data" checked to explore a populated workspace.

## Configuration

| Variable | Needed | What it does |
|---|---|---|
| `DATA_DIR` | production | Folder for `salesprint.db` (default `./data`). Put it on a persistent volume. |
| `SESSION_SECRET` | recommended | Signs session cookies. If unset, one is generated and stored in the database. |
| `APP_URL` | with Stripe | Public URL, used for Stripe redirects. |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` | optional | Turn on "Upgrade to Pro" (Stripe Checkout, subscription). |
| `STRIPE_WEBHOOK_SECRET` | optional | Verifies `/api/billing/webhook`. Subscribe to `checkout.session.completed`, `customer.subscription.updated` and `customer.subscription.deleted`. |
| `INSECURE_COOKIES=1` | tests only | Allows session cookies over plain HTTP in production mode. |

Without the Stripe variables, everyone stays on the Free plan (2 lead forms, 100 leads as a soft limit) and the billing page says billing is off.

## Deploy

Any Node 22 host with a persistent disk works. For example, Railway: create a service from this folder, add a volume mounted at `/data`, then set `DATA_DIR=/data`, `SESSION_SECRET` and `APP_URL`. The default build and start commands (`npm run build`, `npm start`) are all it needs. SQLite suits a single instance; move to Postgres before running several instances.

## Code map

```text
src/lib/        db.ts (schema + SQLite), auth.ts (scrypt + signed cookies), data.ts (queries, metrics,
                notifications), framework.ts (stages, defaults, targets, coach content), seed.ts, plans.ts, stripe.ts
src/app/app/    the signed-in app: one folder per module, actions.ts for every write
src/app/f/      public lead forms
src/app/api/    CSV export, Stripe checkout + webhook
src/components/ shell (rail, sidebar, bottom bar), page (tabs, coach panel), ui primitives
e2e/smoke.mjs   end-to-end test
```
