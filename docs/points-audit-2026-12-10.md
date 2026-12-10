# Connecta: module points audit and plan to 21 (ft_transcendence v21.2)

Date: 2026-12-10. Branch: `audit-fixes-2026-12-10` at `38069fa`. Read-only review: no code or data was changed. This file is the only change.

No secret appears in this report: `.env` values are described only as "set" or "not set".

Page numbers are the ones printed at the bottom of the subject's pages.

---

## 1. Summary

**Points we can safely count today (on this branch): 14.** The design system is very likely one more point, which gives **15**. The README claims **19** (15 modules).

**After fixing the 3 at-risk modules that can be fixed: 18.** Advanced chat cannot be fixed without a game, so it should be dropped from the claims.

**The subject never counts more than 19** (14 mandatory + 5 bonus maximum, Chapter VII, p.30). Your goal of 21 therefore means 19 counted plus 2 points of buffer in case modules fail at the evaluation.

**Warning: the evaluated repository is today below 14.** `origin/main` (what is pushed) does not have this branch's fixes. There, search is not routed (404), so it scores **13** (14 with the design system). The bonus counts only if the mandatory 14 are validated (Chapter VII, p.30). Merging and pushing this branch is step 0 of the plan.

### The plan to 21 claimed points

| # | Module | Type | Points | Owner | Effort | Status today |
|---|---|---|---|---|---|---|
| 1 | Frameworks (Next.js + Django) | Major | 2 | All | none | Counts |
| 2 | Real-time features (WebSockets) | Major | 2 | S3 | none | Counts |
| 3 | User interaction (chat, profile, friends) | Major | 2 | S3, S4 | none | Counts |
| 4 | Standard user management and authentication | Major | 2 | S1 | none | Counts |
| 5 | ORM | Minor | 1 | S2 (+S1) | none | Counts |
| 6 | Advanced search | Minor | 1 | S5 (+S2) | none | Counts (on this branch only) |
| 7 | OAuth 2.0 (42) | Minor | 1 | S1 | none (renew secret before 2026-12-30) | Counts |
| 8 | 2FA | Minor | 1 | S1 | none | Counts |
| 9 | RTL (Arabic) | Minor | 1 | S4 | none | Counts |
| 10 | GDPR | Minor | 1 | S1 (+S4) | none | Counts |
| 11 | Custom design system | Minor | 1 | S2 | small (README proof) | Likely counts |
| 12 | Notification system | Minor | 1 | S5 (+S3, S4) | small | At risk: fix |
| 13 | File upload and management | Minor | 1 | S2 (+S4) | small to medium | At risk: fix |
| 14 | Multiple languages (3) | Minor | 1 | S4 (+all backend owners) | medium | At risk: fix |
| 15 | **New:** Public API (API key, rate limit, docs) | Major | 2 | S1 | medium | Not started |
| 16 | **New:** Progressive Web App (PWA) | Minor | 1 | S2 | small to medium | Not started |
| | **Total claimed** | | **21** | | | |
| — | Advanced chat features | Minor | 0 | S3 | needs a game | **Drop from the claims** |
| backup | Data export and import | Minor | 1 | S1 | medium | Partly there (JSON export) |
| backup | Support for additional browsers | Minor | 1 | S4 | small to medium | Not started |
| backup | Health check, status page, backups, recovery | Minor | 1 | S1 | medium | Partly there (`/api/health/`) |

---

## 2. Counting rules (quoted)

**Major = 2, minor = 1, and 14 points are needed.** Chapter IV, p.10:
> "You will need to earn 14 points in total to complete your project. Each major module is worth 2 points, and each minor module is worth 1 point."

> "Additionally, aiming for more than 14 points in total may be a good idea, especially if some modules aren't validated during the evaluation."

**Only working modules count.** Chapter IV, p.11:
> "During evaluation: You will be asked to demonstrate each claimed module. Only fully functional and properly implemented modules will be counted toward your final score. Non-functional or incomplete modules = 0 points."

