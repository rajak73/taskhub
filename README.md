# TaskHub

A guided-training platform. Members apply, get reviewed and contacted by the admin team, pick
**Platform → Project → Task**, do the real work on the external platform **with their own account**,
and submit it here for review. Task 1 of every project is free; the rest need a monthly subscription
or an admin unlock. Members never see each other.

> The app name "TaskHub" is a placeholder. Change `APP_NAME` in `.env` and the brand colours in
> `src/app/globals.css` (`--color-brand-*`).

---

## 1. Run it locally

Requirements: **Node.js 20+** and **PostgreSQL 14+**.

```bash
npm install
cp .env.example .env            # then edit: DATABASE_URL, AUTH_SECRET, SEED_ADMIN_*
npm run db:migrate              # creates all tables
npm run db:seed -- --demo       # first admin + ₹499 monthly plan + a sample platform/project/3 tasks
npm run db:seed -- --platforms  # ~20 AI-training platforms (Outlier, Turing, Handshake AI, AfterQuery…)
npm run dev                     # http://localhost:3000
```

Log in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. Drop `--demo` if you don't want the sample catalog.

Payments start in **test mode** (`PAYMENT_PROVIDER="mock"`): the checkout page shows
"Simulate successful payment / Simulate failure" buttons. No money moves.

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build && npm start` | Production build + server |
| `npm test` | Unit tests (access rules, Razorpay signatures) |
| `npm run typecheck` | TypeScript check |
| `npm run db:generate` | Create a new migration after editing `schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:studio` | Browse the database in the browser |

---

## 2. The full flow

**Member**
1. Sign up with **name, email, WhatsApp** only → popup "our team will connect with you". No password yet.
2. Admin WhatsApps them, then **Approve & create login** → a login ID + temporary password (shown once, with a
   pre-filled WhatsApp message). First login forces the member to set their own password.
3. Once approved: **Platforms → Projects → Tasks**. Join a project.
4. **Task 1 is free.** Other tasks show 🔒 — locked guide content is never sent to the browser.
5. Start a task → follow the guide → **submit** (text + links). Admin approves or asks for changes.
6. **Subscribe** to unlock everything (Razorpay: UPI / cards / netbanking, auto-renew). Cancel keeps access until the period ends. Failed renewal keeps access for a 3-day grace period.
7. **Messages**: one private thread with the support team. Admin replies show as "Support team".

**Admin** (`/admin`)
- **Overview** — applicants waiting, submissions waiting, active subscriptions.
- **Applicants / Members** — full application, one-tap WhatsApp link, **contact log** (call/WhatsApp/email notes), approve / reject / suspend (reason required; suspending logs them out instantly).
- **Unlock tasks** — give one member access to a paid task without payment, with optional expiry; revocable.
- **Submissions** — review queue, oldest first. Feedback is required when asking for changes.
- **Catalog** — create/edit platforms, projects (status: Live / Upcoming / Paused / Ended), tasks, reorder, publish/draft, delete with confirmation.
- **Project guide import** — paste or load one `.md` file per project → a **preview** shows every task as New / Updated /
  No change plus what will be hidden; nothing changes until you press **Publish** (or Discard). Claude Opus 5.5 runs at
  `xhigh` effort (streamed; 1–2 min) only when you import, never when members open tasks.
  Claude (`ANTHROPIC_API_KEY`) understands any layout; the free heading parser uses `# Chapter` / `## Task`.
  Re-importing an edited guide updates matching tasks in place (same id, progress kept, the task someone is on shows the new
  text immediately), adds new ones and hides ones no longer in the guide. Every import is listed in the project's history.
- **Assistant** — chatbot panel (bottom-right) on Groq's free tier (`GROQ_API_KEY`). Answers from the catalog and the
  user's own progress only, e.g. "which Outlier projects are live?".
