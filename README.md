*This project has been created as part of the 42 curriculum by mhamdali, maen-naj, abkaram, wikhamli, eerriyag.*

# Mini Facebook — ft_transcendence

## Description

**Mini Facebook (Connecta)** is an educational social network. Users create an account (email and password, or 42), confirm their email, can turn on two-factor authentication, build a profile with an avatar and a cover, add friends and see who is online, publish posts with images and PDF files, react and comment, chat in real time, receive real-time notifications, and search people and posts. The interface is available in English, French and Arabic (with a full right-to-left layout), and backend messages and emails follow the chosen language. Users can download all their data and delete their account.

**Evaluation status:** 42 evaluation awarded **20/20** for the 15 selected modules. The local OAuth suite uses a mocked provider; this cleanup pass did not repeat a live sign-in.

## Instructions

Prerequisites: Docker Engine with Compose V2 (or an equivalent compatible runtime), GNU Make and a Unix-like shell. Node and Python are installed **inside** the containers. The optional `make health` command also needs `curl`.

```bash
make       # Create .env if missing, build the images and start all services.
make ps    # Check service statuses.
make help  # List all available commands.
```

Run these commands from the repository root. `make init` creates `.env` with fresh random secrets and permissions restricted to your user. It preserves an existing `.env` unchanged; if that file was copied from `.env.example`, replace its example secrets before the first startup.

Open `https://localhost:8443` in a browser and accept the **development-only self-signed certificate** warning. The HTTP endpoint at `http://localhost:8080` redirects to HTTPS. These local ports must be available on the host.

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

Start the project before running checks, tests, database commands or shells. `make makemigrations` runs in a temporary backend container with `./backend` mounted, so the new migration files are written to your machine and belong to your user; the other Django commands (`make test`, `make migrate`, `make manage`, ...) run inside the running backend container. The backend applies migrations automatically at startup. Run `make up` after changing code or generating migrations: the running services use code copied into their images, and `make restart` does not update it.

Environment variables are read from `.env` (never committed). `.env.example` lists every variable with a safe placeholder value.

Stop without deleting data: `make down`. Reset stored data **permanently**: `make fclean` (only when intentionally resetting your development environment).

### Demo content

`make demo` fills the running site with eight invented people, their posts, groups, chats and items for sale, and prints a login for them. `make demo-remove` deletes all of it and leaves real accounts alone. The photos are CC0 (`backend/demo/images/CREDITS.md`).

## Team Information

| Login | Student | Assigned role(s) | Responsibilities |
|---|---|---|---|
| `mhamdali` | S1 | Developer + **PO** | Authentication, user model and permissions, database schema and migrations, OAuth 42, 2FA, GDPR tools |
| `maen-naj` | S2 | Developer + **PM** | Posts, comments, likes, feed and pagination, file upload, ORM usage, design system |
| `abkaram` | S3 | Developer + **Tech Lead** | Architecture and code quality, Django Channels, WebSockets, Redis channel layer, chat, advanced chat, online status |
| `wikhamli` | S4 | Developer | Profile page, friend requests and friends list, avatar, internationalization, right-to-left support |
| `eerriyag` | S5 | Developer | Notifications, advanced search, Docker Compose, Nginx and HTTPS, Privacy Policy and Terms of Service, tests |

## Project Management

- **Work organization:** the application is split by domain, with one Django app per area (`users`, `posts`, `chat`, and so on). Each student owns a domain end to end (database, API, screen). Shared files (settings, Docker, Nginx) are changed only after agreement with the owner.
- **Task tracking:** GitHub Issues, one issue per task, grouped by milestone.
- **Git workflow:** one branch per feature, Pull Requests into `main`, at least one review before merging, clear commit messages. Every member commits to the repository.
- **API contract:** endpoints and JSON formats are agreed between frontend and backend before implementation.
- **Meetings:** weekly synchronization for decisions, blockers and integration problems.
- **Communication channel:** whatsapp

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
| Icons | `frontend/components/icons.tsx` | 25 SVG icons drawn for the project (see below) |

### Color palette

Defined once in `frontend/app/globals.css` (`@theme`) and used as Tailwind classes (`bg-brand-600`, `text-brand-900`, ...):