**Dependencies.** Chapter IV, p.11:
> "Some modules require other modules to be implemented first (marked with info notes)."
> "Gaming modules (AI Opponent, Tournament, Game customization, Spectator mode, Multiplayer 3+, Add another game) require that at least one game be implemented first."
> "The Game Statistics module requires that a game be implemented."
> "Advanced chat features require the basic chat functionality from the "User interaction" module. The "Invite users to play games directly from chat" and "Game/tournament notifications in chat" features also require that at least one game be implemented first."

**Modules that cannot be combined.** Chapter IV, p.11:
> "SSR is incompatible with the ICP blockchain backend."

**Frameworks count once.** IV.1, p.12: the subject lists "Major: Use a framework for both the frontend and backend" and, separately, "Minor: Use a frontend framework" and "Minor: Use a backend framework". It also says:
> "Full-stack frameworks (Next.js, Nuxt.js, SvelteKit) count as both if you use both their frontend and backend capabilities."

The subject has no sentence that explicitly forbids claiming the major and the two minors together. It is still the same work twice, and an evaluator will count it once. We claim only the major, which is correct.

**Bonus and the maximum.** Chapter VII, p.30:
> "The bonus part will be considered only if all required modules have been implemented corresponding to the minimum of 14 mandatory points."
> "Each additional module implemented beyond the required 14 points may be considered as a bonus."
> "For each extra module: • It must be fully functional • It must meet the module requirements description • It must add real value to the project • It must include a proper justification in the README"
> "You can have a maximum of 5 points (e.g., 5 minor modules, or 2 major modules + 1 minor module)."

**So the most the subject counts is 14 + 5 = 19.** Claiming 21 does not raise the score. It only protects the 19 if one or two modules fail.

**The mandatory part must pass first.** The audit of 2026-12-10 (`docs/audit-report-2026-12-10.md`, section 7) checks the Chapter III rules. Any of them failing can stop the evaluation before modules are counted. The two open items there are still true today: the branch is not pushed, and the README roles and individual contributions are not filled in (see section 8).

---

## 3. Claimed modules

### How I tested

**Live script:** a Python script ran against https://localhost after `make up`. It used 2 temporary accounts logged in at the same time and 4 WebSocket connections. It ran 48 checks: 41 gave the expected result and 7 failed. The failures are the at-risk items below, plus one wrong query in my script (explained under search).

**Real emails:** they went only to the sender address configured in `.env` (set).

**Clean-up:** all temporary accounts were deleted (0 left). They were deleted through the account-deletion endpoint, which also showed that their uploaded files are removed.

**Earlier checks still valid:** the following come from the 2026-12-10 audit, on the same commit:
- the browser checks (headless Chrome: 0 console errors on 32 page loads, desktop, phone and Arabic);
- the backend tests (136, all passing).

The code has not changed since.

### 3.1 Frameworks (Major, 2 points, all students)

Bullets, IV.1, p.12:

| Bullet | Status | Evidence |
|---|---|---|
| "Use a frontend framework (React, Vue, Angular, Svelte, etc.)." | Done | `frontend/` is Next.js (React); `next build` passes |
| "Use a backend framework (Express, NestJS, Django, Flask, Ruby on Rails, etc.)." | Done | `backend/` is Django + DRF; `manage.py check` is clean |

**Verdict: counts (2).**

### 3.2 Real-time features with WebSockets (Major, 2 points, S3)

Bullets, IV.1, p.12:

| Bullet | Status | Evidence |
|---|---|---|
| "Real-time updates across clients." | Done | Live: B's reaction and comment reached A's `/ws/notifications/` socket at once; chat messages went B→A in real time |
| "Handle connection/disconnection gracefully." | Done | Live: A was online after connecting and offline after the last socket closed (`core/presence.py`) |
| "Efficient message broadcasting." | Done | Channels groups with the Redis channel layer: one group per chat room and per user |

**Verdict: counts (2).**

### 3.3 User interaction (Major, 2 points, S3 chat, S4 profile and friends)

Bullets, IV.1, p.12:

| Bullet | Status | Evidence |
|---|---|---|
| "A basic chat system (send/receive messages between users)." | Done | Live: conversation opened, messages sent and received over `/ws/chat/<room>/` |
| "A profile system (view user information)." | Done | Live: B read A's profile at `/api/profile/users/<id>/` |
| "A friends system (add/remove friends, see friends list)." | Done | Live: request (201), accept (200), remove (200), then an empty friends list |

**Verdict: counts (2).**

### 3.4 Standard user management and authentication (Major, 2 points, S1)

Bullets, IV.3, p.14:

| Bullet | Status | Evidence |
|---|---|---|
| "Users can update their profile information." | Done | Live: PATCH `/api/profile/me/` with bio and location returned 200 |
| "Users can upload an avatar (with a default avatar if none provided)." | Done | Live: avatar and cover uploaded (200). With no avatar the API returns null and the frontend `Avatar` component (`components/ui.tsx`) draws a default avatar (the first letter on a colored circle) |
| "Users can add other users as friends and see their online status." | Done | Live: after accepting, B saw `is_online: True` for A in `/api/friends/users/` |
| "Users have a profile page displaying their information." | Done | `/profile/[id]` page (`components/profile/ProfileView.tsx`); checked in the browser in the earlier audit |

Sign-up, email confirmation and login also work live, for two users at once.

**Verdict: counts (2).**

### 3.5 ORM (Minor, 1 point, S2 + S1)

The bullet is "Use an ORM for the database." (IV.1, p.12). All data goes through Django ORM models and migrations, with no raw SQL in the apps, and `makemigrations --check` is clean.

**Verdict: counts (1).**

### 3.6 Notification system (Minor, 1 point, S5 + S3)

The module is: "A complete notification system for all creation, update, and deletion actions." (IV.1, p.12)

| Action | Status | Evidence |
|---|---|---|
| Friend request / accept | Done | Live: `friend_request_accepted` arrived in real time |
| Reaction, comment created | Done | Live: `post_liked` and `comment_created` arrived in real time |
| Post updated / deleted | Done | Live: B, who had interacted, got +1 on edit; `POST_DELETED` exists in `posts/views_detail.py` |
| Chat message created | **Missing** | Live: B (not in the room) had 3 notifications before and 3 after |
| Profile updated | **Missing** | Live: A (a friend) had 3 before and 3 after |
| Block / unblock | **Missing** | Live: B had 3 before and 3 after |

Notifications are only created in `friends/views.py`, `posts/views.py` and `notifications/services.py`, never in `chat/` or `profiles/`.

**Verdict: does not count today (0).** The word "all" makes the missing actions fatal.

### 3.7 File upload and management (Minor, 1 point, S2 + S4)

Bullets, IV.1, p.13:

| Bullet | Status | Evidence |
|---|---|---|
| "Support multiple file types (images, documents, etc.)." | Done | Live: a post with an image and a PDF returned 201 with 2 files |
| "Client-side and server-side validation (type, size, format)." | Done | Server: a `.html` declared as an image was refused (400). Client: `use-posts-feed.ts` checks type, extension, 5 MB and 10 files |
| "Secure file storage with proper access control." | **Missing** | Live: a visitor with no session downloaded a user's avatar (200) and a post attachment (200). Nginx serves `/media/` to anyone |
| "File preview functionality where applicable." | Done | Image previews in the post composer and the feed |
| "Progress indicators for uploads." | Done | `post-composer.tsx` has a `role="progressbar"` bar |
| "Ability to delete uploaded files." | Partial | Deleting a post deletes its files, and avatars and covers can be replaced. A single attachment cannot be deleted on its own. An evaluator may accept this; the smallest safe fix is in section 6 |

**Verdict: does not count today (0).**

### 3.8 Advanced search (Minor, 1 point, S5 + S2)

The module is: "Implement advanced search functionality with filters, sorting, and pagination." (IV.1, p.13)

| Part | Status | Evidence |
|---|---|---|
| Filters | Done | Live: `online=false` returned A; `author=` returned the post |
| Sorting | Done | Live: `sort=oldest`; `sort=newest` and `username` are covered by tests |
| Pagination | Done | `search/tests.py` (paginated tests return `next` and `previous`). My live page-2 query got 404 "Invalid page" only because 1 result existed: users never find themselves. That is correct behaviour |

