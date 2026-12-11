*This project has been created as part of the 42 curriculum by mhamdali, maen-naj, abkaram, wikhamli, eerriyag.*

# Mini Facebook — ft_transcendence

> **Development prototype.** The implementation is broader than the original scaffold, but it is not ready to claim the subject's 14 module points. See `docs/SUBJECT_COMPLIANCE.md` for current evidence and known failures.

## Description

**Mini Facebook (Connecta)** is an educational social network. The current code includes accounts, profiles, friends, posts and reactions, comments, real-time chat, notifications, search, and English/French/Arabic interface resources. Some integrations are incomplete; verified status is recorded in `docs/PROJECT_AUDIT.md`.

**Evaluation status:** the latest conservative module audit verifies **10 of the required 14 points**. Search routing, GDPR completeness, and browser-level verification remain open; friend-request notification delivery passes backend tests.

**Implemented features:** email/password accounts, profiles and avatars, friends and presence, paginated posts with images/reactions/comments, persistent real-time chat with typing/read receipts/blocking, and Docker deployment over local HTTPS/WSS.

**Partial or unverified:** 42 OAuth, 2FA, complete translations/RTL, notifications, advanced search, GDPR export/deletion, upload safety, browser/device behavior, and legal review. Do not claim these as complete modules without re-testing them.

## Instructions

Prerequisites: Docker Engine with Compose V2 (or an equivalent compatible runtime), GNU Make and a Unix-like shell. Node and Python are installed **inside** the containers. The optional `make health` command also needs `curl`.

```bash
make       # Create .env if missing, build the images and start all services.
make ps    # Check service statuses.
make help  # List all available commands.
```

Run these commands from the repository root. `make init` creates `.env` with fresh random secrets and permissions restricted to your user. It preserves an existing `.env` unchanged; if that file was copied from `.env.example`, replace its example secrets before the first startup.

Open `https://localhost` in a browser and accept the **development-only self-signed certificate** warning. The same endpoint over HTTP at `http://localhost` redirects to HTTPS. The standard ports 80 and 443 must be available on the host.

```bash
make health
# Expected: {"status":"ok","database":"ok","redis":"ok","version":"0.0.1"}
```

Common commands:

| Command | What it does |
|---|---|
| `make` / `make up` | Build and start the project; also use this after changing code |
| `make down` / `make clean` | Stop and remove containers, keeping stored data |
| `make stop` | Stop containers without removing them |
| `make restart SERVICE=backend` | Restart an existing service without rebuilding its image |
| `make re` | Rebuild and start the project, keeping stored data |
| `make build SERVICE=backend` | Build one service's image without starting it; omit `SERVICE` to build all |
| `make logs` | Follow logs for all services; use `SERVICE=backend` to filter |
| `make check` | Validate Compose, run Django checks and check TypeScript types |
| `make test` | Run Django tests; optionally select tests with `ARGS=apps.users` |
| `make makemigrations ARGS=users` | Generate migration files in the local `backend/` directory |
| `make migrate` | Apply migrations to the database |
| `make superuser` | Create an administrator account |
| `make manage ARGS="showmigrations"` | Run another Django management command |
| `make shell` | Open a shell in the backend; use `SERVICE=frontend` for the frontend |
| `make dbshell` | Open the PostgreSQL console |
| `make fclean` | **Permanently delete all project volumes**, including database data and development certificates |

Start the project before running checks, tests, database commands or shells. Django management commands run in the backend container. The backend applies migrations automatically at startup. Run `make up` after changing code or generating migrations: the running services use code copied into their images, and `make restart` does not update it.

Environment variables are read from `.env` (never committed). `.env.example` lists every variable with a safe placeholder value.

Stop without deleting data: `make down`. Reset stored data **permanently**: `make fclean` (only when intentionally resetting your development environment).

## Team Information

