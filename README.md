# CafeHub ☕

CafeHub is a Persian (RTL) cafe directory website with a secure, single-administrator management panel. It started as a static landing page and is now a complete server-rendered web application: the public page, the cafe listings, every landing-page text, and the contact details are all read from a SQLite database and can be managed from the admin panel without touching HTML or code.

The original dark navy + gold visual identity, Persian typography, responsive layout, and existing images in `assets/` are preserved.

---

## Features

### Public website (`/`)

- Fully dynamic, server-rendered Persian landing page (`views/index.ejs`, EJS + Express).
- Hero section (title, gold-highlighted phrase, subtitle, primary button), "popular cafes" section heading, about section, and footer/contact details are loaded from the `site_content` table.
- Active cafes are loaded from the `cafes` table, ordered by newest insertion order (`id`). Inactive cafes are hidden automatically.
- Each cafe card opens the original details modal (image, rating, description, address, working hours, special offer), now populated from database values.
- Uploaded and seeded images are served from `/assets` and `/uploads`.
- A simple page-view counter is incremented on every visit to the landing page and shown on the dashboard.
- Accessible error pages for 404/5xx, and a friendly setup message if the database has not been seeded yet.
- If there are no active cafes, a tasteful empty state is shown instead of broken cards.

### Admin panel (`/admin`)

- **Login** with username **or** e-mail plus password (`/admin/login`). Session-based authentication, with logout from the sidebar.
- **Dashboard:** total cafes, active cafes, inactive cafes, average rating, landing-page views, recently updated cafes, and site status summary.
- **Cafe management (full CRUD):**
  - List all cafes with thumbnail, name, rating, publication status, last update time, and actions.
  - Create a cafe: name, short card description, full description, address, rating, working hours, special offer, publication status (`active` / `inactive`), and required image upload.
  - View individual cafe details.
  - Edit any field and optionally replace the image; publication status can be toggled in one click.
  - Delete a cafe after a confirmation dialog; its uploaded image is removed as well.
- **Landing content management (`/admin/content`):** edit hero heading/highlight/subtitle/button text, cafes section title/subtitle, about eyebrow/title/text, phone, e-mail, address, and the Instagram, Telegram and online-store links. Changes appear on the public page immediately after saving.
- **Responsive admin interface** with a separate dark navy + gold visual identity, a right-hand sidebar on desktop, and an off-canvas drawer with overlay on tablet/mobile.
- Flash success messages, inline Persian validation errors, empty states, and accessible labels/focus styles.
- Progressive enhancement: image preview + client-side upload checks, delete confirmations, and the mobile drawer are handled by `admin-assets/admin.js`; all rules are still enforced on the server.

### Security

- Password hashes with **bcrypt** (cost 12); plain-text passwords are never stored.
- Prepared/parameterized SQL statements everywhere (no string-concatenated user input).
- Session cookie `cafehub.sid`: `HttpOnly`, `SameSite=Lax`, `Secure` in production, 8-hour lifetime. Session ID is regenerated on login (prevents session fixation) and destroyed on logout.
- All `/admin` pages and state-changing endpoints are protected; anonymous page requests redirect to the login page, anonymous API-style requests receive `401`.
- Login failures return a generic message and are throttled in memory (5 failed attempts per IP per 15 minutes). Successful login resets the counter.
- Same-origin protection for non-GET requests in addition to `SameSite=Lax`, including handling of browsers that send `Origin: null` with `Sec-Fetch-Site: same-origin`.
- **Helmet** security headers with a strict Content-Security-Policy (no inline scripts or inline styles; only self-hosted scripts/styles plus Google Fonts). `X-Powered-By` is disabled.
- Strict server-side validation with Persian error messages for every cafe/content field, including rating range, e-mail, phone, and social-link schemes.
- Upload validation: maximum **2 MB**, magic-byte inspection for **JPEG / PNG / WebP / GIF** (MIME type and file extension alone are not trusted), memory storage before writing, random safe filenames, and no original filename usage.
- Old uploaded images are deleted only after a successful database update; seeded `/assets/...` images are never deleted by the application. Orphan files are cleaned up if a DB insert fails.
- EJS auto-escaping for all dynamic text; the only intentional HTML (the gold hero highlight) is built by a helper that escapes the title first and only wraps an exact substring found in it.
- Error pages never expose stack traces or internal details.

