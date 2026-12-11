# Ribriz

Full-stack platform for helping people apply for European residence: digital nomad visas (Spain, Portugal, Italy, Greece, Croatia, Estonia, Malta, Hungary), startup/founder visas, golden/investor routes, freelancer permits, passive-income visas and talent permits.

## Stack

- **Backend:** Node.js (≥ 22.13) + Express, SQLite via the built-in `node:sqlite` (no native build step), JWT session in an httpOnly cookie, bcrypt password hashing, Multer for document uploads and Nodemailer for email.
- **Frontend:** React 19 + React Router, built with Vite. Hand-written CSS, no UI framework.

## Run it

```bash
npm install
npm run dev        # API on :4000, web on http://localhost:5173 (proxied /api)
```

On first start the database is created in `./data/` and seeded with 25 programs, a demo admin, a demo employee and a demo client, each with an in-progress case.

| Role   | Email                      | Password      |
|--------|----------------------------|---------------|
| Admin  | admin@ribriz.test    | `Admin#2026`  |
| Employee | staff@ribriz.test  | `Staff#2026`  |
| Client | client@ribriz.test   | `Client#2026` |

These are local demo accounts. Set `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` before the first run in any real environment, and remove the demo client in `server/seed.js`. The demo employee is only created outside production.

### Employee workspace

Employees sign in at the normal login page and land on `/workspace`: a Today view (cases waiting on them, tasks due, client target dates, recent activity), My cases, Tasks, Leads (claim and log enquiries) and a Team directory. An employee only sees the cases assigned to them; admins see everything and can open the workspace too. New applications go to the active team member with the fewest open cases.

Admins add employees under **Admin → Team**. The employee gets an invite email with a one-use link (valid 7 days) to choose their own password; the link is also shown to the admin in case email isn't configured yet. From the same page an admin can change someone's role, hand all their open work to a colleague, and deactivate them when they leave.

Other scripts:

```bash
npm run seed       # wipe and re-seed the database
npm run build      # build the client into client/dist
npm start          # production: one Node process serves the API and the built client (set JWT_SECRET)
```

## Email notifications

Configure SMTP in `.env` (any provider works: Postmark, SendGrid, Amazon SES, Mailgun, Gmail/Workspace). Without `SMTP_HOST` the app runs in **log-only mode**: every email is still rendered and stored, and you can preview it in **Admin → Emails**.

| Event | Client gets | Staff get |
|---|---|---|
| Sign-up | Welcome | — |
| Forgot password | Reset link (1 h, single use; resetting signs out other sessions) | — |
| Application opened | Confirmation + checklist link | New application |
| Message | From case manager (max 1 per 10 min per case) | From client (max 1 per 10 min) |
| Document uploaded | — | Docs to review (max 1 per 30 min) |
| Document reviewed | Rejected: immediately, with the reason. Approved: max 1 per hour | — |
| Status change | Update with the new stage | — |
| Contact form | Auto-reply | New lead |

Staff emails go to the case's assigned manager; otherwise, and for leads, they go to `ADMIN_NOTIFY_EMAIL` or all admins. Clients can turn off non-essential emails in their profile. Password resets are always sent. Failed sends appear in Admin → Emails with a Retry button.


## What's in it

**Public site**
- Home: route types, popular programs, standout options, how it works, FAQ
- Program directory with filters (route type, country, search) and a comparison table
- Program pages: income/investment thresholds, duration, renewal, path to PR, processing time, government fees, presence, tax notes, requirements, document list, official source link
- Eligibility check: a 4-step quiz scored by a rule engine (`server/eligibility.js`) that accounts for work type, income, dependents (per-program family multipliers), capital, savings, degree/experience and goals; returns matches with reasons plus "near misses" with the exact gap
- Contact / consultation booking with a honeypot anti-spam field

**Client portal** (`/dashboard`)
- Applications overview with docs-to-upload and unread messages
- New application wizard: pick a program; generates its document checklist (plus family documents)
- Case view: status tracker, document checklist with drag-and-drop upload / replace / remove, messaging with the case manager, activity timeline, editable details, withdraw
- Profile and password change

**Admin console** (`/admin`)
- Overview: active cases, docs awaiting review, unread messages, leads, approval rate, charts
- Applications list with search, status filter and a "needs attention" view
- Case management: approve / reject documents (with a note the client sees), change status (logged to the client timeline), reassign case manager, internal notes (staff-only)
- Leads inbox, clients list, eligibility-assessment log (warm leads)
- Programs CMS: edit any field including thresholds, document checklist and eligibility rules, toggle visibility, featured or closed status, or add new programs

## Security notes

- Passwords are hashed with bcrypt. Sessions are signed JWTs in `httpOnly` + `SameSite=Lax` cookies (`Secure` in production).
- POST, PATCH and DELETE requests are rejected when they come from another origin.
- Auth, assessment and lead endpoints are rate-limited.
- Uploads accept PDF, image and Word types only, up to 15 MB. They are stored under random names outside the web root and served only to the case owner or an admin.
- Clients can only reach their own applications. Internal notes are filtered out of client responses.

## Data accuracy

Program figures are indicative (reviewed December 2026) and change often: minimum wages reset each January, and programs open and close. Every program links to its official source, and admins can update thresholds in **Admin → Programs** without a deploy.

## Production checklist

- Set `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Put `DATA_DIR` on a persistent volume and back it up, since it holds the database and client documents.
- Configure SMTP and set up SPF/DKIM for your sending domain so emails don't land in spam.
- Add encryption at rest for uploads and a retention policy, given the sensitivity of passport and financial documents (GDPR).