| Login | Student | Assigned role(s) | Responsibilities |
|---|---|---|---|
| `mhamdali` | S1 | Developer (+ PO or PM, to confirm) | Authentication, user model and permissions, database schema and migrations, OAuth 42, 2FA, GDPR tools |
| `maen-naj` | S2 | Developer (+ PO or PM, to confirm) | Posts, comments, likes, feed and pagination, file upload, ORM usage, design system |
| `abkaram` | S3 | **Tech Lead** + Developer | Architecture and code quality, Django Channels, WebSockets, Redis channel layer, chat, advanced chat, online status |
| `wikhamli` | S4 | Developer (+ PO or PM, to confirm) | Profile page, friend requests and friends list, avatar, internationalization, right-to-left support |
| `eerriyag` | S5 | Developer (+ PO or PM, to confirm) | Notifications, advanced search, Docker Compose, Nginx and HTTPS, Privacy Policy and Terms of Service, tests |

The subject requires the roles **PO, PM and Tech Lead** to be assigned. The Tech Lead is decided; **the PO and the PM must still be named among S1, S2, S4 and S5 and recorded here.** Every student also works as a developer on both backend and frontend.

## Project Management

- **Work organization:** the application is split by domain, with one Django app per area (`users`, `posts`, `chat`, and so on). Each student owns a domain end to end (database, API, screen). Shared files (settings, Docker, Nginx) are changed only after agreement with the owner.
- **Task tracking:** GitHub Issues, one issue per task, grouped by milestone.
- **Git workflow:** one branch per feature, Pull Requests into `main`, at least one review before merging, clear commit messages. Every member commits to the repository.
- **API contract:** endpoints and JSON formats are agreed between frontend and backend before implementation.
- **Meetings:** weekly synchronization for decisions, blockers and integration problems.
- **Communication channel:** *TBD by the team (Discord, Slack or equivalent).*

## Technical Stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS.
- **Backend:** Django and Django REST Framework (session authentication, CSRF protection).
- **Real time:** Django Channels over **ASGI**, served by **Uvicorn**, with Redis as the channel layer.
- **Database:** PostgreSQL, accessed through the Django ORM.
- **Infrastructure:** Docker Compose (single-command start), Nginx as an HTTPS reverse proxy for `/api/`, `/ws/` and the frontend.

**Justifications:**
- *Next.js + Django:* two mature frameworks with a clear separation between interface and API.
- *PostgreSQL:* relational data with strong integrity constraints (friendships, likes, conversations).
- *Channels + Redis:* WebSockets need an ASGI server and a message layer shared between connections, so one message can reach every member of a conversation.
- *Uvicorn:* an ASGI server (WSGI cannot handle WebSockets) that runs identically in development and in Docker.
- *Nginx:* serves the frontend and the API under one origin (no CORS needed) and terminates TLS, as the subject requires HTTPS.

## Design System

Connecta uses its own small design system, built with Tailwind CSS. Every page uses the same components, colors, fonts and icons, so the look stays consistent in English, French and Arabic (right-to-left).

### Reusable components

| Component | File | What it does |
|---|---|---|
| `AuthCard` | `frontend/components/ui.tsx` | Card frame with title and subtitle for the sign-in, sign-up and password pages |
| `Field` | `frontend/components/ui.tsx` | Labelled input with optional icon and hint; password fields get a show/hide button |
| `SubmitButton` | `frontend/components/ui.tsx` | Primary submit button with a loading text |
| `Notice` | `frontend/components/ui.tsx` | Green success or red error message, translated, with values (for example "try again in N min") |
| `Avatar` | `frontend/components/ui.tsx` | User picture, or the first letter of the name on a colored circle when there is no avatar |
| `PageLoading` | `frontend/components/ui.tsx` | Loading state shown while a page loads its data |
| `EmptyNote` | `frontend/components/ui.tsx` | Dashed box for empty lists ("no friends yet", "no posts") |
| `AuthDivider` | `frontend/components/ui.tsx` | "or" divider between the form and the 42 button |
| `FortyTwoButton` | `frontend/components/ui.tsx` | "Continue with 42" button that starts OAuth |
| `cardClass`, `primaryButtonClass`, `secondaryButtonClass`, `inputClass` | `frontend/components/ui.tsx` | Shared style tokens for cards, buttons and inputs |
| `Logo`, `LogoMark` | `frontend/components/logo.tsx` | Connecta logo, full and icon-only |
| `TwoFactorCodeInput` | `frontend/components/two-factor-code-input.tsx` | 6-digit one-time code input used for 2FA |
| `Nav` | `frontend/components/nav.tsx` | Top bar: logo, search, notifications, language switcher, logout |
| `SocialLayout` | `frontend/components/social-layout.tsx` | Page layout with left menu, online contacts and the footer links to Privacy and Terms |
| `PostCard`, `PostComposer` | `frontend/components/posts-feed/` | A post with reactions, comments and editing; the form to publish a post with files and a progress bar |
| `FriendCard` | `frontend/components/friends/FriendCard.tsx` | A person with the right friend action (add, accept, message) |
| `NotificationBell` | `frontend/components/notifications/NotificationBell.tsx` | Bell with unread count and real-time updates |
| `ProfileHeader`, `ImageCropModal`, `CityInput` | `frontend/components/profile/` | Profile cover and avatar, image cropping before upload, city picker |
| Icons | `frontend/components/icons.tsx` | 14 SVG icons drawn for the project (see below) |