| Token | Value | Used for |
|---|---|---|
| `brand-50` | `#f0f7ff` | Hover and soft backgrounds |
| `brand-100` | `#e0efff` | Borders and rings around cards |
| `brand-200` | `#b8dcff` | Hover borders |
| `brand-400` | `#5e5ce6` | Secondary accent |
| `brand-500` | `#0077ed` | Focus ring of inputs and buttons |
| `brand-600` | `#0071e3` | Primary buttons and links |
| `brand-700` | `#0058b0` | Primary button hover |
| `brand-900` | `#1d1d1f` | Main text color |

Neutral greys come from Tailwind `slate` (page background `slate-50`, borders `slate-200`, secondary text `slate-500`). Messages use `emerald` for success and `red` for errors.

### Typography

- Font: the system sans-serif stack (`--font-sans: -apple-system, …, system-ui, sans-serif`; San Francisco on Apple devices), so Latin and Arabic text both render with the device's native font.
- Sizes: Tailwind scale; `text-sm` for body text and forms, `text-xl` / `text-2xl` with `font-bold` for titles, `font-semibold` for buttons.
- Every focusable element gets the same visible focus outline (`globals.css`).

### Icons

`frontend/components/icons.tsx` exports 14 icons as React components that take the current text color: `UserIcon`, `MailIcon`, `MessageCircleIcon`, `LockIcon`, `EyeIcon`, `EyeOffIcon`, `ArrowRightIcon`, `UsersIcon`, `ImageIcon`, `HeartIcon`, `FileTextIcon`, `CalendarIcon`, `MapPinIcon`, `XIcon`.

## Database Schema

PostgreSQL, accessed only through the Django ORM. Full field list, relations and `on_delete` rules: `docs/database-schema.md`.

