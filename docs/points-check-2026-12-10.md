# Connecta: strict points check (ft_transcendence v21.2)

Date: 2026-12-10, from 23:00 UTC. Branch: **`audit-fixes-2026-12-10`** at `fa2c31f`, which is not pushed. `origin/main` is 2 commits ahead and does not contain this branch's fixes.

This is a read-only review. This file is the only change, and it is not committed. No secret appears here: `.env` values are only said to be "set" or "not set".

Page numbers are the ones printed at the bottom of the subject's pages.

---

## 1. Summary

**Points that count today, strictly: 13.** With the design system, which very likely counts, the total is **14**.

That is exactly the mandatory minimum and below the 19 the subject can count. The README claims 19.

**New since this afternoon's reports: advanced search does not count.** Page 2 of any search returns "404 Invalid page", even when the API itself offers a `next` link (section 4.8). Both earlier reports counted it.

| # | Module | Type | Claimed | Counts today | Why not |
|---|---|---|---|---|---|
| 1 | Frameworks (Next.js + Django) | Major | 2 | **2** | |
| 2 | Real-time (WebSockets) | Major | 2 | **2** | |
| 3 | User interaction | Major | 2 | **2** | |
| 4 | Standard user management | Major | 2 | **2** | |
| 5 | ORM | Minor | 1 | **1** | |
| 6 | Notification system | Minor | 1 | 0 | No notification for chat messages, profile updates or blocks |
| 7 | File upload and management | Minor | 1 | 0 | Anyone without a session can download avatars and post files |
| 8 | Advanced search | Minor | 1 | 0 | Page 2 always fails (404) |
| 9 | Design system | Minor | 1 | **1 (likely)** | Nothing missing; needs a README section to show it |
| 10 | OAuth 42 | Minor | 1 | **1** | The secret expires 2026-12-30 |
| 11 | 2FA | Minor | 1 | **1** | |
| 12 | Multiple languages | Minor | 1 | 0 | Backend messages are always English |
| 13 | RTL | Minor | 1 | **1** | |
| 14 | GDPR | Minor | 1 | **1** | |
| 15 | Advanced chat | Minor | 1 | 0 | 2 of its 6 bullets need a game |
| | **Total** | | **19** | **13 (14 with the design system)** | |

**Mandatory part.** On this branch the blocking checks pass. There are 2 risks:
- the README does not name the PO and PM (the subject requires "All roles must be clearly documented");
- a future birth date is accepted.

On `origin/main` (what is pushed) the Privacy Policy is still the "Development Prototype" placeholder, and it says email "is not configured". That alone can get the project rejected. **Merging and pushing this branch is the first task.**

**Road to 21:**
1. Fix search (small) to reach 15.
2. Fix notifications, uploads and backend languages to reach 18.
3. Drop advanced chat.
4. Add a Public API (major, 2) and a PWA (minor, 1) to reach 21.

The detailed plan and task lists are in `docs/points-audit-2026-12-10.md`, sections 6 and 7; search is added in section 6 below.

---

## 2. Counting rules (quoted)

**Major 2, minor 1, 14 needed.** Chapter IV, p.10:
> "You will need to earn 14 points in total to complete your project. Each major module is worth 2 points, and each minor module is worth 1 point."

> "Additionally, aiming for more than 14 points in total may be a good idea, especially if some modules aren't validated during the evaluation."

**Only working modules count.** Chapter IV, p.11:
> "During evaluation: You will be asked to demonstrate each claimed module. Only fully functional and properly implemented modules will be counted toward your final score. Non-functional or incomplete modules = 0 points."

**Dependencies.** Chapter IV, p.11:
> "Some modules require other modules to be implemented first (marked with info notes)."
> "Gaming modules (AI Opponent, Tournament, Game customization, Spectator mode, Multiplayer 3+, Add another game) require that at least one game be implemented first."
> "The Game Statistics module requires that a game be implemented."
> "Advanced chat features require the basic chat functionality from the "User interaction" module. The "Invite users to play games directly from chat" and "Game/tournament notifications in chat" features also require that at least one game be implemented first."
> "SSR is incompatible with the ICP blockchain backend."

**Advanced chat needs a game.** IV.6, p.17:
> "The "Invite users to play games directly from chat" and "Game/tournament notifications in chat" features also require that at least one game (see "Gaming and user experience" section) be implemented."