- **Plans / Subscriptions** — set prices, see every subscription, cancel one.
- **Messages** — inbox with unread markers.
- **Audit log** — every admin action and every payment event.

**One account ↔ one device** (Outlier-style, `server/domain/device-policy.ts`, `server/services/devices.ts`):
- The browser keeps a random device id in a cookie + localStorage + IndexedDB (`lib/device-identity.ts`); a fingerprint
  (screen, GPU, canvas, timezone…) recognises the device if storage is cleared. Only a hash of the id is stored.
- First login binds the device. A login from another device (or a device another account uses) **locks the account on
  every device** and logs everyone out; Admin → Security / the member page shows both devices with details and history.
- Admin can **allow** one device (others get blocked, account unlocked), **block** a device, or **ban** a device: every
  member account on it is suspended and sign-ups/logins from it (or a look-alike fingerprint) are refused.
- Admin accounts are never device-locked. Limits: a website can't read hardware ids, so a different browser on the same
  laptop counts as a new device; a fingerprint match is a strong hint, not proof.

**Settings** (`/admin/settings`): Payments ON/OFF (OFF = every task open; ON = task 1 of each project free, the rest
need a plan), home-page acceptance rate, support WhatsApp. **Platform requests** from the home page land in
`/admin/requests`.

**No-contact rule** — enforced by design:
- Members never see a list of other members, names, phones or emails anywhere.
- Every member has an anonymous alias (`Member-7K2Q`). Real details are admin-only.
- Messaging is member ↔ admin team only; there is no way to address another member.
- Members agree to a no-contact term in the onboarding form, and admins can suspend violators.

---

## 3. Code structure (where things go)

```
src/
  app/                       Pages only. Thin: load data via services, render components.
    (auth)/                  login, signup, onboarding, pending
    app/                     member area   (guarded by requireApprovedMember in layout.tsx)
    admin/                   admin area    (requireAdmin in every page; admin-guard.test.ts checks them all)
    api/webhooks/razorpay/   Razorpay → us
    api/health/              uptime check
  components/
    ui/                      Reusable kit: ActionForm, Input/Select/Textarea/Checkbox, Button,
                             Card, Table, Badge, status badges, Markdown, Alert
    admin/                   Admin-only reusable pieces (catalog forms, members table)
    shared/chat.tsx          Chat used by both member and admin inbox
    layout/                  App shell, nav, auth card
  server/
    db/schema.ts             THE database schema (Drizzle). All tables + relations.
    services/                ALL business logic. One file per area:
                               accounts, members, catalog, progress, billing, messaging, access
    domain/access.ts         Pure rules: who can open which task, subscription grace, status
                             transitions. No database — fully unit-tested.
    payments/                PaymentProvider interface + razorpay.ts + mock.ts
    actions/                 Server actions ("use server"). One-liners that call services.
    schemas.ts               Every action's input validation (zod).
    action.ts                The action() wrapper: auth + validation + errors in one place.
    auth/                    Sessions (DB-backed, revocable), password hashing, guards
    audit.ts, errors.ts, env.ts
  lib/                       Small helpers: validation fields, formatting, ids, rate limit
drizzle/                     Generated SQL migrations
```

### Rules this codebase follows (tell your coding agent to keep them)

1. **Business logic lives only in `server/services/`.** Pages and actions never query the
   database directly for writes.
2. **Every server action uses `action({ auth, input, handler })`.** Never hand-roll auth checks,
   FormData parsing or try/catch in an action.
3. **Every form uses `<ActionForm>` + the field components.** Field errors appear automatically
   under the right input; typed values are kept on error.
4. **Access decisions only go through `domain/access.ts`** (`evaluateTaskAccess`). Never write
   "is this task locked?" logic anywhere else.
5. **New input validation goes in `server/schemas.ts`**, built from the helpers in `lib/validation.ts`.
6. **Money is integer paise.** Never floats.
7. **Every admin write calls `audit()`.**
8. **Payment state changes only through `applyBillingEvents()`** — the same path for webhooks,
   checkout confirmation and the mock provider. It is idempotent.