---

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Runtime | Node.js (>= 20; developed and tested on Node 22) | Simple, one language for server and tooling |
| Web framework | Express 5 | Minimal, widely used, easy to read for a university project |
| Templating | EJS 7 | Server-rendered HTML close to the original static markup; keeps RTL markup clear |
| Database | SQLite via `better-sqlite3` | Zero-configuration single-file database, synchronous API, perfect for a course project; persistent across restarts |
| Sessions | `express-session` (default MemoryStore) | Sufficient for a single-process local/demo deployment |
| Password hashing | `bcryptjs` | Pure JS bcrypt implementation, no native build issues |
| File uploads | `multer` 2 with `memoryStorage` | Enables signature (magic-byte) validation before writing to disk |
| Security headers | `helmet` 9 | CSP and standard hardening headers |
| Configuration | `dotenv` | `.env` support with safe development defaults |
| Tests | `node:test` + `supertest` | No extra test framework needed; real HTTP assertions |

Frontend uses plain CSS and vanilla JavaScript (original `css/style.css` + `js/script.js` for the public site, `admin-assets/admin.css` + `admin-assets/admin.js` for the panel). Fonts are loaded from Google Fonts (Vazirmatn + Poppins).

---

## Project structure

```
cafehub/
├── admin-assets/
│   ├── admin.css            # Admin panel styles (RTL, responsive)
│   └── admin.js             # Sidebar drawer, confirm dialogs, image preview/validation
├── assets/                  # Original images preserved and reused
├── css/
│   └── style.css            # Public landing page styles (original + small additions)
├── js/
│   └── script.js            # Public landing page behaviour (menu, scroll, cafe modal)
├── data/
│   ├── .gitkeep
│   └── cafehub.db           # Created at runtime (git-ignored)
├── scripts/
│   ├── migrate.js           # Create database + apply schema
│   ├── seed.js              # Admin, three original cafes, initial landing content
│   └── reset.js             # Delete DB + uploaded cafe images, then re-seed
├── src/
│   ├── app.js               # Express app: security, static files, sessions, routes, errors
│   ├── config.js            # Reads environment variables and defines paths/constants
│   ├── db.js                # SQLite connection + automatic schema application
│   ├── schema.sql           # Tables: admins, cafes, site_content, site_stats
│   ├── server.js            # HTTP server entrypoint
│   ├── lib/
│   │   ├── text.js          # Highlight builder, phone normalization, truncation, URL helpers
│   │   ├── upload.js        # Multer config, magic-byte detection, safe save/delete
│   │   └── validation.js    # Server-side validators + Persian messages
│   ├── middleware/
│   │   └── auth.js          # requireAdmin guard + guest-only login page
│   └── routes/
│       ├── public.js        # GET /
│       ├── auth.js          # /admin/login, /admin/logout
│       ├── admin.js         # Dashboard + /admin/content
│       └── cafes.js         # /admin/cafes CRUD
├── tests/
│   └── app.test.js          # End-to-end integration tests
├── uploads/
│   └── cafes/.gitkeep       # Uploaded cafe images (git-ignored)
├── views/
│   ├── index.ejs            # Dynamic public landing page
│   ├── error.ejs            # Error page
│   └── admin/
│       ├── login.ejs
│       ├── dashboard.ejs
│       ├── content.ejs
│       ├── partials/{header,footer}.ejs
│       └── cafes/{index,new,edit,show,_form}.ejs
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## Requirements

- **Node.js 20 or newer** (tested on Node 22) and npm.
- `better-sqlite3` is a native module; npm normally downloads a prebuilt binary for common Windows/macOS/Linux systems. If none is available, see [Troubleshooting](#troubleshooting).

---

## Getting started

```bash
# 1) Install dependencies
npm install

# 2) Create your local environment file
#    Windows (PowerShell):
copy .env.example .env
#    macOS / Linux:
#    cp .env.example .env

# 3) Create the database schema (optional: the app also does this on startup)
npm run db:migrate

# 4) Seed the initial admin account, cafes and landing content
npm run db:seed