**Bonus and maximum.** Chapter VII, p.30:
> "The bonus part will be considered only if all required modules have been implemented corresponding to the minimum of 14 mandatory points."
> "Each additional module implemented beyond the required 14 points may be considered as a bonus."
> "For each extra module: • It must be fully functional • It must meet the module requirements description • It must add real value to the project • It must include a proper justification in the README"
> "You can have a maximum of 5 points (e.g., 5 minor modules, or 2 major modules + 1 minor module)."

**So at most 14 + 5 = 19 points count.** The 2 extra points in the goal of 21 are only a safety margin.

---

## 3. Mandatory part

General requirements, III.2, p.8: "If you don't follow them, your project will be rejected." Technical requirements, III.3, p.9: "This section, like the previous one, is mandatory."

| Rule (quoted) | Result | Evidence |
|---|---|---|
| "The project must include accessible Privacy Policy and Terms of Service pages with relevant content." (III.2, p.8). The pages must "Be easily accessible from the application (e.g., footer links)", "Contain relevant and appropriate content for your project", and "Not be placeholder or empty pages." | **Pass on this branch, fail on `origin/main`** | **This branch:** the footer links to both pages on all 30 pages tested, logged in or not. The pages have real text (Privacy about 1,500 characters, Terms about 900 in English; French and Arabic present) describing the stored data, cookies, Brevo, 42, Google Translate, export and deletion. **`origin/main`:** the title is "Privacy Policy — Development Prototype" and the text says email is not configured, which is placeholder and inaccurate |
| "No warnings or errors about the Javascript code should appear in the browser console." (III.2, p.8) | **Pass** | Headless Chrome, 30 page loads: visitor and logged in, desktop and phone, English, French and Arabic. 0 errors, 0 warnings. The only 404 came from `/settings`, an address I typed myself; nothing in the app links to it |
| "Your website must be compatible with the latest stable version of Google Chrome." (III.2, p.8) | **Pass** | Chrome 151 (headless) |
| "Deployment must use a containerization solution (Docker, Podman, or equivalent) and run with a single command." (III.2, p.8) | **Pass** | `make` (→ `make up`) builds and starts all 5 services; `make up` succeeded today |
| "Any connection to the backend, from a browser, from a script, from an external API, etc., must use HTTPS." (III.3, p.9) | **Pass** | `http://localhost` → 301 to https. Only Nginx publishes ports (127.0.0.1:80/443); backend, database and Redis publish none. WebSockets use `wss://` |
| "Store credentials (API keys, environment variables, etc.) in a local .env file that is ignored by Git, and provide an .env.example file." (III.3, p.9) | **Pass** | `.env` is ignored and not tracked; `.env.example` is tracked |
| "Users must be able to sign up and log in securely: At minimum: email and password authentication with proper security (hashed passwords, salted, etc.)." (III.3, p.9) | **Pass** | Live sign-up, email confirmation and login. Passwords are stored as `pbkdf2_sha256` with 1,000,000 iterations and a salt. Session cookie plus CSRF protection |
| "All forms and user inputs must be properly validated in both the frontend and backend." (III.3, p.9) | **Pass, with 1 gap** | Backend refuses an empty username, invalid username characters, an invalid email, a common password, a 5,000-character bio (limit 250), a non-image avatar and a `.html` disguised as an image. Frontend has `required`, `type="email"`, `pattern`, `maxLength`, `accept` and size checks. **Gap:** a birth date in 2999 (or 1890) is accepted by both the date field (no `max`) and the API |
| "Multiple users can be logged in and active at the same time." and "Real-time updates are reflected across all connected users when applicable." (III.2, p.8) | **Pass** | Live: 2 users logged in at once, chatting, reacting and receiving each other's notifications in real time |
| "Git must be used with clear and meaningful commit messages. The repository must show: Commits from all team members." (III.2, p.8) | **Pass** | Commits from all 5 students (several git names each) |
| "All roles must be clearly documented in your README.md." (II.1, p.5) | **Fail (risk)** | README: "the PO and the PM must still be named among S1, S2, S4 and S5"; 4 students are listed as "PO or PM, to confirm"; Individual Contributions are "TBD" |

---

## 4. Claimed modules

### How I tested

**Live script:** a Python script ran against https://localhost on this branch. It used new temporary accounts, 2 of them logged in at the same time, and 4 WebSocket connections. It ran 48 checks:
- 40 gave the expected result;
- 6 failed on the real gaps below;
- 2 were not product failures. The "page 2" check had only 1 result (it was then redone with 2 results and showed the real bug), and the clean-up count still included the browser-test account, which was deleted afterwards.