**Verdict: counts (1) on this branch.** On `origin/main` the app is not routed (404), so it counts 0 there.

### 3.9 Custom design system (Minor, 1 point, S2)

The module is: "Custom-made design system with reusable components, including a proper color palette, typography, and icons (minimum: 10 reusable components)." (IV.1, p.12)

| Part | Status | Evidence |
|---|---|---|
| 10 reusable components | Done | `components/ui.tsx` exports `AuthCard`, `Field`, `SubmitButton`, `Notice`, `Avatar`, `PageLoading`, `EmptyNote`, `AuthDivider` and `FortyTwoButton`. More live in `logo.tsx`, `two-factor-code-input.tsx`, `icons.tsx`, `nav.tsx` and `social-layout.tsx` |
| Color palette | Done | CSS variables in `app/globals.css` plus shared class constants (`primaryButtonClass`, `inputClass`…) |
| Typography | Done | Shared fonts and sizes in `globals.css` and `layout.tsx` |
| Icons | Done | `components/icons.tsx` (own SVG icons) |

There is no page or README section that shows the system to an evaluator.

**Verdict: likely counts (1).** Add a short README section listing the components, colors, fonts and icons.

### 3.10 OAuth 2.0 with 42 (Minor, 1 point, S1)

The module is: "Implement remote authentication with OAuth 2.0 (Google, GitHub, 42, etc.)." (IV.3, p.14)
- Live: `/api/users/auth/42/login/` redirects to `https://api.intra.42.fr/oauth/authorize`.
- The 42 client id and secret are both set.
- A full 42 sign-in could not be done here (see section 9).
- The 42 secret expires on 2026-12-30.

**Verdict: counts (1)**, if the secret is renewed before the evaluation.

### 3.11 2FA (Minor, 1 point, S1)

The module is: "Implement a complete 2FA (Two-Factor Authentication) system for the users." (IV.3, p.14)

Live, all with the expected result:
- setup (QR and key);
- enable with a code;
- login asks for the code, and the code logs in;
- the same code reused is refused (400);
- disable.

**Verdict: counts (1).**

### 3.12 Multiple languages (Minor, 1 point, S4)

Bullets, IV.2, p.13:

| Bullet | Status | Evidence |
|---|---|---|
| "Implement i18n (internationalization) system." | Done | `lib/i18n` with en/fr/ar |
| "At least 3 complete language translations." | Done | `translations/{en,fr,ar}.json` have the same keys |
| "Language switcher in the UI." | Done | Switcher in the nav (`components/nav.tsx`) |
| "All user-facing text must be translatable." | **Missing** | Live: with `Accept-Language: fr` the backend answered "This password is too common.", in English. Backend error texts are not translated; Django has no `LocaleMiddleware` and no translation files |

**Verdict: does not count today (0).**

### 3.13 RTL (Minor, 1 point, S4)

Bullets, IV.2, p.13:

| Bullet | Status | Evidence |
|---|---|---|
| "Support for at least one RTL language (Arabic, Hebrew, etc.)." | Done | Arabic |
| "Complete layout mirroring (not just text direction)." | Done | `lib/i18n.tsx` sets `dir="rtl"` on `<html>`. Arabic pages checked in the browser (earlier audit) |
| "RTL-specific UI adjustments where needed." | Done | `dir="ltr"` on `@username` and other fixed-direction parts |
| "Seamless switching between LTR and RTL." | Done | `lib/i18n.tsx` changes `lang` and `dir` on the page without a reload |

**Verdict: counts (1).**

### 3.14 GDPR (Minor, 1 point, S1 + S4)

Bullets, IV.8, p.19:

| Bullet | Status | Evidence |
|---|---|---|
| "Allow users to request their data." | Done | Live: POST `/api/users/me/export/` returned 200 |
| "Data deletion with confirmation." | Done | Live: a wrong password was refused (400); the right one deleted the account (200); its 4 files went from 4 to 0 |
| "Export user data in a readable format." | Done | Live: readable JSON with 11 sections |
| "Confirmation emails for data operations." | Done | Live: emails were sent for the export and the deletion |