### Color palette

Defined once in `frontend/app/globals.css` (`@theme`) and used as Tailwind classes (`bg-brand-600`, `text-brand-900`, ...):

| Token | Value | Used for |
|---|---|---|
| `brand-50` | `#f3f4fe` | Hover and soft backgrounds |
| `brand-100` | `#e6e8fd` | Borders and rings around cards |
| `brand-200` | `#c9cdfb` | Hover borders |
| `brand-400` | `#7c6cf2` | Focus outline (35 % opacity) |
| `brand-500` | `#2f5ef0` | Focus ring of inputs and buttons |
| `brand-600` | `#1f4fe0` | Primary buttons and links |
| `brand-700` | `#1a40bd` | Primary button hover |
| `brand-900` | `#141a5c` | Main text color |

Neutral greys come from Tailwind `slate` (page background `slate-50`, borders `slate-200`, secondary text `slate-500`). Messages use `emerald` for success and `red` for errors.

### Typography

- Font: the system sans-serif stack (`--font-sans: ui-sans-serif, system-ui, sans-serif`), so Latin and Arabic text both render with the device's native font.
- Sizes: Tailwind scale; `text-sm` for body text and forms, `text-xl` / `text-2xl` with `font-bold` for titles, `font-semibold` for buttons.
- Every focusable element gets the same visible focus outline (`globals.css`).

### Icons

`frontend/components/icons.tsx` exports 14 icons as React components that take the current text color: `UserIcon`, `MailIcon`, `MessageCircleIcon`, `LockIcon`, `EyeIcon`, `EyeOffIcon`, `ArrowRightIcon`, `UsersIcon`, `ImageIcon`, `HeartIcon`, `FileTextIcon`, `CalendarIcon`, `MapPinIcon`, `XIcon`.

## Database Schema

See `docs/database-schema.md` for the diagram. Core entities and relations:

| Entity | Key fields | Relations |
|---|---|---|
| `User` | email/username, encoded password, profile/auth fields | Owns posts, reactions, comments and messages; joins friendships and conversations |
| `Profile` | one-to-one user, avatar, cover, location, birth date | Extended profile data |
| `Post` / `PostAttachment` | author/content/dates; file metadata | Posts own attachments, likes and comments |
| `Like` / `Comment` | user, post, reaction/content | Unique reaction per user and post |
| `Conversation` / `Message` | participants, direct-room name; sender/content/read date | Persistent two-person chat history |
| `ChatBlock` / `Friendship` | two user references and timestamps/status | Directed chat blocks; directed friend requests |
| `Notification` | recipient, optional actor, event and read state | Persistent in PostgreSQL; delivered over a user Channels group |

Presence connection IDs are temporary Redis data; `User.is_online` and `last_seen` are PostgreSQL fields. See `docs/database-schema.md` for fields, constraints, and the relationship diagram.

## Features List