**Real emails:** they went only to the sender address in `.env` (set).

**Backend tests:** the 136 backend tests passed at this commit in the earlier audit today, and the code has not changed since.

### 4.1 Frameworks (Major, 2): all students

Bullets, IV.1, p.12:
- "Use a frontend framework (React, Vue, Angular, Svelte, etc.)." **Done**: Next.js / React.
- "Use a backend framework (Express, NestJS, Django, Flask, Ruby on Rails, etc.)." **Done**: Django + DRF; every API call in the tests goes through it.

**Verdict: counts (2).**

### 4.2 Real-time features (Major, 2): S3

Bullets, IV.1, p.12:
- "Real-time updates across clients." **Done**: live, B's reaction and comment reached A's notification socket at once; chat messages went B→A in real time.
- "Handle connection/disconnection gracefully." **Done**: live, A became online on connect and offline after the last socket closed.
- "Efficient message broadcasting." **Done**: Channels groups on the Redis layer (one group per room and per user).

**Verdict: counts (2).**

### 4.3 User interaction (Major, 2): S3, S4

Bullets, IV.1, p.12:
- "A basic chat system (send/receive messages between users)." **Done**: live over `wss://localhost/ws/chat/<room>/`.
- "A profile system (view user information)." **Done**: live, B read A's profile.
- "A friends system (add/remove friends, see friends list)." **Done**: live, request 201, accept 200, remove 200, list then empty.

**Verdict: counts (2).**

### 4.4 Standard user management (Major, 2): S1

Bullets, IV.3, p.14:
- "Users can update their profile information." **Done**: live PATCH, 200.
- "Users can upload an avatar (with a default avatar if none provided)." **Done**: live upload. With no avatar, `Avatar` in `components/ui.tsx` shows the first letter on a colored circle.
- "Users can add other users as friends and see their online status." **Done**: live, `is_online: True` shown to the friend.
- "Users have a profile page displaying their information." **Done**: `/profile/<id>` loads with no console errors (desktop, phone, Arabic).

**Verdict: counts (2).**

### 4.5 ORM (Minor, 1): S2

The bullet is "Use an ORM for the database." (IV.1, p.12). **Done**: all models go through the Django ORM with versioned migrations.

**Verdict: counts (1).**

### 4.6 Notification system (Minor, 1): S5

The module is: "A complete notification system for all creation, update, and deletion actions." (IV.1, p.12)

| Action | Status | Live evidence |
|---|---|---|
| Friend request accepted | Done | `friend_request_accepted` arrived in real time |
| Reaction, comment created | Done | `post_liked`, `comment_created` arrived in real time |
| Post updated | Done | B: 2 → 3 |
| Chat message created | **Missing** | B (not in the room): 3 → 3 |
| Profile updated | **Missing** | Friend A: 3 → 3 |
| Block / unblock | **Missing** | B: 3 → 3 |

**Verdict: 0.**

### 4.7 File upload and management (Minor, 1): S2

Bullets, IV.1, p.13:
- "Support multiple file types (images, documents, etc.)." **Done**: live, an image plus a PDF in one post.
- "Client-side and server-side validation (type, size, format)." **Done**: live, `.html` sent as an image got 400 and a `.txt` avatar got 400; the client checks type, extension, 5 MB and 10 files.
- "Secure file storage with proper access control." **Missing**: live, a visitor with no session got **200** for a user's avatar and for a post attachment.
- "File preview functionality where applicable." **Done**: previews in the composer and the feed.
- "Progress indicators for uploads." **Done**: a `role="progressbar"` bar in `post-composer.tsx`.
- "Ability to delete uploaded files." **Partial**: deleting a post removes its files and avatars can be replaced, but one attachment cannot be deleted alone.

**Verdict: 0.**

### 4.8 Advanced search (Minor, 1): S5

The module is: "Implement advanced search functionality with filters, sorting, and pagination." (IV.1, p.13)
- Filters: **Done**. Live, `online=false` and `author=` filter correctly.
- Sorting: **Done**. Live, `sort=oldest` and `sort=username`.
- Pagination: **Broken**. Live, with 2 matching users and `page_size=1`:
  - page 1 returns 200, `count=2`, `next=yes`;
  - **page 2 returns 404 `{"detail":"Invalid page."}`**, with both `type=users` and `type=all`.