**Verdict: counts (1).**

### 3.15 Advanced chat features (Minor, 1 point, S3)

Bullets, IV.6, p.17:

| Bullet | Status | Evidence |
|---|---|---|
| "Ability to block users from messaging you." | Done | Live: after the block, B's message got "This conversation is not available." |
| "Invite users to play games directly from chat." | **Missing** | There is no game |
| "Game/tournament notifications in chat." | **Missing** | There is no game |
| "Access to user profiles from chat interface." | Done | `app/chat/page.tsx` links to `/profile/<id>` |
| "Chat history persistence." | Done | Live: the history was sent on reconnect |
| "Typing indicators and read receipts." | Done | Live: `typing` and `read_receipt` events arrived |

The subject (p.17) says these two bullets "also require that at least one game (see "Gaming and user experience" section) be implemented."

**Verdict: does not count (0), and cannot be fixed without building a game.** Drop it from the claims.

---

## 4. Points today

| Count | Points | Modules |
|---|---|---|
| Safe now, on this branch | **14** | Frameworks 2, real-time 2, user interaction 2, user management 2, ORM 1, search 1, OAuth 1, 2FA 1, RTL 1, GDPR 1 |
| + design system (very likely) | **15** | + design system 1 |
| Safe now on `origin/main` (what is evaluated) | **13** (14 with the design system) | Search is not routed there |
| After fixing notifications, uploads and languages | **18** | + 3 |
| Advanced chat | 0 | Needs a game: drop it |
| README claim today | 19 | 15 modules, all "Planned" |
| Subject maximum counted | 19 | 14 + 5 bonus |
| **Distance to 21 claimed** | **6 from today's 15, or 3 after the fixes** | |

---

## 5. Unclaimed modules

Effort: small = under a day, medium = 1–3 days, large = more. "Risk" is the risk at the evaluation once it is built.

### Web (IV.1, p.12–13)

| Module | How close we are | What is missing | Effort | Risk | Depends on |
|---|---|---|---|---|---|
| Major: Public API ("a secured API key, rate limiting, documentation, and at least 5 endpoints": GET, POST, PUT, DELETE) | DRF views and serializers for posts and profiles exist; throttling works (and is now Redis-backed) | API key model and authentication class; key create/revoke in settings; `/api/public/…` endpoints with GET, POST, PUT and DELETE; per-key throttle; documentation (OpenAPI with `drf-spectacular` or a README page) | medium | low: easy to show with `curl` | none |
| Minor: Real-time collaborative features | WebSocket stack is ready | A shared workspace or live-edited object | medium to large | medium | none |
| Minor: SSR | Next.js app router, but 12 of 13 pages are `"use client"` and data loads in the browser | Server components that fetch with the session cookie | medium | medium: session auth makes server fetches tricky | Incompatible with ICP (not used) |
| Minor: PWA ("offline support and installability") | Next.js, `app/icon.svg` | `manifest` (`app/manifest.ts`), 192 and 512 px icons, service worker with an offline page and cached shell | small to medium | low: Chrome shows "Install" and an offline page | HTTPS (already there) |
| Minor: Frontend or backend framework alone | Already covered by the major | — | — | Counted once | — |

### Accessibility and i18n (IV.2, p.13)

| Module | How close we are | What is missing | Effort | Risk | Depends on |
|---|---|---|---|---|---|
| Major: WCAG 2.1 AA | 119 `aria-` attributes; semantic forms | A full audit (contrast, focus order, skip link, screen reader on every page, live regions for chat and notifications) | large | high: hard to prove "complete" | none |
| Minor: Additional browsers ("at least 2 additional browsers") | Firefox is installed on this machine; the stack is standard | Test every feature in Firefox and Edge (or Safari), fix differences, write a "browser limitations" README section | small to medium | medium: the evaluator may test in a browser we did not | none |

### User management (IV.3, p.14)

