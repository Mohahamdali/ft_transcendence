*This project has been created as part of the 42 curriculum by mhamdali, maen-anj, abkaram, wikhamli, eerriyag.*

# Mini Facebook — ft_transcendence

> **Work in progress.** Replace the placeholder 42 logins, confirm the PO and PM roles, and update the "Status" column of the Modules table before the evaluation. Nothing in this file may claim a feature or a module that is not working during the defense.

## Description

**Mini Facebook** is an educational social network web application. Users create an account, build a profile, add friends, publish posts with images, like and comment, chat in real time, receive notifications and search the content. The application is available in three languages, including Arabic with a full right-to-left layout.

**Goal:** deliver a complete, secure, multi-user web application as a team of five, reaching **19 points** (the 14 mandatory points plus the 5-point bonus ceiling), with every module demonstrable during the evaluation.

**Key features (target):**
- Secure sign-up and login (email/password, OAuth 42, two-factor authentication)
- Profiles with avatar, friends system with online status
- Posts with image upload, likes, comments and a paginated feed
- Real-time chat over WebSockets, with history, typing indicators, read receipts and blocking
- Real-time notifications for creations, updates and deletions
- Advanced search with filters, sorting and pagination
- Internationalization (3 languages) and right-to-left support (Arabic)
- GDPR tools: data export and account deletion
- Custom design system of reusable components
- Privacy Policy and Terms of Service pages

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
| `make re` | Stop, rebuild and start the project, keeping stored data |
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

Start the project before running checks, tests, database commands or shells. Django management commands use a temporary container with the local backend source mounted, so generated migrations remain on your machine and belong to your user. The backend also applies migrations automatically at startup. Run `make up` after changing code or generating migrations: the running services use code copied into their images, and `make restart` does not update it.

Environment variables are read from `.env` (never committed). `.env.example` lists every variable with a safe placeholder value.

Stop without deleting data: `make down`. Reset stored data **permanently**: `make fclean` (only when intentionally resetting your development environment).

## Team Information

| Login | Student | Assigned role(s) | Responsibilities |
|---|---|---|---|
| `mhamdali` | S1 | Developer (+ PO or PM, to confirm) | Authentication, user model and permissions, database schema and migrations, OAuth 42, 2FA, GDPR tools |
| `maen-anj` | S2 | Developer (+ PO or PM, to confirm) | Posts, comments, likes, feed and pagination, file upload, ORM usage, design system |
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

## Database Schema

See `docs/database-schema.md` for the diagram. Core entities and relations:

| Entity | Key fields | Relations |
|---|---|---|
| `User` (exists) | email (unique), username, password (hashed), bio, is_online, last_seen | author of posts, comments, messages; member of friendships |
| `Post` (exists) | author, content, created and updated dates | belongs to a User; has many Likes and Comments |
| `Like` (exists) | user, post, date | unique per (user, post) |
| `Comment` (exists) | user, post, content, date | belongs to a User and a Post |
| `Conversation` (planned) | participants, created date | many-to-many with User; has many Messages |
| `Message` (planned) | conversation, sender, content, created date, read date | belongs to a Conversation and a User |
| `Friendship` (planned) | requester, receiver, status, date | between two Users |
| `Block` (planned) | blocker, blocked user | between two Users |
| `Notification` (planned) | recipient, type, target, read flag, date | belongs to a User |
| Upload metadata (planned) | owner, file path, type, size | belongs to a User |
| OAuth identity and 2FA secret (planned) | user, provider, external id, TOTP secret | one per User |

Entities marked *planned* are not yet in the migrations; update this table as they are created.

## Features List

| Feature | Description | Team member(s) |
|---|---|---|
| Registration and login | Email/password, hashed passwords, session cookie, CSRF protection | S1 |
| OAuth 42 and 2FA | Sign-in with 42, one-time codes as second factor | S1 |
| Profile and avatar | View and edit profile, upload an avatar (default avatar if none) | S4 (+ S1) |
| Friends | Send, accept and reject requests, remove friends, friends list with online status | S4 (+ S3 for status) |
| Posts and feed | Create, edit and delete posts, images, paginated feed | S2 |
| Likes and comments | Like toggle, comments on posts | S2 |
| Chat | Real-time messaging between users with persistent history | S3 |
| Advanced chat | Typing indicators, read receipts, blocking, profile access from chat | S3 |
| Notifications | Real-time notifications for creation, update and deletion actions | S5 (+ S3) |
| Search | Users and posts, with filters, sorting and pagination | S5 (+ S2) |
| Languages and RTL | Three languages with a language switcher, Arabic right-to-left layout | S4 |
| GDPR tools | Data export, account deletion with confirmation, confirmation emails | S1 (+ S4) |
| Legal pages | Privacy Policy and Terms of Service, linked from the footer | S5 |
| Deployment | Docker Compose, Nginx, HTTPS, `.env` and `.env.example` | S5 |

*Only the features that actually work at the time of the evaluation may stay in this table.*

## Modules

**Target: 19 points** = 14 mandatory points + 5 bonus points (the maximum). We deliberately plan more than 14 points because a module that is not functional during the evaluation counts for **0**.

| # | Module | Category | Type | Pts | Owner(s) | Status |
|---|---|---|---|---|---|---|
| 1 | Framework for frontend and backend (Next.js + Django) | Web | Major | 2 | All (S3 validates architecture) | Planned |
| 2 | Real-time features with WebSockets | Web | Major | 2 | S3 | Planned |
| 3 | User interaction (chat, profile, friends) | Web | Major | 2 | S3 (chat), S4 (profile, friends) | Planned |
| 4 | Standard user management and authentication | User Management | Major | 2 | S1 (+ S4, S3) | Planned |
| 5 | ORM for the database | Web | Minor | 1 | S2 (+ S1) | Planned |
| 6 | Notification system | Web | Minor | 1 | S5 (+ S3) | Planned |
| 7 | File upload and management | Web | Minor | 1 | S2 (+ S4) | Planned |
| 8 | Advanced search (filters, sorting, pagination) | Web | Minor | 1 | S5 (+ S2) | Planned |
| 9 | Custom design system (10+ reusable components) | Web | Minor | 1 | S2 | Planned |
| 10 | Remote authentication with OAuth 2.0 (42) | User Management | Minor | 1 | S1 | Planned |
| 11 | Two-factor authentication (2FA) | User Management | Minor | 1 | S1 | Planned |
| 12 | Support for multiple languages (3) | Accessibility and i18n | Minor | 1 | S4 | Planned |
| 13 | Right-to-left language support (Arabic) | Accessibility and i18n | Minor | 1 | S4 | Planned |
| 14 | GDPR compliance features | Data and Analytics | Minor | 1 | S1 (+ S4) | Planned |
| 15 | Advanced chat features | Gaming and UX | Minor | 1 | S3 | Planned |
| | **Total** | | | **19** | | |

Point check: Major 2+2+2+2 = 8, Minor 11 modules x 1 = 11, total **19**.

Update the **Status** column to *Validated by the team* only after testing the module end to end. The evaluation team decides which modules qualify.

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

This is a **development setup**: the TLS certificate is self-signed and the legal pages must be updated with the actual data practices before real users are enabled. Do not deploy it publicly or store real personal data. Features and modules that are not working at the time of the evaluation are listed as such and are not claimed.