# 5) Start the server
npm start
```

Then open:

- Public website: <http://localhost:3000/>
- Admin login: <http://localhost:3000/admin/login>

For auto-restart during development use `npm run dev` (Node's built-in `--watch`).

### Local development admin credentials

`npm run db:seed` creates a single administrator account using the defaults below when no `ADMIN_*` variables are set (these are **local development defaults only**):

| Field | Value |
| --- | --- |
| Username | `admin` |
| E-mail | `admin@cafehub.local` |
| Password | `CafeHub@2026` |

You can log in with either `admin` or `admin@cafehub.local` as the identifier. Both are case-insensitive.

> **Never use these credentials in production.** In production the seeder requires `ADMIN_USERNAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` to be set explicitly and refuses to fall back to the development password. Re-running the seeder after changing those variables updates the admin account (including its password hash).

---

## Environment variables

Copy `.env.example` to `.env` and adjust as needed. `.env` is git-ignored.

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `NODE_ENV` | `development` | Set to `production` to enable secure cookies, HTTPS-upgrade CSP directive, and strict secret/admin checks |
| `SESSION_SECRET` | Development fallback | Session signing secret. **Required** in production and must be at least 16 characters (use a long random value) |
| `DB_PATH` | `data/cafehub.db` | SQLite database path (relative to project root or absolute) |
| `UPLOAD_DIR` | `uploads` | Root folder for uploaded images; cafe images are stored in `<UPLOAD_DIR>/cafes` |
| `ADMIN_USERNAME` | `admin` (dev only) | Admin username used by the seeder |
| `ADMIN_EMAIL` | `admin@cafehub.local` (dev only) | Admin e-mail used by the seeder |
| `ADMIN_PASSWORD` | `CafeHub@2026` (dev only) | Admin password used by the seeder (minimum 8 characters), stored hashed |

Generate a strong secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## Database and seeding

SQLite database tables (`src/schema.sql`):

- **`admins`** — one administrator: unique case-insensitive username and e-mail, bcrypt password hash.
- **`cafes`** — name, short description, full description, image path + alt text, address, rating (0–5), hours, special offer, active flag, timestamps.
- **`site_content`** — single row (`id = 1`) holding all editable landing-page content.
- **`site_stats`** — key/value counters; currently `page_views`.

Database commands:

| Command | What it does |
| --- | --- |
| `npm run db:migrate` | Creates/updates the database file and applies `schema.sql` (`CREATE TABLE IF NOT EXISTS`, existing data is kept). |
| `npm run db:seed` | Creates or updates the admin account from env/defaults. Inserts the three original cafes **only if the `cafes` table is empty**. Inserts the original landing content **only if it does not exist yet**. Safe to re-run; it does not overwrite edited cafes or content. |
| `npm run db:reset` | Deletes the SQLite database file, removes uploaded cafe images (keeps `.gitkeep` and original `assets/`), then recreates the schema and seeds again. **Stop the running server first** so the database file is not locked. |

The Express app also applies the schema on startup (`src/db.js`), so `db:migrate` is a convenience/explicit step rather than a hard prerequisite.

### Seeded data

- **Admin:** one account from the environment (or local dev defaults above).
- **Cafes:** the three original cafes — **سونال** (Sonal), **ریونا** (Reyona), **میلانو** (Milano) — with their original `/assets/...` images, descriptions, ratings, addresses, hours, special offers, and active status.
- **Landing content:** matches the original static design exactly — hero title «به دنیای کافه‌ها خوش آمدید!» with «کافه‌ها» highlighted, original hero subtitle and button, cafe section titles, about section, phone, e-mail, address, and social links.
- **Stats:** `page_views` starts at `0`.

---

## Landing content fields

All fields below are edited in **پنل مدیریت → محتوای سایت** (`/admin/content`):

| Field | Where it appears on the public page |
| --- | --- |
| `hero_title` | Main hero heading. Must contain `hero_title_highlight` if a highlight is set |
| `hero_title_highlight` | Optional exact phrase from `hero_title`; rendered in gold (`<span class="hero__accent">`) |
| `hero_subtitle` | Text under the hero heading |
| `hero_button_text` | Label of the gold hero button (scrolls to cafes) |
| `cafes_title` / `cafes_subtitle` | Heading and subtitle of the cafes section |
| `about_eyebrow` | Small gold label above the about heading (optional) |
| `about_title` / `about_text` | About section heading and paragraph (newlines preserved) |
| `phone` | Footer phone link; `tel:` link is normalized, Persian digits supported (optional) |
| `email` | Footer e-mail link (`mailto:`) (optional) |
| `address` | Footer address (required) |
| `social_instagram` / `social_telegram` | Footer social icons; leave empty to hide an icon. Must be full `http(s)://` URLs |
| `social_store` | Online store link; accepts a full `http(s)://` URL, an internal path like `/shop`, or an anchor like `#home` (protocol-relative `//host` links are rejected). Leave empty to hide |

Validation is enforced on the server (required fields, max lengths, e-mail/phone formats, link schemes, and the highlight-phrase rule). If validation fails, the form is re-rendered with the submitted values and Persian error messages, and nothing is saved.

---

## Image uploads