| Module | How close we are | What is missing | Effort | Risk | Depends on |
|---|---|---|---|---|---|
| Minor: Game statistics | — | Everything | — | Not possible | Needs a game |
| Major: Advanced permissions (CRUD users, roles, role-based views) | Only Django `is_staff` and admin | Role field, moderator/admin UI, permission checks on every view | large | medium | none |
| Major: Organization system | — | Everything (groups/pages with members) | large | medium | none |
| Minor: User activity analytics dashboard | The data exists (posts, reactions, friends, messages) | Endpoint with per-user statistics and a dashboard page with charts | medium | medium: "insights" is vague | none |

### Artificial intelligence (IV.4, p.15)

| Module | How close we are | What is missing | Effort | Risk | Depends on |
|---|---|---|---|---|---|
| Major: AI opponent | — | — | — | Not possible | Needs a game |
| Major: RAG, Major: LLM interface | Google Translate is already called for posts | LLM provider, streaming, rate limiting (LLM); a large dataset (RAG) | medium to large | medium: needs an external key at evaluation | none |
| Major: Recommendation system | Friend suggestions with mutual friends exist (`friends/views.py:get_users`) | Behaviour-based model (collaborative filtering), improvement over time | large | high: "machine learning" must be convincing | none |
| Minor: Content moderation AI, sentiment analysis, image recognition | Posts and comments exist | A model or API; action on the result | medium each | medium | none |
| Minor: Voice/speech | — | Web Speech API for dictation or reading posts aloud | small to medium | medium | none |

### Cybersecurity (IV.5, p.16)

| Module | How close we are | What is missing | Effort | Risk | Depends on |
|---|---|---|---|---|---|
| Major: WAF/ModSecurity + Vault | Nginx in front | ModSecurity with strict rules and Vault for every secret, in Compose | large | high: hardening is easy to get wrong | none |

### Gaming and user experience (IV.6, p.16–18)

| Module | How close we are | What is missing | Effort | Risk | Depends on |
|---|---|---|---|---|---|
| Major: web game, remote players, multiplayer, another game, 3D | WebSockets ready | A whole game | large | high | — |
| Minor: tournament, customization, spectator | — | — | — | Not possible | Need a game |
| Minor: Gamification ("at least 3 of: achievements, badges, leaderboards, XP/level system, daily challenges, rewards") | Notifications and the activity data exist | XP model, badges and a leaderboard stored in the database; progress bar and notifications; a rules page | medium | medium: the subject warns it "can be substantial" | none |

### DevOps (IV.7, p.18–19)

| Module | How close we are | What is missing | Effort | Risk | Depends on |
|---|---|---|---|---|---|
| Major: ELK, Major: Prometheus + Grafana | — | 3–4 new services, dashboards, security, retention or alerting | large | medium: heavy on the evaluation machine | none |
| Major: Microservices | Monolith | Splitting the backend | large | high | none |
| Minor: Health check, status page, backups, recovery | `/api/health/` returns database and Redis status (live: ok) | Status page in the frontend; a backup service (`pg_dump` on a schedule into a volume); a written and tested restore procedure | medium | low to medium | none |

### Data and analytics (IV.8, p.19)

| Module | How close we are | What is missing | Effort | Risk | Depends on |
|---|---|---|---|---|---|
| Major: Analytics dashboard (charts, real-time, PDF/CSV export, date filters) | Data exists | Everything on the frontend side | medium to large | medium | none |
| Minor: Data export and import ("multiple formats", "Import data with validation", "Bulk operations support") | GDPR export to JSON works (11 sections) | CSV and XML export; import of posts (or profile and friends) from JSON/CSV with validation; bulk delete of posts | medium | medium: must not look like the GDPR module twice | none |

### Blockchain (IV.9, p.20)

Not realistic: tournament scores need a game, and ICP means rewriting the backend.

### Modules of choice (IV.10, p.20)

The subject requires a README justification, and "Taking shortcuts or implementing trivial features will result in rejection." Post translation through Google Translate could become a minor of choice ("Should add meaningful value"), but whether it is accepted depends on the evaluator. Use it only as a last backup.

---

## 6. The plan to 21

**Order of work: protect what counts, then fix what is almost done, then add the cheapest new points.**