9. **Status colours come from `status-badges.tsx`**, so a status looks the same everywhere.

### Adding a feature — example: "admin can add a note to a task"
1. Add the column in `server/db/schema.ts` → `npm run db:generate` → `npm run db:migrate`.
2. Add the logic to `server/services/catalog.ts`.
3. Add the input schema to `server/schemas.ts` and the action to `server/actions/admin.ts`.
4. Add the field to `TaskForm` in `components/admin/catalog-forms.tsx`.

---

## 4. Going live

### Razorpay
1. Create a Razorpay account and complete KYC.
2. Dashboard → **Subscriptions → Plans** → create a plan (e.g. ₹499 monthly). Copy its `plan_…` ID.
3. In TaskHub **Admin → Plans**, paste that ID into "Razorpay plan ID" for the matching plan.
4. Dashboard → **Settings → API Keys** → generate keys.
5. Dashboard → **Settings → Webhooks** → add `https://YOUR-DOMAIN/api/webhooks/razorpay`,
   choose a secret, enable all `subscription.*` events.
6. In `.env`:
   ```
   PAYMENT_PROVIDER="razorpay"
   RAZORPAY_KEY_ID="rzp_live_…"
   RAZORPAY_KEY_SECRET="…"
   RAZORPAY_WEBHOOK_SECRET="the secret from step 5"
   ```
   Test first with `rzp_test_…` keys.

### Server checklist
- `AUTH_SECRET`: a fresh random value (`openssl rand -base64 48`).
- `APP_URL`: your real `https://` domain. Always serve over HTTPS (secure cookies are on in production).
- Remove `ALLOW_MOCK_PAYMENTS` — production refuses to start with mock payments otherwise.
- Run `npm run db:migrate` on every deploy.
- Change the seeded admin's password (or seed with a strong one).
- Daily database backups.
- The login/signup rate limiter is in memory (`lib/rate-limit.ts`, bounded to 50,000 keys). If you
  run more than one server instance, swap it for Redis — the function signature stays the same.
- `TRUSTED_PROXY_HOPS`: how many proxies append to `X-Forwarded-For` in front of the app
  (default `1`: Vercel, Render, or one Nginx; `2` for Cloudflare → Nginx). The client IP used for
  rate limits and login logs is read from that position, never from the client-controlled first
  entry. Don't expose `next start` directly to the internet without a proxy.
- Razorpay webhooks for a subscription that isn't in the database yet are answered with 500 for
  up to 6 hours so Razorpay redelivers them; older ones are kept in the audit log
  (`billing.event_unmatched`) instead of being retried forever.

Works on any Node host (a VPS with PM2, Railway, Render, Fly.io) with a managed Postgres
(Neon, Supabase, RDS, or Postgres on the same VPS).

---

## 5. What's tested

- **Unit tests** (`npm test`, 76 tests): task access (free / grant / subscription / unpublished),
  subscription grace and cancellation, grant expiry and revoke, status transitions, Razorpay
  webhook signature, event parsing and checkout signature, billing status rules, out-of-order
  webhooks and month arithmetic, client-IP trust rules, the rate limiter, pricing labels, and
  every admin page turning away non-admins.
- **CI** (`.github/workflows/ci.yml`) runs `npm ci`, the typecheck, the unit tests and
  `npm run build` on every push and pull request.
- **End-to-end browser run** (25 checks) of every flow above, including: locked content not
  leaking to the browser, member can't reach admin, second member never sees the first,
  suspended member logged out, payment failure then success, mobile layout without sideways scroll.

## 6. Not built yet (next phases)
- Browser instances per team (discussed separately).
- Email/WhatsApp notifications (e.g. "your submission was reviewed").
- Forgot-password flow (admin can reset for now via database).
- File uploads on submissions (members paste links for now).