| Feature | Current implementation / status | Assigned owner(s) |
|---|---|---|
| Registration and login | Email/password and session cookies exist; live login was verified. Automated tests submit outdated payloads. | S1 |
| OAuth 42 and 2FA | Code exists; external OAuth and full TOTP journey not verified in this audit. | S1 |
| Profile and avatar | Profile editing and image upload endpoints exist; upload security needs hardening. | S4 (+ S1) |
| Friends and presence | Friend APIs and online fields exist; presence is tracked across profile WebSocket tabs. | S4 (+ S3) |
| Posts, reactions and comments | CRUD/feed and server-side reaction update exist; Like/Unlike broadcasts to open feeds. | S2 |
| Chat | Persistent WebSocket messaging, history, typing/read receipts and block checks; backend tests pass. | S3 |
| Notifications | Friend-request lifecycle and Channels delivery pass backend tests; browser UI was not manually verified. | S5 (+ S3) |
| Search | Search implementation exists but is not included in root URL routes; endpoint tests return 404. | S5 (+ S2) |
| Languages and RTL | Three locale files and direction handling exist; full coverage is unverified. | S4 |
| GDPR | Export omits social content; deletion may leave uploaded files; email delivery is not configured. | S1 (+ S4) |
| Legal pages | Translated copy now reflects implemented and incomplete data practices; legal review remains required. | S5 |
| Deployment | One Compose file, HTTPS/WSS gateway, PostgreSQL, Django/Channels, Redis and Next.js. | S5 |

## Modules

**Audit result: 10 verified points of the required 14.** The table marks modules that have evidence separately from those not counted. A module earns points only when the full feature works and can be demonstrated.

| # | Module | Category | Type | Pts | Owner(s) | Audit |
|---|---|---|---|---|---|---|
| 1 | Framework for frontend and backend (Next.js + Django) | Web | Major | 2 | All | Verified |
| 2 | Real-time features with WebSockets | Web | Major | 2 | S3 | Verified |
| 3 | User interaction (chat, profile, friends) | Web | Major | 2 | S3 (chat), S4 (profile, friends) | Verified on backend |
| 4 | Standard user management and authentication | User Management | Major | 2 | S1 | Implemented; old tests fail |
| 5 | ORM for the database | Web | Minor | 1 | S2 (+ S1) | Verified |
| 6 | Notification system | Web | Minor | 1 | S5 (+ S3) | Candidate; see audit |
| 7 | File upload and management | Web | Minor | 1 | S2 (+ S4) | Candidate; see audit |
| 8 | Advanced search (filters, sorting, pagination) | Web | Minor | 1 | S5 (+ S2) | Candidate; see audit |
| 9 | Custom design system (10+ reusable components) | Web | Minor | 1 | S2 | Candidate; see audit |
| 10 | Remote authentication with OAuth 2.0 (42) | User Management | Minor | 1 | S1 | Candidate; see audit |
| 11 | Two-factor authentication (2FA) | User Management | Minor | 1 | S1 | Candidate; see audit |
| 12 | Support for multiple languages (3) | Accessibility and i18n | Minor | 1 | S4 | Candidate; see audit |
| 13 | Right-to-left language support (Arabic) | Accessibility and i18n | Minor | 1 | S4 | Candidate; see audit |
| 14 | GDPR compliance features | Data and Analytics | Minor | 1 | S1 (+ S4) | Candidate; see audit |
| 15 | Advanced chat features | Gaming and UX | Minor | 1 | S3 | Verified |
| | **Potential total** | | | **19** | | Only 10 currently verified |

The project contains 15 candidate modules (8 major points and 11 minor points, maximum 19). The current evidence supports 10 points; do not present the potential total as achieved. Search routing, notifications, uploads, GDPR, and browser-level checks remain incomplete or unverified.

### Justification and implementation