0. **Step 0 (needed for everything, small).** Merge `origin/main` into `audit-fixes-2026-12-10`.
   - The Makefile and translation conflicts are mechanical.
   - The presence conflict in `chat/consumers.py` and `core/consumers.py` needs S3.
   - Then push and merge to `main`. Without this the evaluated repository has 13 safe points (below the mandatory 14).
1. **Drop advanced chat** from the README claims (−1 claimed, 0 counted lost).
2. **Fix the 3 at-risk minors (+3, gives 18).**
   - Notifications (S5, small).
   - File upload access control (S2, small to medium).
   - Backend texts in 3 languages (S4 with each backend owner, medium).
3. **Add Public API (Major, +2, gives 20), owner S1.** It reuses the auth, throttling and DRF code S1 owns, and it is easy to demonstrate.
4. **Add PWA (Minor, +1, gives 21), owner S2.** S2 owns the frontend design system and layout. This is small and visible.

That gives 21 claimed points. If two minors fail at the evaluation, 19 still count.

### Backup options, in order

- **A. Data export and import (Minor, S1).** Use this if the API or the PWA turns out harder. It builds on the GDPR export code.
- **B. Support for additional browsers (Minor, S4).** Mostly testing and documentation, so it fits alongside the i18n work.
- **C. Health check, status page and backups (Minor, S1 or whoever runs Docker).** `/api/health/` already exists.
- **If the backend translations take too long:** replace multiple languages with backup B.
- **If file access control is hard to finish:** replace file upload with A.

**Avoid:** anything needing a game, and the big majors (WCAG, ELK, permissions). They cost more than the whole plan.

---

## 7. Task checklist per module in the plan

### Notifications (S5, with S3 for chat and S4 for profile)

- [ ] Backend, `chat/consumers.py`: when a message is saved, call the existing notification service for the receiver if they are not in the room (event `message_received`).
- [ ] Backend, the block/unblock view behind `/api/chat/blocks/<id>/`: notify the blocked user, or at least the actor, in a privacy-safe way (event `user_blocked` / `user_unblocked`).
- [ ] Backend, `profiles/views.py` (PATCH me): notify friends (event `profile_updated`).
- [ ] Backend: check that the other delete actions are covered (comment deleted, friend removed, request cancelled).
- [ ] Frontend: texts for the new event types in en/fr/ar in `NotificationBell.tsx`.
- [ ] Tests in `notifications/tests.py`: one per event.
- [ ] **How the evaluator tests it:** two browsers. Send a message, change the profile, block, delete a comment, and watch the bell update for each.

### File upload and management (S2, with S4 for avatars)

- [ ] Nginx: make `/media/` `internal;`.
- [ ] Backend: add a Django view `/api/media/<path>` that checks the session (and, for posts, that the viewer may see the post), then returns `X-Accel-Redirect: /media/<path>`.
- [ ] Backend serializers: return the new URLs for avatars, covers and attachments.
- [ ] Backend and frontend: let the author delete one attachment (`DELETE /api/posts/<id>/attachments/<aid>/`), with a remove button on the post edit view.
- [ ] Tests: anonymous request returns 401/403; logged-in request returns 200; deleting one attachment removes its file.
- [ ] **How the evaluator tests it:** upload an image and a PDF and watch the progress bar; open the file URL in a private window (refused); delete a file.

### Multiple languages (S4, with each backend owner)

- [ ] Backend: add `django.middleware.locale.LocaleMiddleware` and `LANGUAGES = en, fr, ar`; wrap backend messages in `gettext`; add `locale/fr` and `locale/ar` `.po` files (`makemessages` / `compilemessages`).
  - Simpler alternative: return error codes and translate them in the frontend `translations/*.json`.
- [ ] Frontend: send `Accept-Language` from `lib/api.ts` with the chosen language.
- [ ] Translate email texts (confirmation, reset, GDPR) too.
- [ ] Check: no hard-coded English left in components; remove or translate the stray `/page1` page.
- [ ] Tests: a login error in fr and in ar.
- [ ] **How the evaluator tests it:** switch to French, submit a bad form, and read the error text.

### Public API (Major, S1)