**Cause.** In `backend/apps/search/views.py` (`get`), the users and the posts are paginated with the same `page` parameter. For `type=users` the posts list is empty (`posts.none()`), and DRF refuses page 2 of an empty list, which fails the whole request. The same happens for `type=posts` and whenever one list has fewer pages than the other.

**Effect in the UI.** The "Next" button on `/search` breaks whenever there are more than 10 results. The unit tests only check page 1, so they did not catch it.

**Verdict: 0** (counts once fixed; the fix is small).

### 4.9 Design system (Minor, 1): S2

The module is: "Custom-made design system with reusable components, including a proper color palette, typography, and icons (minimum: 10 reusable components)." (IV.1, p.12)
- **Components:** `components/ui.tsx` exports `AuthCard`, `Field`, `SubmitButton`, `Notice`, `Avatar`, `PageLoading`, `EmptyNote`, `AuthDivider` and `FortyTwoButton`. `logo.tsx`, `two-factor-code-input.tsx`, `nav.tsx`, `social-layout.tsx` and `icons.tsx` add more. That is over 10.
- **Colors and typography:** the palette is in `app/globals.css`, with shared class constants.
- **Icons:** own SVG icons in `components/icons.tsx`.

**Verdict: likely 1.** Add a README section that shows the components, palette, fonts and icons to the evaluator.

### 4.10 OAuth 42 (Minor, 1): S1

The module is: "Implement remote authentication with OAuth 2.0 (Google, GitHub, 42, etc.)." (IV.3, p.14)
- Live, the start URL redirects to `https://api.intra.42.fr/oauth/authorize`. The client id and secret are both set.
- The full sign-in needs a real 42 account (not tested here).

**Verdict: counts (1)** if the 42 secret is renewed before **2026-12-30**.

### 4.11 2FA (Minor, 1): S1

The module is: "Implement a complete 2FA (Two-Factor Authentication) system for the users." (IV.3, p.14)

Live:
- setup with a QR code and a key;
- enable;
- login asks for the code, and the code logs in;
- a reused code is refused (400);
- disable.

**Verdict: counts (1).**

### 4.12 Multiple languages (Minor, 1): S4

Bullets, IV.2, p.13:
- "Implement i18n (internationalization) system." **Done**: `lib/i18n.tsx`.
- "At least 3 complete language translations." **Done**: en, fr, ar. Live, the French and Arabic pages render translated text.
- "Language switcher in the UI." **Done**: in `components/nav.tsx`.
- "All user-facing text must be translatable." **Missing**: live, with French chosen the backend still answers "This password is too common."; backend messages and emails are English only.

**Verdict: 0.**

### 4.13 RTL (Minor, 1): S4

Bullets, IV.2, p.13:
- "Support for at least one RTL language (Arabic, Hebrew, etc.)." **Done**: Arabic.
- "Complete layout mirroring (not just text direction)." **Done**: `lib/i18n.tsx` sets `dir="rtl"` on `<html>`. Live, the Arabic pages load with `dir=rtl` and no console errors, and the layout mirrors.
- "RTL-specific UI adjustments where needed." **Done**: `dir="ltr"` on `@username` and other fixed-direction text.
- "Seamless switching between LTR and RTL." **Done**: `lang` and `dir` change without a reload.

**Verdict: counts (1).**

### 4.14 GDPR (Minor, 1): S1

Bullets, IV.8, p.19:
- "Allow users to request their data." **Done**: live, export returned 200.
- "Data deletion with confirmation." **Done**: live, a wrong password got 400, the right one got 200, and the 4 uploaded files went from 4 to 0.
- "Export user data in a readable format." **Done**: JSON with 11 sections.
- "Confirmation emails for data operations." **Done**: sent for the export and the deletion.

**Small finding.** When both members of a chat delete their accounts, an empty conversation row remains: 0 participants, 0 messages. Its name contains the two old user ids (`dm_<id>_<id>`). This does not break a bullet. Deleting the conversation when its last participant leaves would be cleaner.

**Verdict: counts (1).**

### 4.15 Advanced chat (Minor, 1): S3

Bullets, IV.6, p.17:
- "Ability to block users from messaging you." **Done**: live.
- "Invite users to play games directly from chat." **Missing**: there is no game.
- "Game/tournament notifications in chat." **Missing**: there is no game.
- "Access to user profiles from chat interface." **Done**: link in `app/chat/page.tsx`.
- "Chat history persistence." **Done**: live.
- "Typing indicators and read receipts." **Done**: live.