1. **Frameworks (2 pts).** Next.js for the interface and Django REST Framework for the API give a clear separation of responsibilities. *Implementation:* a Next.js frontend calls the Django API through relative `/api/...` paths behind Nginx.
2. **WebSockets (2 pts).** A social network needs updates without refreshing the page. *Implementation:* Django Channels consumers over ASGI, Redis channel layer, groups to broadcast to every connected member, graceful handling of connection and disconnection.
3. **User interaction (2 pts).** The core of a social network. *Implementation:* a basic chat (send and receive messages), a profile page, and a friends system (add, remove, list).
4. **Standard user management (2 pts).** *Implementation:* profile update, avatar upload with a default avatar, friends with online status, profile pages, session-based authentication with CSRF protection.
5. **ORM (1 pt).** The Django ORM handles all database access, with migrations versioned in Git.
6. **Notifications (1 pt).** Users must learn about activity concerning them. *Implementation:* a `Notification` model plus real-time delivery through the same Channels layer as the chat.
7. **File upload (1 pt).** Posts and avatars use images. *Implementation:* client-side and server-side validation of type, size and format, protected storage, preview, progress indicator, and deletion.
8. **Advanced search (1 pt).** Large feeds are unusable without search. *Implementation:* filters, sorting and pagination on users and posts.
9. **Design system (1 pt).** *Implementation:* a shared palette, typography, icons and at least 10 reusable components (buttons, inputs, cards, modals, and so on).
10. **OAuth 42 (1 pt).** Convenient sign-in for 42 students. *Implementation:* the OAuth 2.0 authorization-code flow with the 42 API, linked to a local `User`.
11. **2FA (1 pt).** Stronger account security. *Implementation:* time-based one-time codes (TOTP) with enrollment, verification at login and a way to disable it.
12. **Multiple languages (1 pt).** *Implementation:* an i18n system, three complete translations and a language switcher; all user-facing text is translatable.
13. **RTL (1 pt).** *Implementation:* Arabic support with complete layout mirroring, RTL-specific adjustments and seamless switching between LTR and RTL.
14. **GDPR (1 pt).** *Implementation:* users can request their data, export it in a readable format, and delete their account with confirmation and a confirmation email.
15. **Advanced chat (1 pt).** *Implementation:* chat history persistence, typing indicators and read receipts, blocking a user, and access to a profile from the chat. **The two features that need a game ("invite to play" and "tournament notifications") are not claimed, because this project has no game.**

## Individual Contributions

**TBD before the evaluation.** Each student records here their real commits, files, features, difficulties and how they were solved. No contribution is attributed in advance.

| Student | Planned ownership | Actual contributions (to fill in) |
|---|---|---|
| S1 | Authentication, users, OAuth, 2FA, GDPR | TBD |
| S2 | Posts, comments, likes, upload, ORM, design system | TBD |
| S3 | Chat, WebSockets, Redis, advanced chat, architecture | TBD |
| S4 | Profile, friends, i18n, RTL | TBD |
| S5 | Notifications, search, Docker, HTTPS, legal pages | TBD |

## Resources

- Official ft_transcendence subject v21.2
- Next.js documentation: https://nextjs.org/docs
- Django documentation: https://docs.djangoproject.com/
- Django REST Framework: https://www.django-rest-framework.org/
- Channels documentation: https://channels.readthedocs.io/
- Uvicorn documentation: https://www.uvicorn.org/
- Redis documentation: https://redis.io/docs/
- Docker Compose documentation: https://docs.docker.com/compose/
- MDN Web Docs on HTTP, cookies and WebSockets: https://developer.mozilla.org/

**AI usage.** ChatGPT was used to draft the initial scaffold, review the v21.2 subject and propose the architecture. It also assisted with a scoped readability refactor of Django settings, health checks, WebSocket routing, Next.js pages and setup documentation. AI assistants were also used to explain concepts (HTTP, sessions, WebSockets, Django Channels) and to review code. *Each student must add here which parts of their own work used AI.* All generated code must be reviewed, tested and understood by its author before submission, as the subject requires.

## Known limitations and security warning

This is a **development setup**: the TLS certificate is self-signed and the legal pages describe known data practices but require team and legal review before real users are enabled. Do not deploy it publicly or store real personal data. Features and modules that are not working at the time of the evaluation are listed as such and are not claimed.