- Accepted formats: **JPEG, PNG, WebP, GIF** — determined on the server by inspecting the first bytes (magic numbers) of the file, not just its MIME type or extension.
- Maximum size: **2 MB** per image.
- Files are received in memory by Multer, validated, then written to `uploads/cafes/` with a generated random name `Date.now()-<16 hex chars>.<ext>`; the original client filename and path are never used.
- The relative public path `/uploads/cafes/<file>` is stored in `cafes.image_path`.
- **Create:** an image is required.
- **Edit:** the image is optional; leaving it empty keeps the current image. Choosing a new valid image replaces the old one — the previous **uploaded** file is deleted only after the database update succeeds.
- **Delete:** deleting a cafe removes its database row and its uploaded image.
- Seed images live in `/assets/...` and are part of the project; the application never deletes them, even when the corresponding seeded cafe is deleted or its image is replaced.
- Uploaded files are served read-only at `/uploads/...` via `express.static` (directory listings/indexes disabled, dotfiles denied). Only regular image files written by the upload handler are stored there.

Client-side JavaScript validates type/size and previews the chosen image immediately, but the server re-validates every upload.

---

## Application routes

### Public

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | Dynamic Persian landing page (active cafes + content from DB) |
| GET | `/css/*`, `/js/*`, `/assets/*` | Original static CSS, JS, and images |
| GET | `/uploads/*` | Uploaded cafe images |
| GET | `/admin-assets/*` | Admin panel CSS/JS |

### Admin authentication

| Method | Path | Description |
| --- | --- | --- |
| GET | `/admin/login` | Login form (redirects to `/admin` if already logged in) |
| POST | `/admin/login` | Authenticate with `identifier` (username or e-mail) + `password`; regenerates session |
| POST | `/admin/logout` | Destroy session, clear cookie, redirect to login |

### Admin (login required)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/admin` | Dashboard with cafe stats, page views and recent activity |
| GET | `/admin/content` | Landing content edit form |
| POST | `/admin/content` | Validate + save landing content, redirect back with flash message |
| GET | `/admin/cafes` | List all cafes |
| GET | `/admin/cafes/new` | New cafe form |
| POST | `/admin/cafes` | Create cafe (multipart form with required image) |
| GET | `/admin/cafes/:id` | Cafe details |
| GET | `/admin/cafes/:id/edit` | Edit cafe form |
| POST | `/admin/cafes/:id` | Update cafe (multipart form, optional replacement image) |
| POST | `/admin/cafes/:id/delete` | Delete cafe and its uploaded image |

Notes:

- HTML forms use standard `POST` + redirect (no JavaScript-only mutations), so the panel works with JS disabled except for image preview and confirmation prompts.
- Unknown or malformed cafe IDs return a `404` error page.
- Invalid submissions return `422` with inline errors; anonymous mutations return `401`; anonymous page requests redirect (`302`) to `/admin/login`.
- Non-GET requests carrying an `Origin`/`Referer` belonging to another host are rejected with `403`; requests without these headers (e.g. `curl`, server-side clients, tests) are allowed through to normal session authentication.

### Server-side validation summary

- **Cafe:** name required (2–80 chars), address required (3–200), rating required numeric 0–5 (rounded to one decimal), full description required (5–2000), short description optional (max 180; falls back to a truncated portion of the description on the public card), hours optional (max 120), special optional (max 160), status must be `0` or `1`, image required on create and validated as described above.
- **Content:** required fields and max lengths, valid e-mail/phone when provided, `http(s)://` URLs for Instagram/Telegram, and store link starting with `http(s)://`, `/`, or `#`. The highlight phrase must be an exact substring of the hero title when both are provided.
- Phone input accepts Persian or Latin digits and is normalized for `tel:` links; spaces/dashes/parentheses are allowed.

---

## Testing

```bash
npm test
```

The suite uses Node's built-in test runner with Supertest against the real Express app. It runs in an isolated temporary directory with its own SQLite database and uploads folder, so your local `data/cafehub.db` and uploads are never touched.

Coverage (13 integration test groups plus a unit test for store-link validation):

