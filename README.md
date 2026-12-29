# 🎓 AcademIQ

### The academic companion for UNILAG students

**A student portal and a super-admin panel on one Supabase backend.**

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)

[**Live Site**](https://academiqapp.me) · [**Admin Panel**](https://admin.academiqapp.me)

</div>

---

## 🧠 What is AcademIQ?

AcademIQ lets university students practice past-question-style exams in a timed, CBT-like environment, get instant scores with explanations, and track how they are doing. Free users get a sample of questions in every course; premium users unlock everything with a token bought over WhatsApp.

Students can also enter **Study Mode**, where they read chapter summaries (with full Markdown and LaTeX math rendering) before taking a quiz specifically targeted at that chapter. 

Admins manage the whole question bank, write chapter summaries, generate and track premium tokens, and watch usage analytics from a separate panel.

This repository is a single repo with two independent projects that share one Supabase backend.

---

## 🏗️ Architecture

```text
                  +---------------------------------+
                  |        SUPABASE (backend)       |
                  |                                 |
                  |  - Postgres + Row Level Security|
                  |  - Auth (email + password)      |
                  |  - SQL functions (RPCs)         |
                  +----------------+----------------+
                                   |
            +----------------------+----------------------+
            |                                             |
            v                                             v
   +-----------------+                           +-----------------+
   |  academiq-web   |                           | academiq-admin  |
   |  Student portal |                           |  Super admin    |
   |  Vite + React   |                           |  Vite + React   |
   |  PWA / Vercel   |                           |  Vercel         |
   +-----------------+                           +-----------------+
```

**Security model:** the browser only ever holds the public anon key. Row Level Security protects every table, and everything sensitive (token redemption, attempt sync, all admin operations) runs inside `security definer` SQL functions that check the caller's role on the server. Hiding a page in the UI is never the protection.

---

## 📦 The Projects

### 🌐 academiq-web — Student Portal

The public app where students sign up, practice and track results. It is fully installable as a Progressive Web App (PWA) on iOS and Android.

**Stack:** Vite · React 19 · TypeScript · React Router 7 · TanStack Query · Zustand · Tailwind CSS · React Hook Form · Zod · Supabase · React Markdown · KaTeX

**Features**
- **Authentication:** email and password, with a 3-step signup and password reset by email
- **One-time ID upgrade:** students who register with a JAMB number can update to their Matric number once
- **Study Mode:** read chapter summaries (featuring full Markdown and KaTeX math support) and immediately take a quiz targeted at that specific chapter
- **Faculty-aware courses:** students see the courses targeted at their faculty
- **CBT simulation:** timed exams, question navigation, quick-nav pill bar, custom timer settings, and auto-submit
- **Results and review:** score, grade, time taken, breakdown bar, and a per-question review with explanations
- **Free sample and premium:** free users get the questions flagged as free; redeeming a token unlocks everything for 30 days
- **Public CGPA calculator:** free, 5-point scale, works without logging in, and saved in the browser
- **Dark mode & PWA support** (math equations automatically adapt to dark mode)

### 🛠️ academiq-admin — Super Admin Panel

The control center. Desktop-first, light theme.

**Stack:** Vite · React 19 · TypeScript · React Router 7 · TanStack Query · Recharts · Papa Parse · Tailwind CSS · Supabase · React Markdown · KaTeX

**Features**
- **Overview:** student, premium and token counts, revenue from redeemed tokens, a 30-day signups chart and a premium/free split
- **Courses and topics:** create, edit, hide and delete, with faculty targeting and live question counts
- **Study Mode Notes:** write and save chapter summaries with a live split-pane preview supporting Markdown, tables, and LaTeX equations
- **Question bank:** paginated browser, edit modal, free/paid flag and draft/published status
- **Bulk CSV upload:** row-level validation, duplicate detection and batched inserts (200 rows per batch)
- **Token engine:** generate batches of 1 to 100 tokens, see which are redeemed, copy or export as CSV
- **User management:** search and filter, grant, extend or revoke premium, edit usernames
- **Attempt analytics:** score distribution, pass rate and per-attempt drill-down
- **Safety:** non-admin accounts are signed out immediately, every admin function re-checks the role in SQL, and sessions end after 30 minutes of inactivity

---

## 🗄️ Backend

Supabase Postgres, with Row Level Security enabled on every table. Business logic lives in SQL functions rather than in the clients.

### Key functions

Students: `list_my_courses`, `list_course_topics`, `get_topic_notes` (premium), `start_quiz` and `submit_quiz` (questions are picked and marked by the server, and sent without answers), `list_my_attempts`, `get_my_attempt`, `my_practice_summary`, `save_semester`, `report_question`, `request_course`, `my_submissions`, `redeem_token`.

Admins: every `admin_*` function checks `is_admin()`, which also requires the second factor of any admin who has set one up.

### Main tables

Content: `courses`, `course_offerings` (level and semester), `topics`, `questions`, `academic_levels`, `academic_terms`.
Students: `profiles`, `quiz_sessions`, `exam_attempts`, `exam_answers`, `saved_questions`, `topic_progress`, `student_semesters`, `student_course_results`.
Operations: `tokens`, `question_reports`, `course_request_groups`, `course_requests`, `review_events`, `admin_activity`.

GPA records can be read only by their owner. Admins have no access. See [supabase/README.md](supabase/README.md) for migrations and tests.

## 🚀 Local Development

Each project is independent.

### Prerequisites
- Node.js 20+
- A Supabase project with the SQL from `supabase/` applied
- A `.env` file in each project (copy `.env.example`)

| Project | Variables |
|---|---|
| `academiq-web`, `academiq-admin` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |

> Only the public anon key belongs in these apps. **Never** put the service-role key in any client.

```bash
# Student portal
cd academiq-web && npm install && npm run dev      # http://localhost:5173

# Admin panel
cd academiq-admin && npm install && npm run dev    # http://localhost:5174
```

To create the first admin, sign up a user, then run in the SQL editor:

```sql
update profiles set role = 'super_admin' where id = '<user-uuid>';
```

---

## 🚢 Deployment

| Project | Platform | Notes |
|---|---|---|
| `academiq-web` | Vercel | Auto-deploys on push to `main`. `vercel.json` rewrites all routes to `index.html` for React Router |
| `academiq-admin` | Vercel | Same setup |

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in each Vercel project. In Supabase, set the Site URL and Redirect URLs to the production domain so password-reset links work.

---

## 🎨 Design Tokens (student portal)

| Token | Light | Dark |
|---|---|---|
| `bg-primary` | `#F8FAFC` | `#0A1628` |
| `bg-secondary` | `#FFFFFF` | `#0F1F3A` |
| `brand-primary` | `#1A5276` | `#2E86C1` |
| `brand-success` | `#16A34A` | `#2ECC71` |
| `brand-danger` | `#DC2626` | `#E74C3C` |

Components use semantic tokens (`text-primary`, `bg-border`, and so on), so palettes can change without touching components.

---

## ⚠️ Known Limitations

- **Unconfirmed UNILAG rules.** Repeated courses, rounding and class bands are kept together in `academiq-web/src/lib/gpa.ts`. Every attempt at a repeated course counts for now, and the app says so.
- A quiz needs a connection to start. It can be finished offline and is marked once sent.
- Three older functions still serve installed copies of version 1, and one of them sends answer keys. Remove them in mid January 2027 (see `supabase/README.md`).
- Updates to reports and requests appear inside the app only. There is no email or push.

## 🧪 Release Checklist

1. `supabase/tests/run.sh` passes (needs Docker).
2. In `academiq-web`: `npm test`, `npm run lint`, `npm run build`. In `academiq-admin`: `npm run lint`, `npm run build`.
3. Apply new migrations before the apps that need them. Remove old columns and functions only after both apps stop using them.
4. Push a branch, check the Vercel previews, then move `main` forward. Both apps deploy from it.

## 🛣️ Roadmap

- Remove the version 1 functions
- Automated checks on every pull request, and branch protection for `main`
- Error monitoring with personal details removed
- Confirm UNILAG's rules on repeated and excluded courses
- 200 Level and Second Semester content

## 👤 Author

**DemiGold**: [github.com/DemiGold](https://github.com/DemiGold)

---

## 📄 License

Proprietary. All rights reserved.