| Table (model) | Key fields (type) | Relations |
|---|---|---|
| `users_user` (`User`) | `username` (varchar 150, unique), `email` (varchar 254, unique), `password` (salted PBKDF2 hash), `email_verified` (bool), `bio` (text, 250), `is_online` (bool), `last_seen` (datetime, null), `intra_id` (int, unique, null), `totp_secret` (varchar 32), `two_factor_enabled` (bool), `totp_last_step` (bigint, null) | Author of posts, likes, comments, messages; side of friendships, blocks, notifications |
| `profiles_profile` (`Profile`) | `avatar`, `cover` (image, null), `date_of_birth` (date, null), `location` (varchar 100) | One-to-one with `User` (cascade) |
| `posts_post` (`Post`) | `content` (text), `created_at`, `updated_at` | `author` → `User`, `group` → `Group` (null; cascade) |
| `posts_postattachment` (`PostAttachment`) | `file`, `file_name` (varchar 255), `file_type` (varchar 100), `file_size` (int) | `post` → `Post` (cascade) |
| `posts_like` (`Like`) | `reaction` (liked / haha / sad / angry) | `user` → `User`, `post` → `Post` (cascade); unique per user and post |
| `posts_comment` (`Comment`) | `content` (text) | `user` → `User`, `post` → `Post`, `parent` → `Comment` (null; cascade) |
| `posts_commentlike` (`CommentLike`) | `created_at` | `user` → `User`, `comment` → `Comment` (cascade); one like per user |
| `posts_savedpost` (`SavedPost`) | `created_at` | `user` → `User`, `post` → `Post` (cascade); saved once per user |
| `friends_friendship` (`Friendship`) | `status` (pending / accepted / rejected) | `sender`, `receiver` → `User` (cascade); unique per direction, no self-request |
| `chat_conversation` (`Conversation`) | `name` (varchar 255, unique, `dm_<id>_<id>` or `grp_<random>`), `explicitly_started`, `is_group` (bool), `title` | Many-to-many `participants` ↔ `User`; `owner` → `User` (set null) |
| `chat_message` (`Message`) | `content` (text, 2000), `audio` (file), `audio_duration` (seconds, null), `attachment` (file, name, size, kind), `deleted_at`, `read_at` (datetime, null) | `conversation` → `Conversation`, `sender` → `User`, `game` → `Game` (cascade); `reply_to` → `Message` (set null) |
| `chat_messagereaction` (`MessageReaction`) | `emoji` | `message` → `Message`, `user` → `User` (cascade); unique pair |
| `games_game` (`Game`) | `kind`, `status`, `board`, `turn`, `winner`, `resigned`, `move_count` | `player1`, `player2` → `User` (cascade) |
| `chat_chatblock` (`ChatBlock`) | `created_at` | `blocker`, `blocked` → `User` (cascade); unique pair, no self-block |
| `chat_groupread` (`GroupRead`) | `last_message_id` (bigint) | `conversation` → `Conversation`, `user` → `User` (cascade) |
| `calls_call` (`Call`) | `video` (bool), `status` (ringing / active / ended / declined / missed), `answered_at`, `ended_at` | `caller`, `callee` → `User` (cascade) |
| `groups_group` (`Group`) | `name` (varchar 80), `description`, `cover`, `privacy` (public / private) | Members through `Membership` |
| `groups_membership` (`Membership`) | `role` (owner / admin / member / pending) | `group` → `Group`, `user` → `User` (cascade); unique pair |
| `marketplace_listing` (`Listing`) | `title`, `description`, `price` (decimal), `currency`, `category`, `condition`, `location`, `is_sold` | `seller` → `User` (cascade); pictures in `ListingImage` |
| `reels_reel` (`Reel`) | `video` (file), `caption` (varchar 300) | `author` → `User` (cascade) |
| `reels_reellike` (`ReelLike`), `reels_reelview` (`ReelView`) | `created_at` | `reel` → `Reel`, `user` → `User` (cascade); unique pair |
| `reels_reelcomment` (`ReelComment`) | `content` (varchar 500) | `reel` → `Reel`, `user` → `User` (cascade) |
| `users_usersettings` (`UserSettings`) | who may message, call and see details; online status; login alerts; notification choices | One-to-one with `User` (cascade) |
| `users_usersession` (`UserSession`) | `session_key` (unique), `user_agent`, `ip_address`, `last_used` | `user` → `User` (cascade) |
| `users_recoverycode` (`RecoveryCode`) | `code_hash` (HMAC-SHA256), `used_at` | `user` → `User` (cascade) |
| `notifications_notification` (`Notification`) | `event_type` (26 types), `message` (varchar 300), `target_url`, `is_read` (bool) | `recipient` → `User` (cascade), `actor` → `User` (set null) |
| `public_api_apikey` (`ApiKey`) | `name` (varchar 50), `prefix` (varchar 16, unique), `key_hash` (varchar 64, HMAC-SHA256), `last_used_at`, `revoked_at` (datetime, null) | `owner` → `User` (cascade) |

Online presence connections and open chat rooms are temporary Redis data; `User.is_online` and `last_seen` are stored in PostgreSQL.

## Features List