- [ ] Backend: `ApiKey` model (user, hashed key, name, created, revoked). An authentication class reads the key from the `X-API-Key` header.
- [ ] Backend: create, list and revoke keys under `/api/users/api-keys/`; the key is shown once.
- [ ] Backend: `/api/public/posts/` with GET (list, detail), POST (create), PUT (update own), DELETE (own); plus GET `/api/public/profile/`. That makes at least 5 endpoints.
- [ ] Backend: a per-key throttle (for example 100/hour) with `Retry-After`.
- [ ] Documentation: OpenAPI schema and a Swagger UI (`drf-spectacular`) at `/api/public/docs/`, or a README page with `curl` examples.
- [ ] Frontend: an "API keys" card in settings (create, copy once, revoke), translated in 3 languages.
- [ ] Tests: no key (401), bad key (401), revoked key (401), each method, throttle (429).
- [ ] **How the evaluator tests it:** create a key, then call GET, POST, PUT and DELETE with `curl`; call with no key; call too often; read the docs.

### PWA (Minor, S2)

- [ ] Frontend: `app/manifest.ts` (name, colors, `display: standalone`, 192 and 512 px PNG icons).
- [ ] Frontend: a service worker (`public/sw.js`, registered in the layout) that caches the app shell and static files and shows an offline page (translated) when the network is down; never cache `/api/`.
- [ ] Check: Chrome DevTools → Application shows the manifest as installable; Lighthouse PWA checks pass.
- [ ] **How the evaluator tests it:** install the app from the address bar, open it, turn off the network, and see the offline page.

### Design system (S2, small, to secure the point)

- [ ] README section listing at least 10 components (with file names), the color palette, the typography and the icons.

---

## 8. README changes needed

The README modules table (README.md lines 150–171) must match reality:

- [ ] **Target.** Change it to "21 claimed points, 19 counted maximum (14 + 5 bonus)", and explain the 2-point buffer.
- [ ] **Status.** Every module is still "Planned". Change each to "Done" (or "In progress") as it is fixed.
- [ ] **Advanced chat.** Remove the row (it needs a game), or mark it "Not claimed: requires a game (subject p.17)".
- [ ] **New rows.** Add Public API (Web, Major, 2, S1) and PWA (Web, Minor, 1, S2).
- [ ] **Owners.** Keep the owners as in the table above (S1–S5 with their 42 logins).
- [ ] **Point check.** Change it to: majors 2+2+2+2+2 = 10, minors 11 x 1 = 11, total 21.
- [ ] **Bonus justification.** For each module beyond 14, add one or two sentences on why it adds value (Chapter VII, p.30: "It must include a proper justification in the README").
- [ ] **Per-module evidence.** For each module, say where it lives (pages, endpoints) and how to demo it.
- [ ] **Design system.** Add the section described in section 7.
- [ ] **Browsers.** If backup B is used, add a "Browser support and limitations" section.
- [ ] **Still open from the 2026-12-10 audit.** Fill in the PO and PM names and the individual contributions ("TBD" today).

---

## 9. What I could not test, and why

| Item | Why |
|---|---|
| A full 42 sign-in | It needs a real 42 account and an interactive browser. Only the redirect to 42 was checked |
| Reading the emails received | No access to the mailbox. Sending was checked: the requests succeeded, and Brevo reported earlier emails as delivered |
| The browser UI in this run | No interactive browser. The UI results come from the headless Chrome checks of the same commit in the earlier audit |
| Firefox, Safari, Edge | Not part of the claimed modules. Firefox is installed for later testing (backup B) |
| `origin/main` live | Only this branch was run. The `origin/main` numbers come from reading its code and the earlier audit |
| Pagination live with 2+ results | The live query returned only 1 user. Pagination is covered by `search/tests.py` |

**Data note.** When this review started, the Docker stack was stopped, and the database, media, certificate and Redis volumes were created again at 22:50 UTC today. The accounts that existed earlier in the day are no longer in the database. This review did not run any command that deletes volumes (only `make up`, `docker compose exec` and the API), and Docker's event history does not go back far enough to say what removed them.
