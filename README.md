# NextGen Academy

The project includes an Express API, a public academy website, an admin dashboard, a student LMS, database-backed authentication, a website/course CMS, and persistent admin and LMS workflows. The interfaces use HTML, CSS and vanilla JavaScript. MySQL-compatible databases, including TiDB Cloud, are supported. Some public and student-facing sample content remains demonstration data.

## Requirements

- **Node.js 18 or later**, including npm. Check with `node --version` and `npm --version`.
- **MySQL 8+ or a MySQL-compatible database such as TiDB Cloud**. The MySQL command-line client (`mysql`) is useful for setup.
- **An SMTP account** for password recovery and (when configured) student email verification.
- A terminal and a code editor such as Visual Studio Code.

## 1. Install Node.js

Download and install the current Node.js LTS release from [nodejs.org](https://nodejs.org/). Restart your terminal after installation, then check:

```powershell
node --version
npm.cmd --version
```

## 2. Install and prepare MySQL

Install and start MySQL 8 or configure a managed MySQL-compatible provider such as TiDB Cloud. Configure the database connection in `.env` first. The migration command creates the database and application tables; the migration account needs permission to create the database and tables.

```powershell
npm.cmd run db:migrate
```

The migration is repeatable and records applied scripts in `schema_migrations`. Do not point it at a production database without first reviewing and backing up the target.

## 3. Install project dependencies

From `NextGen-Academy`, run:

```powershell
npm.cmd install
```

Runtime dependencies include Express, mysql2, dotenv, bcrypt, express-session, express-rate-limit, helmet, and Nodemailer. Nodemon is a development dependency. Tests use Node's built-in test runner.

## 4. Configure environment variables

The ignored `.env` file is provided with placeholders for convenience. Replace the values with your local MySQL setup:

```dotenv
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=your_mysql_user
DB_PASSWORD=replace_with_your_mysql_password
DB_NAME=nextgen_academy
DB_SSL=false
```

Copy `.env.example` to `.env` and set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `SESSION_SECRET`. Generate a unique session secret rather than using a placeholder:

```powershell
$env:SESSION_SECRET = node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('hex'))"
```

Copy that generated value into your ignored `.env`; do not commit it or put database credentials in frontend files. Enable TLS for TiDB Cloud with `DB_SSL=true`. In production, set `NODE_ENV=production`, use HTTPS, use a unique secret of at least 32 bytes, and set `APP_BASE_URL` to `https://nextgen-academy-tau.vercel.app`. Set `TRUST_PROXY=true` behind Render's TLS-terminating reverse proxy so Secure session cookies work; use `false` for direct local access. Production session cookies are Secure, HttpOnly and SameSite=Strict.

Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `MAIL_FROM` to enable email verification and password recovery. Without SMTP, registration works but email verification is disabled; password recovery returns an explicit unavailable response and does not create reset tokens or claim that an email was sent. Configure SMTP before enabling public account registration in production.

For production least privilege, grant the runtime `DB_USER` the required DML privileges on all application tables (including the Stage 10 tables), and optionally set `DB_MIGRATION_USER`/`DB_MIGRATION_PASSWORD` to a separate account with database/schema migration privileges. The migration account is used only by `npm.cmd run db:migrate`; the running application and admin seeding script use the runtime DB account. The frontend calls same-origin `/api` paths; `frontend/vercel.json` proxies them to Render, so no browser CORS configuration or frontend database/API secret is required.

## 5. Start the server

Development mode (restarts automatically when backend files change):

```powershell
npm.cmd run dev
```

Production-style start:

```powershell
npm.cmd start
```

Apply the migrations with `npm.cmd run db:migrate`, create an initial admin account interactively with `npm.cmd run admin:create`, then start the server with `npm.cmd start`. The admin script reads the password without echoing it and does not create a default credential. The server listens on `http://localhost:3000` by default.

## 6. Run and check the website

Open `http://localhost:3000/` for the public website homepage, `http://localhost:3000/admin/` for the admin dashboard demonstration, or `http://localhost:3000/lms/` for the student learning demonstration. The frontend is served by Express, and its pages, styles, scripts and original SVG illustrations are local files. The temporary Stage 1 health page was replaced by the Stage 2 homepage; the API health endpoints remain available.

The public pages are:

- `/` or `/index.html` — homepage
- `/about.html` — about
- `/courses.html` — course catalogue
- `/course-details.html?course=java-full-stack` — published course details (the `course` parameter selects a course)
- `/page.html?slug=your-page-slug` — a published CMS page
- `/trainers.html` — trainers
- `/batches.html` — upcoming sample batches
- `/placements.html` — career support and fictional sample stories
- `/testimonials.html` — fictional sample reviews
- `/blog.html` and `/blog-details.html?article=start-software-portfolio` — sample articles
- `/contact.html` — contact details and enquiry form

Course categories, courses and homepage CMS content load from the public CMS API. Public trainer, batch, testimonial, placement, blog and announcement content can load from the admin operations API, with local sample content retained as fallback. The enquiry form posts to `/api/public/enquiries` and stores submissions in MySQL for admin follow-up. Catalogue search and filters, mobile navigation, course details, blog search, testimonial controls, FAQ accordions, and native client-side form validation run in the browser.

Seeded trainer profiles, testimonials, placement stories, statistics, batch dates, prices and contact details are sample content. Career support does not promise hiring outcomes. Authentication is database-backed; payment processing is not implemented.

### Stage 5 authentication UI

The authentication frontend is available at:

- `/auth/student-login.html`
- `/auth/student-signup.html`
- `/auth/forgot-password.html`
- `/auth/reset-password.html`
- `/auth/admin-login.html`

These pages connect to the Express authentication API. Student registrations and admin accounts are stored in MySQL with bcrypt password hashes. Sessions are persisted in the MySQL `sessions` table and use HttpOnly cookies. Mutating authentication requests require a session-bound CSRF token. Student and admin sessions are role-checked on protected dashboard/LMS pages and profile APIs.

When SMTP is configured, student registration sends an expiring email-verification link, and password recovery sends a single-use expiring reset link. Only SHA-256 token hashes are persisted. Password reset invalidates existing sessions through an account auth-version increment. Admin accounts can only be created with the private `npm.cmd run admin:create` script; there is no public admin registration endpoint.

Stage 6 authentication endpoints:

- `GET /api/auth/csrf` — issue a session CSRF token
- `GET /api/auth/me` — current account state
- `POST /api/auth/student/register` — student registration
- `POST /api/auth/student/login` and `POST /api/auth/admin/login` — account sign-in
- `POST /api/auth/logout` — destroy the current session
- `GET /api/auth/student/profile` and `GET /api/auth/admin/profile` — role-protected account profiles
- `POST /api/auth/forgot-password` and `POST /api/auth/reset-password` — email recovery and one-use reset
- `POST /api/auth/verify-email` and `POST /api/auth/resend-verification` — email verification

The LMS course activity starts from existing sample catalogue content, while entry is restricted to authenticated student accounts. Stage 8 persists enrollment and lesson progress; Stage 9 persists assignments, notes, profile edits, notifications, calendar events, certificates, and support tickets as detailed below.

### Stage 7 CMS

The admin frontend is available at `/admin/` after administrator sign-in. CMS routes include `#/pages`, `#/sections`, `#/banners`, `#/categories` and `#/courses`. These pages support persistent create, read, update, delete, ordering, visibility and draft/published state. The public API returns only records that are both published and visible. CMS text is rendered as escaped plain text; image references accept HTTPS URLs or local `/assets/images/` paths. Image uploads are handled through the media library; course lessons accept video URLs and private PDF/TXT material uploads.

The CMS migration seeds the existing sample course catalogue, categories, homepage and initial banner. Student, enquiry, activity, batch, trainer, blog, testimonial, placement, announcement, media and website-setting administration use database-backed Stage 10 APIs and require migrations `007`–`011`. Some sample records and the separate student Study Materials page remain demonstration content.

Public CMS endpoints:

- `GET /api/cms/public/courses`
- `GET /api/cms/public/categories`
- `GET /api/cms/public/pages`
- `GET /api/cms/public/pages/:slug`
- `GET /api/cms/public/homepage`

Administrator endpoints use `/api/cms/admin/:resource` for `pages`, `sections`, `banners`, `categories` and `courses`: `GET` lists; `POST` creates; `PUT /:id` updates; and `DELETE /:id` deletes. All admin endpoints require an authenticated admin session; mutations also require the existing session-bound CSRF token. SQL uses parameterized values and entity/table names are selected only from a fixed allowlist. Deleting a page cascades to its sections; a category with courses cannot be deleted.

### Student LMS demo

The student learning interface is available at `/lms/` after student sign-in. Its hash-based navigation includes the overview, courses, course lesson player, calendar, assignments, notes, notifications, certificates, profile and support. Course records reuse the public-site course data.

The real lesson player uses video and resource URLs configured on published lessons. The Study Materials listing loads resources for the student's enrolled courses, and uploaded files are served only to enrolled students. Assignment file uploads accept PDF, TXT, PNG and JPEG, while answer submissions can also be text-based. No meeting links are configured, and the Join action explains this instead of opening a fake meeting. Stage 9 certificates are issued from persisted course completion records and downloadable as PDFs. Support tickets and replies are persisted.

For the API health check:

Check the API health endpoint:

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

Expected JSON confirms that the API is running.

Check real MySQL connectivity:

```powershell
Invoke-RestMethod http://localhost:3000/api/health/database
```

`database: connected` is returned only after a successful `SELECT 1` against MySQL. If MySQL is not configured or available, the health check returns HTTP 200 with `status: degraded` and `database: unavailable`; check `.env`, the database name/user, and that MySQL is running. The response never exposes the underlying connection error or credentials.

Run the automated checks:

```powershell
npm.cmd test
```

Database-backed authentication and CMS lifecycle tests are gated behind dedicated databases. Set each variable to an existing, dedicated database whose name begins with `nextgen_academy_test_`; never use production data. The tests apply pending migrations and clean up records they create:

```powershell
$env:AUTH_TEST_DB_NAME = 'nextgen_academy_test_audit'
$env:CMS_TEST_DB_NAME = 'nextgen_academy_test_audit'
npm.cmd test
Remove-Item Env:AUTH_TEST_DB_NAME
Remove-Item Env:CMS_TEST_DB_NAME
```

If either variable is not set, its database integration test is reported as skipped, not passed. The test database account must have the privileges needed to create tables and apply migrations.

## Project layout

```text
NextGen-Academy/
├── frontend/
│   ├── index.html, about.html, courses.html, course-details.html, page.html
│   ├── trainers.html, batches.html, placements.html, testimonials.html
│   ├── blog.html, blog-details.html, contact.html
│   ├── css/site.css
│   ├── js/site.js
│   ├── js/data/ (sample course, trainer, batch, blog and learner data)
│   ├── admin/
│   │   ├── index.html
│   │   ├── css/admin.css
│   │   └── js/ (admin data, shared components, CMS and dashboard app)
│   ├── lms/
│   │   ├── index.html
│   │   ├── css/lms.css
│   │   ├── js/ (LMS app, shared components and data modules)
│   │   └── assets/materials/ (local demonstration text files)
│   └── assets/images/ (local SVG illustrations)
├── backend/
│   ├── config/database.js
│   ├── controllers/health.controller.js
│   ├── middleware/ (authentication, CSRF and error handling)
│   ├── routes/ (authentication, CMS and health APIs)
│   ├── uploads/
│   ├── app.js
│   └── server.js
├── database/
│   ├── schema.sql
│   ├── seed.sql
│   └── migrations/
├── tests/auth.integration.test.js
├── tests/cms.integration.test.js
├── tests/auth.test.js
├── tests/health.test.js
├── tests/admin.test.js
├── tests/lms.test.js
├── .env
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

`frontend/css/foundation.css` and `frontend/js/health.js` are retained from Stage 1 but are no longer loaded by the public website. Run `npm test` for the health endpoint and admin/public static-serving checks.

## Stage boundaries

Stage 6 adds account authentication, MySQL sessions, role-protected admin/student entry, password recovery and optional email verification. Stage 7 adds the MySQL-backed public CMS for website pages/sections, homepage banners, categories and courses. Stage 10 adds database-backed academy operations and public enquiry management.

## Stage 8 LMS

Stage 8 adds persistent course enrollment, course modules and lessons, lesson completion, course progress/completion, and role-protected LMS administration. LMS records use MySQL tables with parameterized queries and foreign keys.

## Stage 9 persistent LMS features

Migration `005_persistent_lms.sql` adds persistent assignments and submissions, private student notes, student notifications, calendar events, completion certificates, and support tickets with message history. Student and administrator APIs are mounted under `/api/lms`; all write endpoints retain session role checks and CSRF protection. Student routes scope notes, submissions, notifications, certificates, and tickets to the authenticated account. Certificates are issued transactionally when the existing lesson progress flow completes every published lesson, and students can download a generated PDF for their own certificate.

The signed-in student LMS exposes assignments, notes, calendar, notifications, certificates, support, and profile screens. The admin LMS area supports assignment creation/editing/archival, submission review and attachment downloads, support replies, and calendar event creation/editing/deletion. Stage 9.1 adds private assignment and profile-image uploads plus scheduled deadline reminders; see below for file types and reminder timing.

Apply pending migrations with `npm.cmd run db:migrate` only after checking that `.env` points to the intended development database and that a backup exists. Persistent LMS integration tests require a dedicated database named `nextgen_academy_test_*`; the ordinary `npm.cmd test` run skips database integration tests when their dedicated database variables are unset.

## Stage 9.1 uploads, reminders, and admin controls

Migration `006_lms_uploads_reminders.sql` adds a student profile-image metadata table and a unique reminder ledger. It creates new tables and does not alter existing LMS records. Assignment uploads accept PDF, TXT, PNG and JPEG up to 5 MB; profile images accept PNG, JPEG and WebP up to 2 MB. The backend checks extension, MIME type, basic file signatures/structure, stores generated filenames outside Express's public frontend static root, and serves files only through authenticated owner/admin or enrolled-student routes. `PRIVATE_UPLOAD_DIR` can point at a persistent disk mount; when unset, the default is `backend/uploads/private/`. On Render, set it to an absolute directory on the service's persistent disk so uploads survive deploys and restarts. Keep the existing default path unchanged until any existing uploaded files have been safely copied to the disk.

The server runs the reminder worker immediately at startup and polls once per minute. It creates one persistent notification for each unsubmitted published assignment per enrolled student at the 24-hour and 1-hour windows. A unique database key prevents duplicate reminders across repeated polls or multiple server instances. The database ledger and notification insert are committed together.

Run `npm.cmd run db:migrate` after confirming the configured development target and backup; the Stage 9.1 tests use the existing dedicated test database through `LMS_TEST_DB_NAME`, `AUTH_TEST_DB_NAME`, and `CMS_TEST_DB_NAME`.

Student LMS APIs are mounted under `/api/lms`; administrator module, lesson, enrollment and progress APIs use the existing session and CSRF authorization. Run migrations before starting the server. Set `LMS_TEST_DB_NAME` to a dedicated database named `nextgen_academy_test_*` to execute the LMS integration test.

## Stage 10 admin operations

Migrations `007`–`011` add persistent academy enquiries, admin activity and permissions, students' admin status, trainers, batches, public content, settings and media management. Runtime APIs require the matching database tables and grants. The admin curriculum editor can add, edit and delete modules and lessons; deleting curriculum also removes saved lesson progress, so the UI requires explicit confirmation.

### Dedicated MySQL integration database grants

Run these statements only from an authorized MySQL DBA or administrator account, targeting a dedicated test database. Replace only the test database name; do not use or modify the production database grant.

```sql
CREATE DATABASE IF NOT EXISTS `nextgen_academy_test_lms_stage8`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

GRANT ALL PRIVILEGES ON `nextgen_academy_test_lms_stage8`.*
  TO 'nextgen_app'@'127.0.0.1';

FLUSH PRIVILEGES;
```

The same pattern applies to authentication and CMS test databases. If migrations use separate `DB_MIGRATION_USER` credentials, grant the same database privileges to that migration account instead. Never grant test-database access to a production application account in a production deployment.

### Development-only LMS test enrollments

Set `TEST_ENROLLMENT_ENABLED=true` only in a development or isolated test environment. The administrator LMS interface exposes a test-enrollment action that requires a verified student ID and an administrator session plus CSRF verification.

Test enrollments are stored with `enrollment_source='test'`, a test reason, and the granting administrator ID. They do not create payment records or mark payment transactions as successful. The mechanism is rejected automatically when `NODE_ENV=production`, regardless of the test-enrollment flag.