| Feature | Implemented functionality | Owner(s) |
|---|---|---|
| Registration and login | Email/password sign-up with email confirmation, salted password hashes, session cookie + CSRF, per-email and per-IP rate limits | S1 |
| OAuth 42 and 2FA | 42 authorization redirect and callback code; full external sign-in not verified. TOTP 2FA with QR code, enable, login with code, reused code refused, disable | S1 |
| Profile and avatar | Edit bio, location, birth date (checked on both sides); avatar and cover with crop; default avatar | S4 (+ S1) |
| Friends and presence | Send, accept, decline, cancel requests; remove friends; friends list with online status | S4 (+ S3) |
| Posts, reactions and comments | Create, edit, delete posts with images and PDFs (progress bar, preview, remove one file); 4 reactions; comments with replies and likes; Everyone / Friends / Saved feeds; saved posts; sharing | S2 |
| Chat | Real-time direct messages and voice messages (up to 5 minutes) with history, typing indicator, read receipts | S3 |
| Advanced chat (feature, not claimed as a module) | Blocking, profile access from the chat, history, typing and read receipts | S3 |
| Group chats | Up to 50 friends in one conversation; the owner renames it, adds and removes people | |
| Chat files and message tools | Photos, videos and documents (up to 10 MB) with drag and drop, replies, emoji reactions, unsending, emoji picker | |
| Games | Tic-tac-toe, four in a row and Reversi against a friend, live, with invitations in the chat, rematch and results; every move is checked by the server | |
| Audio and video calls | One-to-one calls between browsers (WebRTC): ring, answer, decline, mute, camera off, minimize; missed-call notification | |
| Groups | Public and private groups with their own posts; join requests, admins, ownership passed on when the owner leaves | |
| Marketplace | Listings with up to 6 photos; search, filters and sorting; message the seller; mark as sold. No payment inside the app | |
| Reels | Short vertical videos (MP4 or WebM, up to 90 seconds and 50 MB) in a swipeable feed: autoplay, sound, likes (button or double click), comments, views, link sharing | |
| Account security | Password change, signed-in devices with remote log-out, 2FA recovery codes, lockout after repeated wrong passwords, content security policy | |
| Settings | Account, security, privacy (messages, calls, details, online status, blocked people), notifications, developer | |
| Notifications | Real-time bell for posts, comments, reactions, friends, chat messages, profile updates and blocks | S5 (+ S3) |
| Search | People and posts with filters (online, author), sorting and pagination | S5 (+ S2) |
| Uploads | Type, size and count checked in the browser and on the server; files only for logged-in users | S2 (+ S4) |
| Languages and RTL | English, French, Arabic; switcher in the top bar; Arabic right-to-left; backend messages and emails translated | S4 |
| GDPR | Data export (JSON), account deletion with confirmation, confirmation emails; files and empty conversations removed | S1 (+ S4) |
| Legal pages | Privacy Policy and Terms of Service in 3 languages, linked from every page's footer | S5 |
| Deployment | One `make` command; Docker Compose; Nginx with HTTPS and WSS; `.env` + `.env.example` | S5 |
| Public API | API keys created in Settings (shown once, stored hashed, revocable), 60 requests per minute per key, 8 documented endpoints for posts, profile and friends | S1 |

## Modules

**20 points selected; officially evaluated at 20/20.** Automated suites cover the app's main modules. The OAuth suite uses mocked API responses, and this cleanup pass did not repeat a live 42 sign-in.

| # | Module | Category | Type | Pts | Owner(s) | Status |
|---|---|---|---|---|---|---|
| 1 | Framework for frontend and backend (Next.js + Django) | Web | Major | 2 | All | Works |
| 2 | Real-time features with WebSockets | Web | Major | 2 | S3 | Works |
| 3 | User interaction (chat, profile, friends) | Web | Major | 2 | S3 (chat), S4 (profile, friends) | Works |
| 4 | Standard user management and authentication | User Management | Major | 2 | S1 | Works |
| 5 | ORM for the database | Web | Minor | 1 | S2 (+ S1) | Works |
| 6 | Notification system | Web | Minor | 1 | S5 (+ S3) | Works |
| 7 | File upload and management | Web | Minor | 1 | S2 (+ S4) | Works |
| 8 | Advanced search (filters, sorting, pagination) | Web | Minor | 1 | S5 (+ S2) | Works |
| 9 | Custom design system (10+ reusable components) | Web | Minor | 1 | S2 | Works (see Design System) |
| 10 | Remote authentication with OAuth 2.0 (42) | User Management | Minor | 1 | S1 | Officially evaluated; local redirect, state and callback tests use mocked API responses |
| 11 | Two-factor authentication (2FA) | User Management | Minor | 1 | S1 | Works |
| 12 | Support for multiple languages (3) | Accessibility and i18n | Minor | 1 | S4 (+ S1) | Works |
| 13 | Right-to-left language support (Arabic) | Accessibility and i18n | Minor | 1 | S4 | Works |
| 14 | GDPR compliance features | Data and Analytics | Minor | 1 | S1 (+ S4) | Works |
| 15 | Public API (secured API key, rate limit, documentation, 5+ endpoints) | Web | Major | 2 | S1 | Works |
| | **Total** | | | **20** | | 5 majors × 2 + 10 minors × 1; officially evaluated at 20/20 |