The README says the two game features "are not claimed". The subject has no partial claim for a module, so every bullet is required.

**Verdict: 0.** Remove it from the modules table.

---

## 5. Points today

| Count | Points |
|---|---|
| Counts strictly | **13** |
| + design system (very likely) | **14** |
| On `origin/main` | at most 14, and the placeholder Privacy Policy there risks rejecting the whole project |
| After fixing search, notifications, uploads and languages | **18** |
| Advanced chat | 0 (needs a game) |
| Subject maximum | 19 |
| Missing to reach 21 claimed | **7 from today**, 3 after the 4 fixes |

---

## 6. Plan to 21

This repeats `docs/points-audit-2026-12-10.md` (sections 6 and 7), with search added.

| Step | Module | Type | Points | Owner | Effort | Result |
|---|---|---|---|---|---|---|
| 0 | Merge `origin/main` into this branch, then push (S3 resolves the presence conflict) | — | — | All, S3 | small | Fixes the placeholder legal pages on the evaluated repository |
| 1 | Advanced search: give users and posts their own page parameter (`users_page`, `posts_page`), or paginate only the type asked for. Add a test for page 2 | Minor | +1 | S5 | small | 15 |
| 2 | Notifications for chat messages, profile updates, block/unblock | Minor | +1 | S5 (+S3, S4) | small | 16 |
| 3 | `/media/` behind a session check (Nginx `internal` + `X-Accel-Redirect`), plus deleting a single attachment | Minor | +1 | S2 (+S4) | small to medium | 17 |
| 4 | Backend messages and emails in fr and ar (`LocaleMiddleware` + `.po`, or error codes translated in the frontend) | Minor | +1 | S4 + backend owners | medium | 18 |
| 5 | Remove advanced chat from the claims | — | 0 | S3 | none | |
| 6 | **New:** Public API with an API key, rate limiting, docs and ≥5 endpoints (GET, POST, PUT, DELETE) | Major | +2 | S1 | medium | 20 |
| 7 | **New:** PWA (manifest, icons, service worker, offline page) | Minor | +1 | S2 | small to medium | **21** |
| backup | Data export and import (CSV/XML, import with validation, bulk) | Minor | 1 | S1 | medium | |
| backup | Support for 2 more browsers (Firefox, Edge) | Minor | 1 | S4 | small to medium | |
| backup | Health check, status page, automated backups, recovery | Minor | 1 | S1 | medium | |

**Also fix before the evaluation (mandatory part):**
- add `max` (today) on the birth-date field and reject future dates in the profile serializer;
- name the PO and PM;
- fill in Individual Contributions.

---

## 7. README changes needed

- Modules table: set each status from "Planned" to the real status. Remove advanced chat. Add the new modules as they are finished. Keep the total and the point check accurate (21 claimed, 19 counted at most).
- Team table: name the PO and the PM, and remove "to confirm" and the "Work in progress" warning.
- Database schema table: entities marked "planned" (Conversation, Message, Friendship, Block, Notification, uploads, OAuth/2FA) exist in the migrations now.
- Features list: "Advanced chat" lists only what works. Keep it as a feature even though it is not claimed as a module.
- Add a design system section (components, palette, typography, icons).
- Individual Contributions and the per-student AI usage: fill them in.

---

## 8. What I could not test, and why

| Item | Why |
|---|---|
| A full 42 sign-in | Needs a real 42 account and an interactive browser; only the redirect was checked |
| Reading the received emails | No mailbox access; sending succeeded and went only to the sender address in `.env` |
| `origin/main` live | Only this branch was run; `origin/main` was checked by reading its code and texts |
| Browsers other than Chrome | Not required by the claimed modules |
| Visual layout mirroring by eye | The browser was headless; mirroring was checked through `dir` and page loads, plus the earlier audit's screenshots |

**Data safety.**
- Only new temporary accounts were used (`auditA…` to `auditF…`). All are deleted, and the one existing account was not touched.
- The test left 1 empty chat conversation (`dm_3_4`, created at 23:06 by test users A and B, now with 0 participants and 0 messages). The rules of this review forbid deleting anything except the temporary accounts, so it was left in place (see 4.14).
- No posts or other conversations existed before the test.