1. Seeder creates one bcrypt-hashed admin, the three original cafes with their `/assets` images, and the original content.
2. Public page renders seeded content from the database and increments the page-view counter.
3. Unauthenticated visitors are redirected from admin pages and rejected (`401`) from all admin mutations/endpoints without changing data.
4. Wrong credentials are rejected; login with username or e-mail (case-insensitive) works; logout destroys the session.
5. Cross-site state-changing requests are rejected.
6. Same-origin browser form submissions (including `Origin: null` + `Sec-Fetch-Site: same-origin`) are accepted; untrusted null/malformed origins are rejected.
7. Creating a cafe with a real PNG upload persists the row and file (stored under a generated name), and the cafe appears publicly with its details and image.
8. Invalid fields, missing image, fake image bytes, and oversized images are rejected with Persian messages and leave no rows or files behind.
9. Editing updates fields, hides an inactive cafe from the public page, re-shows it when reactivated, replaces the image and deletes the old uploaded file only after success, and returns `404` for unknown IDs.
10. Content editing updates the database and public page immediately, escapes injected HTML safely, pre-fills the admin form, and rejects invalid content without saving.
11. Re-running the seeder is idempotent and never overwrites edited cafes or content.
12. Deleting a cafe removes its row and uploaded image; deleting a seeded cafe keeps the original `/assets` image intact.
13. Data persists after reloading the app from disk against the same database (simulating a server restart), while old in-memory sessions are no longer valid.
14. Store-link validation accepts `http(s)://`, single-slash internal paths, and `#anchors`, while rejecting protocol-relative (`//host`) and script/data URLs.

---

## Security and production notes

- **Session store:** `express-session`'s default `MemoryStore` is intentionally used for simplicity. Sessions are kept in process memory, so they are lost when the server restarts (users must log in again) and are not shared between multiple processes. If you deploy with multiple instances or need persistent/"remember me" sessions, switch to a proper session store such as Redis or a SQLite-backed store. Database data itself always persists in `data/cafehub.db`.
- **Production settings:** set `NODE_ENV=production`, a strong `SESSION_SECRET`, and explicit `ADMIN_*` variables before running the seeder; serve the app over HTTPS (e.g. behind a reverse proxy) so the `Secure` session cookie is sent. The production CSP removes the local-dev exception and enables `upgrade-insecure-requests`.
- **Brute-force throttle:** the login limiter is in memory and per process; it slows casual guessing and resets on restart. For real production use, pair it with a reverse-proxy rate limit or persistent store.
- **CSRF:** state-changing requests rely on `SameSite=Lax` cookies plus the same-origin `Origin`/`Referer` check described above. There is no separate CSRF token; adding one would be the next step for a high-security deployment.
- **Uploads:** treat uploaded files as untrusted input — only allow the configured types/size, keep filenames generated, and serve them from a separate `/uploads` path. Do not put executable content in `uploads/`.
- **XSS:** all EJS output uses `<%= %>` except the carefully constructed hero highlight from `buildHighlightedTitle()` (which escapes first). Do not add inline scripts/styles without updating the CSP.
- **Logs/errors:** errors are logged server-side only; clients get generic error pages. No stack traces or SQL details are exposed.
- **Backups:** back up both `data/cafehub.db` and the `uploads/` folder when deploying.

---

## Troubleshooting

- **`npm run db:reset` fails with `EBUSY`/`EPERM` on Windows:** stop the running server first, then run it again.
- **Port already in use:** set another port in `.env` (`PORT=3001`) or stop the other process.
- **`better-sqlite3` fails to load or install:** it is a native module. Ensure you are on a supported Node version (20+); run `npm rebuild better-sqlite3`. If no prebuilt binary exists for your platform, install platform build tools (on Windows: Visual Studio Build Tools with the C++ workload) and reinstall.
- **Fonts look different offline:** Vazirmatn and Poppins are loaded from Google Fonts; the pages still work without internet and fall back to Tahoma/system fonts.
- **The public page shows a setup message:** the database has no landing content yet — run `npm run db:seed` (or `npm run db:reset` to start fresh).
- **Forgotten local admin password:** set `ADMIN_PASSWORD` in `.env` and run `npm run db:seed` again; it updates the existing admin account's password hash. Or run `npm run db:reset` to wipe local data and start from the seeded state.

---

## Design notes

- The original `index.html` was replaced by the server-rendered `views/index.ejs`, which keeps the same structure and class names so the original styles and images continue to work.
- `js/script.js` was extended so the cafe modal reads its data from `data-*` attributes on each "مشاهده جزئیات" button instead of hard-coded HTML, and includes menu/scroll behaviour from the original page.
- `css/style.css` retains the original navy/gold theme with small additions: `[hidden]` handling, card description clamping, the footer-in-card layout, an empty state, preserved newlines for about/modal text, footer contact meta, and the error page.
- The admin panel has its own stylesheet and script (`admin-assets/`) sharing the navy + gold palette, so admin styles never interfere with the public site.