Point check: Major 5 × 2 = 10, Minor 10 × 1 = 10, total **20 selected**; 42 evaluation confirmed **20/20**.

**Not claimed:** *Advanced chat features* (Gaming and UX, minor). Four of its six bullets work (blocking, profile access from the chat, history, typing indicators and read receipts), and game invitations with live results in the chat were added after the evaluation. The module was not part of the evaluated selection, so it is not claimed; the features stay in the Features List.

### Justification and implementation

1. **Frameworks (2 pts).** Next.js for the interface and Django REST Framework for the API give a clear separation of responsibilities. *Implementation:* a Next.js frontend calls the Django API through relative `/api/...` paths behind Nginx.
2. **WebSockets (2 pts).** A social network needs updates without refreshing the page. *Implementation:* Django Channels consumers over ASGI, Redis channel layer, groups to broadcast to every connected member, graceful handling of connection and disconnection.
3. **User interaction (2 pts).** The core of a social network. *Implementation:* a basic chat (send and receive messages), a profile page, and a friends system (add, remove, list).
4. **Standard user management (2 pts).** *Implementation:* profile update, avatar upload with a default avatar, friends with online status, profile pages, session-based authentication with CSRF protection.
5. **ORM (1 pt).** The Django ORM handles all database access, with migrations versioned in Git.
6. **Notifications (1 pt).** Users must learn about activity concerning them. *Implementation:* a `Notification` model with 23 event types covering create, update and delete actions on posts, comments, reactions, friends, chat messages, profiles and blocks, delivered in real time through the same Channels layer as the chat.
7. **File upload (1 pt).** Posts and avatars use images and documents. *Implementation:* client-side and server-side validation of type, size and format, storage served only to logged-in users (Django session check + Nginx `X-Accel-Redirect`), preview, progress indicator, and deletion of a single file or of a whole post.
8. **Advanced search (1 pt).** Large feeds are unusable without search. *Implementation:* filters, sorting and pagination on users and posts, with a separate page for each list.
9. **Design system (1 pt).** *Implementation:* a shared palette, typography, icons and more than 10 reusable components; see the Design System section.
10. **OAuth 42 (1 pt).** Convenient sign-in for 42 students. *Implementation:* the OAuth 2.0 authorization-code flow with the 42 API, linked to a local `User`.
11. **2FA (1 pt).** Stronger account security. *Implementation:* time-based one-time codes (TOTP) with enrollment, verification at login, refusal of reused codes and a way to disable it.
12. **Multiple languages (1 pt).** *Implementation:* an i18n system with three complete translations and a language switcher; backend messages and emails use Django's translation system (`backend/locale`) in the language the user chose.
13. **RTL (1 pt).** *Implementation:* Arabic support with complete layout mirroring, RTL-specific adjustments and seamless switching between LTR and RTL.
14. **GDPR (1 pt).** *Implementation:* users can request their data, export it in a readable format, and delete their account with confirmation and a confirmation email; their files and conversations left without members are deleted too.
15. **Public API (2 pts).** Lets users automate their own account from scripts. *Implementation:* a `public_api` Django app. Keys are created in Settings, shown once, stored only as an HMAC-SHA256 hash and revocable; requests send the `X-API-Key` header (no cookies, so no CSRF risk); each key is limited to 60 requests per minute (429 + `Retry-After`); 8 endpoints with GET, POST, PUT and DELETE on posts, the profile and friends; documentation in `docs/public-api.md`, in Settings and at `GET /api/public/v1/`.


## Individual Contributions

Each team member contributed to the development of Connecta (Mini Facebook), with responsibilities divided according to the project's main modules and features.

### S1 — mhamdali

**Main contributions:** Authentication, Users, OAuth, 2FA and GDPR

- Implemented user registration, login, email verification and session-based authentication.
- Developed user management, permissions and database models.
- Integrated the 42 OAuth 2.0 authentication flow.
- Implemented two-factor authentication (2FA) using TOTP.
- Developed GDPR features, including personal data export and account deletion.
- Worked on database migrations and authentication security.

**Challenges and solutions:**

