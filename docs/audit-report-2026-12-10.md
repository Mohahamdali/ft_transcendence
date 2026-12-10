# Connecta: full audit against ft_transcendence v21.2, with fixes

Date: 2026-12-10. Branch: `audit-fixes-2026-12-10`, created from local `main` at `bc4a618`. Nothing was pushed.
This report contains no secret: every `.env` value is only described as "set" or "not set".
Page numbers are the ones printed at the bottom of the subject's pages.

---

## 1. Summary

**Points the team can safely claim once this branch is merged and pushed: 14** (8 from 4 majors + 6 from 6 minors). One more is likely (design system), and 4 more are at risk.

| # | Module (README) | Type | Status after the fixes | Points safe |
|---|---|---|---|---|
| 1 | Frameworks (Next.js + Django) | Major | Done | 2 |
| 2 | Real-time with WebSockets | Major | Done (live: chat, notifications, presence) | 2 |
| 3 | User interaction (chat, profile, friends) | Major | Done (live, 2 users at once) | 2 |
| 4 | Standard user management | Major | Done (live). Owner unclear, see S1 section | 2 |
| 5 | ORM | Minor | Done | 1 |
| 8 | Advanced search | Minor | Done **after 2 fixes** (it was not routed and it hid online users) | 1 |
| 10 | OAuth 2.0 with 42 | Minor | Done. **The 42 client secret expires on 2026-12-30** | 1 |
| 11 | 2FA | Minor | Done (live, including refusing a reused code) | 1 |
| 13 | Right-to-left (Arabic) | Minor | Done (live, 1 small fix) | 1 |
| 14 | GDPR | Minor | Done **after the fix** (files are now removed on deletion) | 1 |
| 9 | Design system | Minor | Likely: 25 exported components + palette, typography and icons | (1) |
| 6 | Notifications | Minor | **At risk**: chat messages, profile changes and blocks create no notification | 0 |
| 7 | File upload and management | Minor | **At risk**: `/media/` files can be downloaded without logging in | 0 |
| 12 | Multiple languages | Minor | **At risk**: backend error messages are shown in English in every language | 0 |
| 15 | Advanced chat | Minor | **At risk**: 2 of its 6 bullets need a game, and the project has none | 0 |
| | **Total safe** | | | **14** (15 with the design system) |

**Things that could get the whole project rejected:**
1. **None of these fixes is on GitHub yet, and the GitHub `main` is ahead of local `main`.** `origin/main` has 2 newer commits by S3 (`99dfaa3`, `c3678da`). Merging it into this branch gives conflicts in 6 files (section 8, risk 1). Only the repository is evaluated (VIII, p.31).
2. **Privacy Policy and Terms.** On local `main` they said sign-in, posting and messaging "are not available"; on `origin/main` they say "email delivery is not configured" and export/deletion are incomplete. Both are wrong. **Fixed on this branch** (en/fr/ar), but it only counts once merged.
3. **Browser console.** Every logged-out page showed a red 401 (`/api/users/me/`) and a 404 (`/favicon.ico`), plus 2 "preloaded but not used" warnings. **Fixed on this branch: 0 errors and 0 warnings on 32 page loads** (desktop, phone, Arabic).
4. **README.** PO and PM are not named (II.1.1, p.4–5: "All roles must be clearly documented"); Individual Contributions are "TBD"; `origin/main`'s README says only "10 of the required 14 points" are verified and points to a `docs/SUBJECT_COMPLIANCE.md` that is not in the repository.
5. **Stored XSS through uploads** (fixed): a `.html` file sent as `image/png` was served back as `text/html` from our own site.

**What's left to do (in order):** merge `origin/main` into this branch and resolve the 6 conflicts (S3 decides on presence); push. Renew the 42 secret before 2026-12-30. Name the PO and PM and fill in the README (each student). Then decide on the 4 at-risk modules (section 8).

---

## 2. What was run

| Check | Command | Result |
|---|---|---|
| Start | `make up` | All 5 services up and healthy (one retry after a Docker Hub network error) |
| Django checks | `docker compose exec backend python manage.py check` | No issues |
| Deploy checks | `manage.py check --deploy` | 2 warnings: `security.W004` (HSTS not set) and `security.W008` (`SECURE_SSL_REDIRECT`; Nginx does the redirect). The subject requires neither. |
| Migrations | `manage.py makemigrations --check --dry-run` | No changes detected |
| Backend tests **before** | `manage.py test` on `bc4a618` + uncommitted work | 117 tests, **8 failures** (7 search: app not routed; 1 notifications: friend requests created no notification) |
| Backend tests **after** | `manage.py test` on this branch | **136 tests, all OK.** One earlier test was replaced on purpose (`test_sixth_password_reset_request_is_throttled`, which encoded the old shared 5/hour limit). Every other test that passed before still passes. |
| Per app (passing before → after) | same | users 66 → 80, posts 5 → 8, search 0 → 7, notifications 10 → 11, chat 21 → 21, friends 5 → 5, profiles 4 → 4 |
| Type check | `docker compose exec frontend npm run lint` (`tsc --noEmit`) | No errors (the project's `lint` script is the type checker; no ESLint is installed) |
| Production build | `make up` (runs `next build`) | "Compiled successfully", "Linting and checking validity of types", 20/20 pages |
| Compose | `docker compose config --quiet` | Valid |
| Live API + WebSocket | `python3 live.py` (temporary script outside the repo): 2 users over `https://localhost` and `wss://localhost` | **74/74 functional checks pass** (the 75th line only counted the 2 browser accounts still in use; they were deleted afterwards) |
| Browser | Headless Google Chrome 151 through the DevTools protocol | 20 desktop pages, 8 phone pages (390×844), 4 Arabic pages: **0 console errors or warnings**, no sideways scrolling, footer legal links on every page |
| Emails | Brevo API `GET /v3/smtp/statistics/events` (sender address only) | "Confirm your email", "Reset your password", "Your data was exported" and "Your account was deleted" all **delivered** |
| Backend logs | `docker compose logs backend --since <final run>` | 652 lines: 0 tracebacks, 0 HTTP 5xx, 0 secret values |
| Rate-limit bug | curl through Nginx, before and after the fix | Before: a fake `X-Forwarded-For` got a fresh counter; everyone shared one counter. After: per-email 3/15 min with `Retry-After: 900`, per-IP 20/hour, fake headers ignored |
| Secrets | `git ls-files`, a search of all history for every `.env` value (values compared, never printed) | `.env` ignored, `.env.example` tracked, no `.env` value anywhere in history; `cookies.txt` was tracked (fixed) |
| Ports | `docker compose ps`, `ss -ltn` | Before: 80, 443 and **5432** on 127.0.0.1. After: only 80 and 443 (Nginx) |
| Merge check | `git merge-tree --write-tree HEAD origin/main` | 6 files conflict (section 8) |
| Clean-up | Django shell | 8 temporary accounts created (3 live runs × 2, plus 2 for the browser), **0 left** (3 real users remain). 1 test file (`probe.html`) removed from media |

---

## 3. Requirements (quoted word for word)

### General and mandatory rules

| # | Section, page | Requirement |
|---|---|---|
| G1 | III.2, p.8 | "If you don't follow them, your project will be rejected." |
| G2 | III.2, p.8 | "The project must be a web application, and requires a frontend, backend, and a database." |
| G3 | III.2, p.8 | "Git must be used with clear and meaningful commit messages. The repository must show: Commits from all team members. Clear commit messages describing the changes. Proper work distribution across the team." |
| G4 | III.2, p.8 | "Deployment must use a containerization solution (Docker, Podman, or equivalent) and run with a single command." |
| G5 | III.2, p.8 | "Your website must be compatible with the latest stable version of Google Chrome." |
| G6 | III.2, p.8 | "No warnings or errors about the Javascript code should appear in the browser console." |
| G7 | III.2, p.8 | "The project must include accessible Privacy Policy and Terms of Service pages with relevant content." / "Be easily accessible from the application (e.g., footer links)." / "Contain relevant and appropriate content for your project." / "Not be placeholder or empty pages." / "Missing or inadequate Privacy Policy/Terms of Service pages will result in project rejection." |
| G8 | III.2, p.8 | "Multiple users can be logged in and active at the same time." / "No data corruption or race conditions occur with simultaneous user actions." |
| G9 | III.3, p.9 | "A frontend that is clear, responsive, and accessible across all devices." |
| G10 | III.3, p.9 | "Store credentials (API keys, environment variables, etc.) in a local .env file that is ignored by Git, and provide an .env.example file." |
| G11 | III.3, p.9 | "The database must have a clear schema and well-defined relations." |
| G12 | III.3, p.9 | "Your application must have a basic user management system. Users must be able to sign up and log in securely:" / "At minimum: email and password authentication with proper security (hashed passwords, salted, etc.)." |
| G13 | III.3, p.9 | "All forms and user inputs must be properly validated in both the frontend and backend." |
| G14 | III.3, p.9 | "Any connection to the backend, from a browser, from a script, from an external API, etc., must use HTTPS. Connections inside the backend itself (e.g., web server and database, software inside your container(s)) can be without encryption." |

### Team, counting, evaluation and README

| # | Section, page | Requirement |
|---|---|---|
| T1 | II, p.4 | "All team members must actively participate and contribute to both the mandatory part and the modules." |
| T2 | II.1.1, p.4–5 | "Your team must assign the following roles" (Product Owner, Project Manager / Scrum Master, Technical Lead / Architect, Developers) / "All roles must be clearly documented in your README.md." |
| T3 | II.1.2, p.6 | "All team members must be able to explain the project and their contributions." |
| T4 | I, p.2 | "Only use AI-generated content that you fully understand and can take responsibility for." |
| M1 | IV, p.10 | "You will need to earn 14 points in total to complete your project. Each major module is worth 2 points, and each minor module is worth 1 point." |
| M2 | IV, p.11 | "Only fully functional and properly implemented modules will be counted toward your final score. Non-functional or incomplete modules = 0 points." |
| M3 | VII, p.30 | "The bonus part will be considered only if all required modules have been implemented corresponding to the minimum of 14 mandatory points." / "You can have a maximum of 5 points" |
| M4 | VIII, p.31 | "Only the work inside your repository will be evaluated during the evaluation." |
| M5 | VIII, p.31 | "During the evaluation, a brief modification of the project may occasionally be requested. This could involve a minor behaviour change, a few lines of code to write or rewrite, or an easy-to-add feature." |
| R1 | VI, p.27 | "The very first line must be italicized and read: This project has been created as part of the 42 curriculum by <login1>[, <login2>[, <login3>[...]]]." |
| R2 | VI, p.27 | "A "Resources" section listing classic references related to the topic (documentation, articles, tutorials, etc.), as well as a description of how AI was used — specifying for which tasks and which parts of the project." |
| R3 | VI, p.28 | "Individual Contributions: Detailed breakdown of what each team member contributed. Specific features, modules, or components implemented by each person. Any challenges faced and how they were overcome." |
| R4 | VI, p.28 | "Database Schema: Visual representation or description of the database structure. Tables/collections and their relationships. Key fields and data types." / "Modules: List of all chosen modules (Major and Minor). Point calculation (Major = 2pts, Minor = 1pt)." |
| R5 | VI, p.29 | "Your README must be written in English." |

### Claimed modules

| # | Section, page | Requirement |
|---|---|---|
| 1 | IV.1, p.12 | "Major: Use a framework for both the frontend and backend." / "Use a frontend framework (React, Vue, Angular, Svelte, etc.)." / "Use a backend framework (Express, NestJS, Django, Flask, Ruby on Rails, etc.)." |
| 2 | IV.1, p.12 | "Major: Implement real-time features using WebSockets or similar technology." / "Real-time updates across clients." / "Handle connection/disconnection gracefully." / "Efficient message broadcasting." |
| 3 | IV.1, p.12 | "Major: Allow users to interact with other users. The minimum requirements are:" / "A basic chat system (send/receive messages between users)." / "A profile system (view user information)." / "A friends system (add/remove friends, see friends list)." |
| 4 | IV.3, p.14 | "Major: Standard user management and authentication." / "Users can update their profile information." / "Users can upload an avatar (with a default avatar if none provided)." / "Users can add other users as friends and see their online status." / "Users have a profile page displaying their information." |
| 5 | IV.1, p.12 | "Minor: Use an ORM for the database." |
| 6 | IV.1, p.12 | "Minor: A complete notification system for all creation, update, and deletion actions." |
| 7 | IV.1, p.13 | "Minor: File upload and management system." / "Support multiple file types (images, documents, etc.)." / "Client-side and server-side validation (type, size, format)." / "Secure file storage with proper access control." / "File preview functionality where applicable." / "Progress indicators for uploads." / "Ability to delete uploaded files." |
| 8 | IV.1, p.13 | "Minor: Implement advanced search functionality with filters, sorting, and pagination." |
| 9 | IV.1, p.12 | "Minor: Custom-made design system with reusable components, including a proper color palette, typography, and icons (minimum: 10 reusable components)." |
| 10 | IV.3, p.14 | "Minor: Implement remote authentication with OAuth 2.0 (Google, GitHub, 42, etc.)." |
| 11 | IV.3, p.14 | "Minor: Implement a complete 2FA (Two-Factor Authentication) system for the users." |
| 12 | IV.2, p.13 | "Minor: Support for multiple languages (at least 3 languages)." / "Implement i18n (internationalization) system." / "At least 3 complete language translations." / "Language switcher in the UI." / "All user-facing text must be translatable." |
| 13 | IV.2, p.13 | "Minor: Right-to-left (RTL) language support." / "Support for at least one RTL language (Arabic, Hebrew, etc.)." / "Complete layout mirroring (not just text direction)." / "RTL-specific UI adjustments where needed." / "Seamless switching between LTR and RTL." |
| 14 | IV.8, p.19 | "Minor: GDPR compliance features." / "Allow users to request their data." / "Data deletion with confirmation." / "Export user data in a readable format." / "Confirmation emails for data operations." |
| 15 | IV.6, p.17 | "Minor: Advanced chat features (enhances the basic chat from "User interaction" module)." / "Ability to block users from messaging you." / "Invite users to play games directly from chat." / "Game/tournament notifications in chat." / "Access to user profiles from chat interface." / "Chat history persistence." / "Typing indicators and read receipts." / "The "Invite users to play games directly from chat" and "Game/tournament notifications in chat" features also require that at least one game (see "Gaming and user experience" section) be implemented." |

**Not in the subject** (extras the team added; they don't count as requirements, but they are tested once shown): email verification, password reset, rate limiting, 2FA recovery codes, HSTS.

---

## 4. One section per student

Ownership comes from the README (Team table, Features list, Modules table) and git history. In the README, 42 logins are S1 `mhamdali`, S2 `maen-naj` (the README said `maen-anj`; fixed), S3 `abkaram`, S4 `wikhamli`, S5 `eerriyag`.
Git identities: `Mohamed Hamdali` and `mohamed` (S1); `Mahmoud En-Najy` (S2); `Abderrahman Karam`, `user01` and `karamu-ser` (S3, matching the email); `wi_am` and `wiam` (S4); `Elmehdi Erriyagui` (S5). **`Elkhodaa` (3 commits) and `l7aj` (3 commits) can't be matched**; the students behind them must say who they are.

### S1 (mhamdali): auth, users, database, OAuth 42, 2FA, GDPR

| Item | Status | Evidence | Live result |
|---|---|---|---|
| Sign up, hashed and salted password (G12) | Done | `users/views/register.py:register`, `validators.py` | 201; weak password, bad username → 400 with readable text |
| Email verification (extra) | Done | `users/views/verify_email.py:verify_email` | Login before confirming → 403; fake token → `?verified=0`; real link → `?verified=1`; email delivered |
| Login / logout / current user | Done | `views/login.py:login_view`, `views/logout.py`, `views/me.py:current_user`, new `current_session` | Email in upper case accepted; `sessionid` Secure; 2 users logged in at once |
| Password reset (extra) | Done | `views/password_reset.py` | Email delivered; new password works; link works once |
| Rate limits (the reported bug) | **Fixed** | `users/throttles.py`, `config/settings.py`, `infra/nginx/default.conf` | 4th request for one email → 429 `Retry-After: 900`; other emails still work; fake headers ignored |
| Validation front + back (G13) | Done **after fix** | `frontend/app/register-form.tsx` (username `pattern`) | Backend refuses spaces/@; the form now does too |
| HTTPS (G14) | Done | Nginx TLS 1.2/1.3; HTTP → 301 | DB port no longer published |
| `.env` / `.env.example` / secrets (G10) | Done **after fix** | `.gitignore`, `.env.example` | `cookies.txt` (yours, `608978f`) no longer tracked |
| DB schema (G11) | Done (code) / **docs wrong** | `users/models.py`, migrations 0001–0006 | `docs/database-schema.md` still says "planned, not implemented in v0.0.1" |
| OAuth 42 (module 10) | Done | `views/oauth42.py:ft_login`, `ft_callback`, `_find_or_create_user` | 302 to `api.intra.42.fr/oauth/authorize`; the secret is valid until **2026-12-30** |
| 2FA (module 11) | Done | `views/two_factor.py` | QR + key; code required at login; wrong code 400; **reused code 400**; disable works; UI shows the QR in Chrome |
| GDPR (module 14) | Done **after fix** | `views/gdpr.py:export_my_data`, `delete_my_account`, `_uploaded_files` | Export: 11 sections, no hash or secret, email delivered. Delete: wrong password 400; files **3 before → 0 after**; email delivered |
| Standard user management (module 4) | Done (but see question) | Shared with S4: `users/models.py` (bio, is_online, last_seen), `profiles/` | Profile update, avatar/cover, online status, profile page all pass |

**Problems found and fixed:** the rate-limit bug (4 parts), the 401 console error from `/me`, files left after deletion, no username check in the form, the tracked `cookies.txt`, the published DB port. Details in section 5.

**What you must still do:**
1. Renew the 42 secret on the intra app page before **2026-12-30**, update `FT_CLIENT_SECRET` in `.env`, run `make up`.
2. Do one real 42 login with someone else's 42 account (I could not sign in on 42).
3. Fix `docs/database-schema.md` (line 1 says "planned") and the README schema table (section 4, README list).
4. Decide with the team who owns "Standard user management": the README (`README.md:157`) says S1, but you said a teammate claims it. The bullets are mostly S4's profile work plus your User fields.
5. Small optional clean-ups in your part: the old test page `frontend/app/page1/page.tsx` (from `e30e1bb`) and the test endpoint `/api/users/secret/` (`views/test_perm.py`) are still reachable.
6. Backend error texts (for example "This password is too common.") are shown in English in all languages. That affects S4's i18n module (section 8, risk 5).
7. Write your Individual Contributions and AI usage lines in the README.

**Questions the evaluator will likely ask you:**
- How is the password stored? (PBKDF2-SHA256, 1,000,000 iterations, random salt; `make dbshell` shows `pbkdf2_sha256$1000000$…`)
- Why sessions and CSRF and not JWT? What does the CSRF token protect?
- Walk me through the 42 OAuth flow. What is `state` for? What happens if a 42 account has the same email as an existing local account?
- How does TOTP work? Why is a code refused the second time? (`totp_last_step`)
- Show me: export your data, delete your account. Are your photos gone? Did you get an email?
- Why did "too many attempts" appear after 2 tries, and how did you fix it? (section 5, F1–F4)
- Live change: "add a `phone` field to the user": `make makemigrations ARGS=users`, then `make up`.

### S2 (maen-naj): posts, comments, likes, uploads, ORM, design system

| Item | Status | Evidence | Live result |
|---|---|---|---|
| Posts, feed, pagination | Done | `posts/views.py:posts_list`, `views_detail.py:post_detail` | Create with image 201; edit 200; feed `count/next/previous/results` |
| Reactions, comments | Done | `posts/views.py:post_like_toggle`, `post_comments`, `comment_detail` | haha 200; comment 201; delete own 204; B can't delete A's post (403) |
| ORM (module 5) | Done | Django models and migrations for every app | — |
| File upload (module 7) | **Partial** | `posts/views.py:posts_list`, `profiles/serializers.py` | Bullets: types ✓; client + server validation ✓ (client part fixed); **access control ✗** (a visitor without a session gets 200 on any `/media/` file); preview: images in the feed ✓, composer shows only an icon and name; progress bar ✓; delete ✓ (fixed: deleting a post now removes its files) |
| Design system (module 9) | Likely Done | `components/ui.tsx` (9), `icons.tsx` (14), `logo.tsx` (2); palette and fonts in `app/globals.css` `@theme` | No documentation page; be ready to list the 10 components |

**Problems found and fixed:**
- **Stored XSS**: `page.html` declared as `image/png` was saved and served as `text/html` on our origin. It is now refused by extension, and Nginx forbids scripts under `/media/`.
- Deleting a post left its files on disk.
- The composer had no client-side size or type check.
- The 2 console warnings caused by the logo link and placeholder cover (shared components).

**What S2 must still do:**
1. Decide on access control for `/media/`: serve files only to logged-in users, for example by replacing `serve` in `config/urls.py` with a view that checks `request.user.is_authenticated`.
2. Consider a real image preview in the composer.
3. 4 orphan files from 2026-12-07 and 2026-12-09 are on disk with no row; they were created before the fix.
4. `post_translate` sends post text to Google's unofficial endpoint, and its error text is French only ("Aucun texte à traduire.").

**Questions the evaluator will likely ask:** Where is the file type checked, on the client and on the server? Can someone who is not logged in open an uploaded file? Show me 10 reusable components. What happens to the files when I delete a post?

### S3 (abkaram): architecture, Channels, WebSockets, Redis, chat, advanced chat

| Item | Status | Evidence | Live result |
|---|---|---|---|
| Real-time (module 2) | Done | `chat/consumers.py`, `notifications/consumers.py`, `core/consumers.py` | Message reaches the other user live; notifications pushed live; online status set on connect |
| Chat (module 3) | Done | `chat/views.py`, `chat/services.py` | Conversation 201; history event; message stored; visitor refused on the socket |
| Advanced chat (module 15) | **Partial** | blocks, profile links, history, typing, read receipts | Block → "This conversation is not available."; typing and read receipt received. **"Invite users to play games" and "Game/tournament notifications" can't exist without a game** (IV.6, p.17) |

**Problems found:** none in the live tests. **Not fixed: the merge situation.** `origin/main` has 2 of your commits (`99dfaa3`, `c3678da`) that are not in local `main`. Uncommitted presence work found on this machine (`core/presence.py` and changes to `chat/consumers.py`, `core/consumers.py`, `users/views/logout.py`) was committed unchanged as `ab293ed` so nothing is lost. It conflicts with your refactor in `chat/consumers.py` and `core/consumers.py`.

**What S3 must still do:**
1. Merge `origin/main` into this branch and choose one presence design (yours in `core/consumers.py`, or the shared `core/presence.py` that `logout.py` uses through `force_offline`).
2. Confirm with the team whether Advanced chat stays claimed, since 2 of its bullets need a game.
3. As Tech Lead, review the commits on this branch.

**Questions the evaluator will likely ask:** What happens when the connection drops? (The frontend reconnects with backoff: `app/chat/page.tsx`, `components/messenger-panel.tsx`.) How does one message reach both users? (Channel layer group `chat_<room>`.) How does blocking work?

### S4 (wikhamli): profile, friends, avatar, i18n, RTL

| Item | Status | Evidence | Live result |
|---|---|---|---|
| Profile and avatar (modules 3 and 4) | Done | `profiles/views.py:my_profile`, `user_profile`, `profiles/serializers.py` | Bio + avatar + cover 200; fake image 400; other user's profile 200; default cover/initial shown when there's no image |
| Friends (modules 3 and 4) | Done **after fix** | `friends/views.py` | Request 201 → seen → accepted → in the list; A notified live. Notifications were missing; the file was taken unchanged from `origin/main` `c3678da` |
| Languages (module 12) | **Partial** | `lib/i18n.tsx`, `translations/{en,fr,ar}.json` (498 keys each, none missing) | Switcher works. **Backend error texts are English in all languages**, which risks the bullet "All user-facing text must be translatable" |
| RTL (module 13) | Done **after small fix** | `lib/i18n.tsx` sets `dir="rtl"` | Arabic pages mirrored, no sideways scrolling; `@username` showed as `username@` (fixed) |

**What S4 must still do:** translate backend messages (for example, map the known backend error texts to translation keys in the forms, or turn on Django's `LocaleMiddleware` and send the chosen language). Check every page in Arabic by hand.
**Questions the evaluator will likely ask:** Switch to Arabic on every page; is anything still in English? How does the app know the language? Add a 4th language.

### S5 (eerriyag): notifications, search, Docker, Nginx, HTTPS, legal pages, tests

| Item | Status | Evidence | Live result |
|---|---|---|---|
| Notifications (module 6) | **Partial** | `notifications/services.py`, `notifications/consumers.py` | Reaction, comment and friend-accepted events arrive live; unread count and "read all" work. **No notification for chat messages, profile updates or blocks** |
| Advanced search (module 8) | Done **after 2 fixes** | `search/views.py:SearchView`, `config/urls.py` | Users and posts found; sort; pagination (`count`, `next`); bad sort 400; visitor 403 |
| Docker, single command (G4) | Done | `compose.yaml`, `Makefile` | `make up` builds and starts everything |
| Nginx / HTTPS (G14) | Done **after fixes** | `infra/nginx/default.conf` | TLS 1.2/1.3; HTTP → 301; real client IP passed; scripts forbidden in `/media/` |
| Legal pages (G7) | Done **after fix** | `app/privacy`, `app/terms`, `policy.*` keys | Footer links on every page; text now describes the real data |

**Problems found and fixed:**
- `apps.search` was never in `INSTALLED_APPS` or `config/urls.py`, so it gave 404.
- A missing `online` parameter was read as `False`, which hid every online user.
- The legal texts were outdated.
- Nginx passed the client's own `X-Forwarded-For`.
- The `makemigrations` target wrote inside the container.
- The database port was published.

**What S5 must still do:** decide whether every create/update/delete action needs a notification (subject wording: "for all creation, update, and deletion actions"); have the team read and approve the new legal text; the certificate expires 2027-01-06 (`make fclean` deletes it together with the data; to renew only the certificate, remove the `dev_tls_certs` volume).
**Questions the evaluator will likely ask:** Show the single command. Which ports are open? Show that HTTP goes to HTTPS. What does the Privacy Policy say you store? Create, edit and delete something: did a notification appear?

---

## 5. Student 1 change log (every change in your part)

Your work that was uncommitted before the audit was committed **unchanged** first, so your own changes and mine stay separate:
`2ef166c` (backend), `1f80154` (tests), `99e1dc9` (frontend), `f40819b` (earlier audit). The rest are my changes.

### F1. The real client address reaches Django, and nobody can fake it (part of the email rate-limit bug)
- **Files:** `infra/nginx/default.conf` (all 4 `location` blocks); `backend/config/settings.py` (`REST_FRAMEWORK["NUM_PROXIES"] = 1`). Commits `e5aeb10` and `a6841b1`.
- **Old behaviour:** Nginx sent `X-Forwarded-For: $proxy_add_x_forwarded_for`, which is "whatever the client sent, plus the real address". Uvicorn (`--forwarded-allow-ips='*'`) takes the **left-most** value, and DRF with no `NUM_PROXIES` used the **whole header** as the client id. So `curl -H "X-Forwarded-For: 10.9.8.1"` got a brand-new counter each time (tested: 3 fake addresses → 3 × 200 after the real counter was already at 429).
- **New behaviour:** Nginx sets `X-Forwarded-For` and `X-Real-IP` to `$remote_addr` (the address Nginx sees), dropping anything the client sent. DRF reads the last address in the header (`NUM_PROXIES = 1`, because there is exactly one proxy: Nginx). Live: with fake `X-Forwarded-For` or `X-Real-IP` → still 429. The counter key is the host address `172.20.0.1`, not Nginx's `172.20.0.6`.
- **Why:** a rate limit is useless if each request can pick its own identity.
- **How to explain it:** "Behind a proxy, the IP Django sees is the proxy's. Nginx now writes the real address itself and throws away the client's version, and DRF is told there is one proxy, so it trusts only that value."

### F2. Limits per email address, plus a higher per-IP limit
- **Files:** `backend/apps/users/throttles.py`: new `EmailAddressThrottle` (`parse_rate`, `get_cache_key`), `PasswordResetEmailThrottle`, `EmailVerificationEmailThrottle`. `views/password_reset.py:password_reset_request` and `views/verify_email.py:resend_verification_email`: `@throttle_classes` gets the email throttle as well. `config/settings.py`: rates. Commit `a6841b1`.
- **Old behaviour:** one counter per IP, 5 per hour, for each endpoint. Every visitor reaches Django from the same Docker address, so all users shared one counter: after 5 requests in total, nobody could get a reset link for an hour. Earlier audit runs had already used most of it, which is why you saw "too many attempts" after 2 tries.
- **New behaviour:** each email address gets 3 requests per 15 minutes (`"password_reset_email": "3/15m"`, `"email_verification_email": "3/15m"`), and each client IP gets 20 per hour. The email is lower-cased and trimmed, then hashed with SHA-256 before it becomes the cache key, so no email address is stored in Redis. A request with no email only uses the IP limit. Known and unknown emails get exactly the same answers and the same limits, so the limit can't reveal which emails exist.
- **`parse_rate`:** DRF's own parser reads only the first letter of the period, so `"3/15m"` would mean 3 per minute. The override reads the number before the unit (15 × 60 s).
- **Why:** one person must not be able to block the reset link of every other user, or of a chosen victim.
- **How to explain it:** "There are two locks: one per email address, so you can't spam one inbox, and a looser one per IP, so one machine can't try thousands of addresses. Blocking one email doesn't affect anyone else."

### F3. `Retry-After` and "try again in N min" in 3 languages
- **Backend:** no code needed. DRF already adds the `Retry-After` header (seconds) to every 429; tests now check it (`0 < Retry-After ≤ 900`). Live: `Retry-After: 900` for the email limit and `3600` for the IP limit.
- **Frontend files (commit `c405bed`):**
  - `lib/api.ts`: `ApiResult.retryAfter` (new optional field); `apiPost` reads the `Retry-After` header; new `tooManyRequests(retryAfter)` returns `{ message: "auth.tryAgainIn", values: { minutes } }`, rounded up to at least 1 minute, or the old `auth.tooManyRequests` if there is no header.
  - `components/ui.tsx:Notice`: accepts optional `values` and passes them to `t()` (it already supported `{minutes}` placeholders). This is a shared component; the change is additive.
  - On 429, these now show the wait: `app/forgot-password/forgot-password-form.tsx`, `app/login/login-form.tsx` (login, 2FA code, resend verification), `app/register-form.tsx`, `app/reset-password/reset-password-form.tsx`, `app/settings/security/page.tsx`.
  - `translations/{en,fr,ar}.json`: new key `auth.tryAgainIn` ("Too many attempts. Please try again in {minutes} min.").
- **Old behaviour:** "Too many attempts. Please wait a moment", with no idea how long.
- **How to explain it:** "The server says how many seconds to wait in a standard header; the page turns that into minutes in the user's language."

### F4. Rate-limit counters in Redis
- **File:** `backend/config/settings.py`: `CACHES` uses `django.core.cache.backends.redis.RedisCache` at `REDIS_CACHE_URL` (default `redis://redis:6379/1`, key prefix `connecta`). When the command is `manage.py test`, a private `LocMemCache` is used instead. Commit `d2c5b6b`.
- **Old behaviour:** Django's default local-memory cache, private to each process. Today there is one Uvicorn worker, so it worked. With 2+ workers each would count separately (limits × N), and every restart reset all limits.
- **New behaviour:** all workers share the counters in Redis database 1 (database 0 stays for Channels). Live: keys such as `connecta:1:throttle_password_reset_email_<sha256>` appear in Redis.
- **Why tests use local memory:** `cache.clear()` in the tests would otherwise wipe the live counters, and the tests would depend on Redis being up.
- **How to explain it:** "Rate limits must be counted in one shared place. Redis is already in the stack, so the cache lives there, in its own database."
- **Tests for F1–F4:** `backend/apps/users/tests/test_throttling.py`, 10 tests: 4th reset per email → 429 with Retry-After and only 3 emails sent; case and spaces ignored; blocking one email doesn't block another; known and unknown emails get the same answers; 21st request per IP → 429 and another IP still works; a fake left-most `X-Forwarded-For` doesn't escape the limit; 2 clients behind the proxy get separate counters; the same for verification resend; the resend limit doesn't block password reset; 11th login → 429.

### F5. `/api/users/session/`: no failing request on logged-out pages
- **Files:** `backend/apps/users/views/me.py`: new `current_session`; `urls.py`: `path("session/", current_session)`; `frontend/lib/api.ts:fetchCurrentUser` and `app/settings/security/page.tsx` call it; tests `tests/test_session.py` (4). Commit `6a320e5`.
- **Old behaviour:** every page called `/api/users/me/`, which answers 401 to visitors. Chrome prints any 4xx response as a red console error, on login, register and the legal pages.
- **New behaviour:** `session/` always answers 200: `{"is_authenticated": false}` for visitors, or exactly the `/me` body when logged in. `/me` itself is unchanged (still 401), so nothing else breaks.
- **How to explain it:** "Asking 'am I logged in?' isn't an error when the answer is no, so that question now has its own endpoint that always answers 200."

### F6. GDPR deletion removes uploaded files
- **File:** `backend/apps/users/views/gdpr.py`: new `_uploaded_files(user)`; `delete_my_account` collects the user's avatar, cover and post attachment files **before** `user.delete()`, then deletes them from storage **after** the database delete succeeds. A file that can't be deleted (`OSError`) doesn't stop the response. Tests: `tests/test_gdpr.py:DeleteFilesTests` (the user's 3 files removed, another user's file kept; wrong password keeps files). Commit `6afda98`.
- **Old behaviour:** rows deleted, files left on disk and still downloadable (3 of 3 in the earlier live test).
- **New behaviour:** live, 3 files before → 0 after.
- **Why that order:** if the database delete failed, the files would still match a living account.
- **How to explain it:** "Deleting an account must delete everything, including photos. We remember the file names, delete the account, then delete the files."

### F7. Username check in the register form
- **File:** `frontend/app/register-form.tsx`: the username field gets `pattern="[\p{L}\p{N}_.+\-]+"`, `title` and `hint` (`auth.usernameHint` in 3 languages). Commit `166ada0`.
- **Old behaviour:** only the backend refused spaces, `@` and symbols.
- **New behaviour:** the browser refuses them before sending. It uses the same characters as Django's `UnicodeUsernameValidator` minus `@`, so Arabic names still work (checked: `محمد` passes; `a b` and `a@b` fail).
- **How to explain it:** "The subject wants validation on both sides; the form now applies the same rule as the server."

### F8. `cookies.txt` no longer tracked
- **Files:** `cookies.txt` removed from the index (the local file is kept); `.gitignore` gets `cookies.txt` and `*.cookies`. Commit `4c9b73e`. You added it in `608978f`.
- **Why:** it is a curl cookie jar with a `sessionid` line. The session is expired, but session cookies must never be committed. History was not rewritten.

### F9. Database port not published
- **File:** `compose.yaml`: the `ports: "127.0.0.1:5432:5432"` block of `db` removed (you added it in `8bb8319`). Commit `047c370`.
- **Why:** PostgreSQL (`ssl = off`) was reachable from the host. The subject allows unencrypted connections only inside the backend. Services use the internal network; `make dbshell` uses `docker compose exec`.

### F10. `make makemigrations` writes on your machine
- **File:** `Makefile`, `makemigrations` target: now `docker compose run --rm --user "$(id -u):$(id -g)" -v ./backend:/app backend python manage.py makemigrations $(ARGS)`. Commit `d73f84a`.
- **Old behaviour:** ran inside the running container, which has no source volume, so the new migration file was lost at the next `make up`.
- **Checked:** `make makemigrations ARGS="--empty users --name audit_probe"` created `0007_audit_probe.py` on the host, owned by your user. It was deleted afterwards.
- **How to explain it (live change):** "Add the field in `models.py`, run `make makemigrations ARGS=users`, then `make up`; the backend applies migrations when it starts."

### F11. README login typo
- `README.md`: `maen-anj` → `maen-naj` (line 1 and the team table). Commit `da50e8c`.

**Not changed in your part, on purpose:**
- `/me` still answers 401.
- Uvicorn still runs with `--forwarded-allow-ips='*'`. That's safe because port 8000 is not published and Nginx overwrites the header; if someone ever publishes 8000, restrict it to Nginx's network.

---

## 6. Change log for the other students' parts

| Owner | File | What changed | Why | Commit |
|---|---|---|---|---|
| S3 (+ unknown author) | `core/presence.py`, `chat/consumers.py`, `core/consumers.py`, `users/views/logout.py` | Uncommitted presence work committed **unchanged** | Keep it; it conflicts with S3's refactor on `origin/main` | `ab293ed` |
| unknown | `components/notifications/NotificationBell.tsx`, `lib/chat-friends.ts`, `lib/sound.ts` | Uncommitted files committed **unchanged** (imported nowhere yet) | Keep them | `f64161e` |
| S5 | `infra/nginx/default.conf` | `X-Forwarded-For`/`X-Real-IP` set to `$remote_addr` in every location | F1 (spoofing) | `e5aeb10` |
| S5 | `config/settings.py`, `config/urls.py` | `apps.search.apps.SearchConfig` added; `path("api/search/", …)` | Search gave 404; 5 tests failed | `b2baf5b` |
| S5 | `search/views.py`, `search/tests.py` | Online filter applied only if `online` is in the query (+2 tests) | Online users were never found | `8e4cdd4` |
| S5 | `Makefile` | `makemigrations` runs with the source mounted | F10 | `d73f84a` |
| S5 | `compose.yaml` | DB port removed | F9 | `047c370` |
| S5 | `translations/*.json` (`policy.*` only) | Privacy Policy and Terms rewritten in en/fr/ar; Google Translate mentioned | G7, rejection risk | `b46a25b`, `5ac0b12` |
| S5 | `infra/nginx/default.conf` | `Content-Security-Policy: script-src 'none'; form-action 'none'` on `/media/` | Uploaded HTML or SVG can't run scripts | `73a60ab` |
| S4 | `friends/views.py` | Taken **unchanged** from `origin/main` `c3678da` | Friend events created no notification (test failed) | `a72b2b0` |
| S4 | `app/home-content.tsx`, `components/profile/ProfileView.tsx` | `dir="ltr"` on the `@username` line | Showed `username@` in Arabic | `926be3a` |
| S2 | `posts/serializers.py`, `posts/views.py:posts_list`, `posts/tests.py` | File extension must match an allowed type (+2 tests) | Stored XSS through `.html` uploads | `3742644` |
| S2 | `posts/views_detail.py:post_detail`, `posts/tests.py` | Deleting a post deletes its files (+1 test) | Files stayed on disk and online | `fa3fe8b` |
| S2 | `components/posts-feed/use-posts-feed.ts:publishPost`, translations | Client-side check of type, extension, 5 MB and 10 files; `posts.invalidAttachment` key | Upload module bullet "Client-side and server-side validation" | `0dd42aa` |
| S2 | `components/logo.tsx`, `app/home-content.tsx`, `components/profile/ProfileView.tsx` | Logo link `prefetch={false}`; `priority` removed from the placeholder cover image | 2 Chrome "preloaded but not used" warnings on every load | `3b09bab` |
| S2 | `app/icon.svg` (new) | Logo as the site icon | 404 for `/favicon.ico` in the console | `22ede74` |
| S2 | `components/ui.tsx:Notice` | Optional `values` prop | F3 (wait time) | `c405bed` |

---

## 7. Whole-project mandatory rules

| Rule | Status | Evidence | What's left |
|---|---|---|---|
| G2 frontend + backend + database | Done | Next.js, Django/DRF, PostgreSQL | — |
| G3 commits from all members, clear messages | **Partial** | 73 commits on all branches before the audit, from 11 identities; vague messages: "update" ×8, "updating" ×2, "Save uncommitted changes", "It's hard to explain :(", "straight from the heart", "*6 orange" | History can't be rewritten; from now on, clear messages. Identify `Elkhodaa` and `l7aj` |
| G4 single command | Done | `make` / `make up` | — |
| G5 latest Chrome | Done | Chrome 151 (headless): all pages render; login and 2FA setup work through the real UI | A manual check in a normal window |
| G6 no console warnings or errors | **Done after fixes** | 0 errors and 0 warnings on 20 desktop + 8 phone + 4 Arabic page loads | Only on this branch until merged |
| G7 Privacy Policy and Terms | **Done after fix** | `/privacy`, `/terms` → 200; footer links on every page; text matches the data stored | Team review; on `origin/main` the text is still wrong |
| G8 multiple users at once | Done | 2 users logged in, chatting and notified at the same time; atomic 2FA step; unique constraints | No load test |
| G9 responsive | Done | No sideways scroll at 390 px on 8 pages; RTL correct | — |
| G10 `.env` ignored, `.env.example` | Done | `.env` ignored; every `.env` key is documented in `.env.example`; `cookies.txt` untracked | — |
| G11 schema | Partial | Models and migrations fine | `docs/database-schema.md` and the README schema are outdated |
| G12 secure sign-up/login | Done | See S1 | — |
| G13 validation front + back | Done (auth, upload) | Register pattern, upload checks | Other forms were not reviewed one by one |
| G14 HTTPS everywhere outside | **Done after fix** | HTTP → 301; TLS 1.2/1.3; only 80/443 published; 42 and Brevo over HTTPS | Certificate expires 2027-01-06 |
| T2 roles in README | **Missing** | README: "the PO and the PM must still be named" | Name them |
| R1 first line | Done after fix | Login typo fixed | — |
| R2 AI usage per part | **Partial** | General paragraph only (`README.md:217`) | Each student adds a line |
| R3 Individual Contributions | **Missing** | "TBD" (`README.md:195-203`) | Each student writes theirs |
| R4 modules / schema | **Partial** | Local README: every status "Planned"; `origin/main` README: "10 of the required 14", many marked "not verified" | Update after the merge (list below) |
| M4 only the repo counts | **At risk** | 28 commits on this branch, not pushed; `origin/main` is 2 commits ahead of local `main` | Merge, resolve, push |
| M5 live modification | Done after fix | `make makemigrations` now writes on the host | Practise once |

**README errors to fix after the merge** (not edited here because S3 rewrote most of the README on `origin/main` today; editing it on this branch would only add conflicts):
- `origin/main`: "Development prototype … not ready to claim the subject's 14 module points"; "the latest conservative module audit verifies 10 of the required 14 points"; it links `docs/SUBJECT_COMPLIANCE.md`, which is not in the repository.
- `origin/main` features table: "Automated tests submit outdated payloads" (S1, false: 80 users tests pass); "Search … not included in root URL routes" (fixed); "GDPR: Export omits social content; deletion may leave uploaded files; email delivery is not configured" (all three now false).
- Both versions: PO and PM not named; "Communication channel: TBD"; Individual Contributions "TBD"; owner of module 4 is S1 (to confirm); no AI-usage line per student.
- Local version: line 5 "Work in progress"; module statuses "Planned"; schema rows "(planned)"; `docs/database-schema.md` line 1 "planned, not implemented in v0.0.1"; "Known limitations" says the legal pages "must be updated" (done).

---

## 8. Risks and smallest fixes still open (most serious first)

| # | Risk | Effect | Smallest fix | Owner |
|---|---|---|---|---|
| 1 | This branch is not merged or pushed, and `origin/main` is 2 commits ahead | The evaluated repo has none of the fixes: search 404, wrong legal text, console errors, GDPR files left | `git merge origin/main`, then resolve: **`Makefile`**: keep upstream's target line `makemigrations: ##…` with this branch's recipe line; **`translations/*.json`**: keep upstream's changes plus this branch's `policy.*` lines; **`chat/consumers.py`, `core/consumers.py`**: S3 chooses one presence design (if it's upstream's, check `users/views/logout.py`, which imports `force_offline` from `core/presence.py`). Then `make up`, `make test`, push | S3 + all |
| 2 | 42 client secret expires 2026-12-30 | OAuth = 0 after that date | Generate a new secret on the intra app page; update `.env`; `make up` | S1 |
| 3 | README roles and contributions missing | Mandatory README rules | Name the PO and PM; fill in contributions and AI usage; apply the list in section 7 | All |
| 4 | `/media/` readable without login | Upload module bullet "proper access control" | Serve media through a view that checks `request.user.is_authenticated` | S2 |
| 5 | Backend texts are English in all languages | i18n bullet "All user-facing text must be translatable" | Map backend messages to keys in the forms, or enable `LocaleMiddleware` and send the language | S4 (+ S1 for auth messages) |
| 6 | Notifications don't cover every create/update/delete | Module 6 wording is "all" | Add `create_notification` calls for new chat messages (when the receiver is not in the room) and profile updates, or explain the chosen scope | S5 |
| 7 | Advanced chat has 2 game-only bullets | Evaluator may count it as incomplete | Keep it claimed with the README explanation, or count it as bonus only | S3 + team |
| 8 | Owner of "Standard user management" unclear | Defence confusion | Agree on one owner and write it in the README | S1 + S4 |
| 9 | 4 orphan media files from before the fix | Data left on disk | Delete them after checking they belong to no row | S2 |
| 10 | Test leftovers: `/page1`, `/api/users/secret/` | Look unfinished | Delete `frontend/app/page1/` and `views/test_perm.py` with its URL | S1 |
| 11 | Login limit is per IP (10/minute), and all host browsers share the Docker gateway address | At the defence, many failed logins from one machine block that machine for a minute | Acceptable; or add a per-email login throttle like F2 | S1 |
| 12 | Certificate expires 2027-01-06 | Browser warning if the defence is later | Remove the `dev_tls_certs` volume and run `make up` | S5 |
| 13 | No 2FA recovery codes | Not required | Prepare the answer: an admin can disable 2FA | S1 |

---

## 9. What I could not test, and why

| Item | Why | What was done instead |
|---|---|---|
| A full 42 login with a real 42 account | It needs a person to sign in on 42 | The start of the flow reaches 42's authorize page; 10 mocked tests pass; the secret is valid until 2026-12-30 |
| Clicking the links in the received emails | The inbox can't be read from here | Brevo reports every email as **delivered**; equivalent links built with the same token generators were used live |
| An interactive Chrome window with DevTools open | No interactive browser in this session | Headless Chrome 151 through the DevTools protocol (same engine and console events); login and 2FA setup were done through the real forms; screenshots checked |
| Phone browsers on real devices | Not available | Chrome phone emulation at 390×844 |
| Load and race conditions | Not in scope | 2 users acting at once over HTTP and WebSockets |
| A merged build with `origin/main` | The merge needs S3's decision on presence | `git merge-tree` lists the 6 conflicting files |
| Every form for frontend validation | Time | Register, login, reset, 2FA and upload were checked |

---

## 10. Commits on the branch, and `.env` lines

Branch `audit-fixes-2026-12-10`, from `bc4a618`, 29 commits, not pushed. Author `mohamed` (the existing identity for your configured email; your git `user.name` is not set, so it was given per commit and your config was not changed).

| Commit | Message |
|---|---|
| `ab293ed` | chore(presence): snapshot uncommitted online-presence work found before the audit |
| `f64161e` | chore(frontend): snapshot uncommitted notification bell, sound and chat-friends helpers |
| `2ef166c` | feat(users): Student 1 work before the audit |
| `1f80154` | test(users): replace outdated users tests with the current suite |
| `99e1dc9` | feat(auth-ui): forgot/reset password pages, verification and 2FA key UI |
| `f40819b` | docs: add the earlier Student 1 audit of 2026-12-10 |
| `e5aeb10` | fix(nginx): send the real client address and drop any X-Forwarded-For from the client |
| `a6841b1` | fix(users): limit email links per address and per real client IP |
| `d2c5b6b` | fix(settings): keep rate-limit counters in Redis instead of per-process memory |
| `c405bed` | feat(auth-ui): show how long to wait after too many attempts |
| `b2baf5b` | fix(search): register the search app and route /api/search/ |
| `6a320e5` | fix(users): add /api/users/session/ so logged-out pages make no failing request |
| `22ede74` | fix(frontend): add the Connecta logo as the site icon |
| `6afda98` | fix(gdpr): remove the user's uploaded files when the account is deleted |
| `166ada0` | fix(auth-ui): check username characters in the register form |
| `4c9b73e` | chore: stop tracking cookies.txt and ignore cookie jars |
| `d73f84a` | fix(make): create migration files on the host, not inside the running container |
| `047c370` | fix(compose): stop publishing PostgreSQL on the host |
| `b46a25b` | fix(legal): describe the data Connecta really stores in the Privacy Policy and Terms |
| `a72b2b0` | fix(friends): notify the other person about friend requests (from origin/main c3678da) |
| `5ac0b12` | fix(legal): say that the post Translate button sends text to Google Translate |
| `3742644` | fix(posts): refuse attachments whose file extension is not an allowed type |
| `73a60ab` | fix(nginx): forbid scripts in uploaded media |
| `8e4cdd4` | fix(search): do not hide online users when the online filter is not set |
| `3b09bab` | fix(frontend): remove the two 'preloaded but not used' console warnings |
| `926be3a` | fix(rtl): keep @username readable in Arabic |
| `fa3fe8b` | fix(posts): delete a post's attachment files when the post is deleted |
| `0dd42aa` | fix(posts-ui): check attachment type, size and count before uploading |
| `da50e8c` | docs(readme): fix S2's 42 login (maen-naj, not maen-anj) |
| (this file) | docs: add the full audit report of 2026-12-10 |

**`.env` lines to add: none.** Nothing in this branch needs a new variable. `REDIS_CACHE_URL` is optional; its default `redis://redis:6379/1` is correct for this compose file.
Current `.env` (values not shown): `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `FT_CLIENT_ID`, `FT_CLIENT_SECRET`, `FT_REDIRECT_URI`, `EMAIL_BACKEND`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` are **set**; `FRONTEND_URL` and the `EMAIL_HOST…` and `DEFAULT_FROM_EMAIL` lines are **not set** (not needed with Brevo; `FRONTEND_URL` defaults to `https://localhost`).
**On the evaluation machine**, `.env` needs the Brevo lines (`EMAIL_BACKEND=apps.users.brevo_backend.BrevoEmailBackend`, `BREVO_API_KEY=…`, `BREVO_SENDER_EMAIL=…`). Without them, emails only go to the backend log. The only change you must make soon is a new `FT_CLIENT_SECRET` before 2026-12-30.