- **Authentication security and session management:** Addressed through CSRF protection, password hashing and rate limiting.
- **2FA verification:** Implemented time-based code validation and protection against code reuse.
- **Data deletion:** Handled related records and associated files to maintain database consistency.

### S2 — maen-naj

**Main contributions:** Posts, Comments, Likes, Uploads, ORM and Design System

- Developed post creation, editing and deletion.
- Implemented comments and reactions to posts.
- Added image and PDF attachments with upload progress and previews.
- Implemented database operations using the Django ORM.
- Created reusable frontend components and shared design system elements.
- Contributed to feed organization and pagination.

**Challenges and solutions:**

- **File upload validation:** Implemented file type, size and count checks on both frontend and backend.
- **Data consistency:** Used Django ORM relationships and database constraints.
- **Interface consistency:** Created reusable components and shared styling conventions.

### S3 — abkaram

**Main contributions:** Chat, WebSockets, Redis and Architecture

- Designed and implemented the real-time messaging system.
- Developed Django Channels consumers and WebSocket communication.
- Integrated Redis as the channel layer.
- Implemented direct conversations and message history.
- Added typing indicators and read receipts.
- Implemented advanced chat features, including blocking and profile access from conversations.
- Contributed to application architecture and code quality.

**Challenges and solutions:**

- **Real-time communication:** Used Django Channels and ASGI to handle WebSocket connections.
- **Message broadcasting:** Integrated Redis to distribute events between connected users.
- **Connection management:** Handled connection and disconnection events and online presence.

### S4 — wikhamli

**Main contributions:** Profiles, Friends, Internationalization and RTL

- Developed user profile pages and profile editing.
- Implemented avatar and cover image management.
- Developed friend requests, acceptance, rejection and friend removal.
- Implemented friends lists and online status display.
- Added English, French and Arabic language support.
- Implemented right-to-left (RTL) layout for Arabic.
- Contributed to profile-related frontend and backend integration.

**Challenges and solutions:**

- **RTL layout compatibility:** Adapted component alignment, spacing and direction for Arabic.
- **Multilingual consistency:** Organized translations and integrated language switching.
- **Image handling:** Implemented avatar and cover upload with image cropping.

### S5 — eerriyag

**Main contributions:** Notifications, Search, Docker, HTTPS and Legal Pages

- Implemented the notification system and real-time notification updates.
- Developed advanced search for users and posts, including filtering, sorting and pagination.
- Configured Docker Compose for application services.
- Configured Nginx as a reverse proxy with HTTPS and WebSocket support.
- Created Privacy Policy and Terms of Service pages in three languages.
- Contributed to testing, deployment configuration and project documentation.

**Challenges and solutions:**

- **Service integration:** Organized frontend, backend, PostgreSQL and Redis through Docker Compose.
- **HTTPS and WebSockets:** Configured Nginx to handle secure HTTP and WSS connections.
- **Search performance and usability:** Implemented filtering, sorting and pagination.
- **Multilingual legal pages:** Provided translated versions in English, French and Arabic.

### Team Collaboration

All team members participated in project integration, debugging, testing and code reviews. The team coordinated development through GitHub, feature branches and Pull Requests to ensure that the different modules worked together correctly.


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

**AI usage.** ChatGPT was used to draft the initial scaffold, review the v21.2 subject and propose the architecture. It also assisted with a scoped readability refactor of Django settings, health checks, WebSocket routing, Next.js pages and setup documentation. AI assistants were also used to explain concepts (HTTP, sessions, WebSockets, Django Channels) and to review code. All generated code must be reviewed, tested and understood by its author before submission, as the subject requires.

## Known limitations and security warning

This is a **development setup**: the TLS certificate is self-signed and the legal pages describe known data practices but require team and legal review before real users are enabled. Do not deploy it publicly or store real personal data. Features and modules that are not working at the time of the evaluation are listed as such and are not claimed.

**Calls** connect the two browsers directly. By default only a public STUN server helps them find each other, so a call can fail when one side is behind a strict firewall; set a TURN server in `ICE_SERVERS` (see `.env.example`) to cover that case. **HSTS** is not sent, because on `localhost` it would force HTTPS on every other local project; add it in Nginx when the site gets a real domain and certificate.
