# Small fixes — 2026-12-10 / 2026-12-11

Branch: `audit-fixes-2026-12-10` (not pushed). Author: S1 (mhamdali), with Claude.

Safety:
- Database backup taken before any change: `~/connecta-backup-20261210-233456.sql` (only you can read it).
- Git branch `backup-before-small-fixes` points to the commit before these fixes (`95c6e1f`).
- Nothing deleted data or history: no `down -v`, `fclean`, `prune`, `flush`, `reset --hard` or force push.
- Only temporary accounts (`tmpA1234` style, `@example.invalid` emails) were used for live checks. They were deleted through the app's own GDPR delete, together with their files and, after fix 7, their empty conversations.
- No `.env` change is needed for any of these fixes.

Final state, all green on 2026-12-11:
- `make up`: OK; `next build` compiled 19 pages;
- `manage.py check`: no issues;
- `makemigrations --check`: no changes;
- backend tests: **165 OK**;
- frontend type check: OK;
- browser console check: no errors on 26 page views. Visitor, logged in, phone and Arabic RTL were all covered, including every page touched here, and every uploaded image loaded for the logged-in user.

---

## 1. The merge with `origin/main`

What I found after `git fetch origin`:

- You had already merged `origin/main` yourself in commit `95c6e1f` ("update") and pushed it.
- So `origin/main` has **nothing** this branch doesn't have.
- `origin/mehdi` is **the same commit** as `origin/main` (`c3678da`). It is fully contained and adds nothing. It was not merged separately.
- **Problem:** `95c6e1f` was committed **with the conflict markers still inside** (`<<<<<<<`, `=======`, `>>>>>>>`). This is the case in:
  - `Makefile`;
  - `backend/apps/chat/consumers.py`;
  - `backend/apps/core/consumers.py`;
  - the three `frontend/translations/*.json` files.

  The JSON files were invalid, and the two consumers could not even be imported.

How each conflict was resolved (commit `119c993`):

| File | Resolution |
|---|---|
| `Makefile` | Kept upstream's target line and this branch's recipe, the one that mounts `./backend`, so `make makemigrations ARGS=<app>` writes migration files on your machine. |
| `chat/consumers.py`, `core/consumers.py` | Took `origin/main`'s version as asked. |
| `translations/en.json`, `fr.json`, `ar.json` | Kept both sides. The conflict blocks only held this branch's `policy.*` keys, so they were kept. The files are valid JSON with the same keys in all 3 languages. |
| `core/presence.py` | **Kept**, because `users/views/logout.py` still uses `force_offline()`. It works with upstream's consumer: same Redis key `chat:presence:<id>`, same group `profile_updates`, same event `user_status`. |

**For S3 to know:** upstream's `ProfileUpdatesConsumer` no longer checks, on each heartbeat, that the session is still valid. A tab whose session was logged out elsewhere can stay "online" until it closes. Logout still forces "offline" through `force_offline`. This was not changed here, because it is S3's code.

---

## 2. The fixes

### Fix 1 — Search pagination (`d09b6e5`)

- **Problem:** search used one `page` number for both lists. "Next" on users also moved posts, and page 2 of `type=all` could be empty or wrong.
- **Changed:** `backend/apps/search/views.py`:
  - new `empty_page()` and `paginate_results(queryset, serializer_class, request, page_parameter)`;
  - `type=users` and `type=posts` paginate only their own list with `page`;
  - `type=all` uses `users_page` and `posts_page`.

  `frontend/app/search/page.tsx`: separate `usersPage` / `postsPage` states, reset when the search changes, and Previous/Next buttons under each list (`renderPager`).
- **For the evaluator:** each result list has its own page number, so you can go to page 2 of people without losing your place in posts.
- **Test:** `search/tests.py` `SearchPageTwoTests` (3 tests: page 2 of users, posts and all).
- **Live:** page 2 → 200 for `type=users`, `type=posts` and `type=all`; the "next" link of `type=all` contains `users_page=2`.

### Fix 2 — Missing notifications (`12024ff`)

- **Problem:** there were no notifications for new chat messages, friends' profile updates, or blocking and unblocking.
- **Changed:**
  - `notifications/models.py`: 4 new event types, `message_received`, `profile_updated`, `user_blocked` and `user_unblocked` (migration `0002_alter_notification_event_type.py`, created on the host).
  - `chat/services.py`: `set_in_room()` and `is_in_room()` remember who has the conversation open (Redis cache, 60 s, refreshed by the chat heartbeat).
  - `chat/consumers.py`: `save_message` notifies the receiver **only if they don't have the conversation open**.
  - `profiles/views.py` (`my_profile`, PATCH): notifies accepted friends.
  - `chat/views.py` (`ChatBlockView`): notifies on block and unblock, only when something actually changed.
  - Translations: 4 `notifications.event.*` keys in en/fr/ar.
- **Choice for block and unblock:** only **the person who blocks** gets the notification, as a confirmation that also syncs their other tabs. The blocked person gets **nothing**. Telling someone they were blocked can start harassment, and big social networks don't tell them either.
- **Other actions:** posts, comments, reactions and friends already notified every create/update/delete that exists. There is no comment-edit endpoint, so there is nothing to notify there.
- **For the evaluator:** every action that concerns another user now creates a stored notification, delivered live over WebSocket. Chat messages don't notify you while you are reading the conversation.
- **Test:** `notifications/tests.py` `MissingActionNotificationTests` (3 tests; the chat one uses a real WebSocket).
- **Live:**
  - a friend got `profile_updated`;
  - a message to a receiver outside the room → `message_received`; inside the room → none;
  - the blocker got `user_blocked` / `user_unblocked`; the blocked user got nothing.

### Fix 3 — Uploaded files only for logged-in users (`693280f`)

- **Problem:** anyone with the URL of an avatar or post file could download it without being logged in.
- **Changed:**
  - `backend/apps/core/views.py` `protected_media(request, path)`:
    - 401 if not logged in;
    - 404 for a missing file or a path trying to leave the media folder (`safe_join`);
    - otherwise it returns an empty response with `X-Accel-Redirect: /protected-media/<path>`.
  - `config/urls.py`: `/media/...` goes to that view.
  - `infra/nginx/default.conf`: new `location /protected-media/ { internal; ... }`. Only Django can send people there, and the security headers are kept (CSP `script-src 'none'`, `nosniff`, `Cache-Control: private`).
  - `compose.yaml`: Nginx reads the media volume **read-only**.
- **For the evaluator:** Django checks the session and Nginx sends the file, so files are private but still fast to serve.
- **Test:** `core/tests.py` `ProtectedMediaTests` (3 tests: visitor 401, logged in 200 with the redirect header, path escape refused).
- **Live:**
  - visitor → 401;
  - logged in → 200 with the right type (PNG, PDF) and the security headers;
  - opening `/protected-media/...` directly → 404;
  - images show on every logged-in page (browser check).

### Fix 4 — Remove one attachment from a post (`9b508f8`)

- **Problem:** you could only delete a whole post, not one of its files.
- **Changed:**
  - `posts/views_detail.py` `post_attachment_detail` (DELETE `/api/posts/<id>/attachments/<attachment_id>/`):
    - only the author may call it;
    - it refuses to remove the last file of a post with no text;
    - it deletes the row **and the file on disk**, notifies people who interacted with the post (`post_updated`), and answers 204.
  - `posts/urls.py`: the new route.
  - Frontend:
    - `use-posts-feed.ts`: `deleteAttachment()` with a confirmation;
    - `post-card.tsx`: in edit mode, each file has a "Remove" button;
    - `index.tsx`, `ProfileView.tsx`: pass the new props.
  - 5 new translation keys in en/fr/ar.
- **For the evaluator:** while editing a post, the author can remove one file. The file is deleted from storage too, not just hidden.
- **Test:** `posts/tests.py` `DeleteOneAttachmentTests` (4 tests: author OK, file gone from storage, other user 403, last file of an empty post refused).
- **Live:**
  - non-author → 403;
  - author → 204;
  - the removed file then → 404, and the other file still → 200.

### Fix 5 — Backend messages and emails in the user's language (`33bdfae`, follow-up `ac6482e`)

- **Problem:** the interface was translated, but API errors and emails were always in English, and a few were in French only.
- **Changed:**
  - `settings.py`: `LocaleMiddleware`, `LANGUAGES` (en, fr, ar) and `LOCALE_PATHS`.
  - About 20 files: every user-facing message is wrapped in `gettext`:
    - register, login, logout, email verification, password reset, 2FA, GDPR;
    - profile, posts, comments, friends, chat, notifications, search;
    - upload validation.
  - The rate-limit message comes from DRF and is translated too.
  - French-only messages in `profiles/serializers.py` and the post translate endpoint now have English source text plus translations.
  - `chat/consumers.py` `send_error()` translates WebSocket errors with the language cookie.
  - `users/views/emails.py`: subjects and bodies use `gettext`, so emails go out in the language of the request.
  - `backend/locale/fr` and `ar`: 87 translated messages each.
  - `backend/Dockerfile`: installs `gettext` and compiles the translations in the image.
  - `frontend/lib/i18n.tsx`: when the user picks a language, it also sets the `django_language` cookie, so the backend knows it.
- **Follow-up fix (`ac6482e`), found while writing this report:**
  1. The "same answer" messages of password reset and resend verification were translated once at import time, so they were always English. Now `gettext_lazy`.
  2. 14 long entries in the `.po` files had the translation written twice, so emails showed their text twice. The copies were removed, and the files were checked with `msgfmt` and re-normalized with `makemessages`.
- **For the evaluator:** pick French or Arabic in the interface and the server's errors, rate-limit messages, chat errors and emails come back in that language.
- **Tests:** `users/tests/test_session.py` `BackendLanguageTests` (7 tests):
  - one French error (cookie) and one Arabic error (login: "بيانات الدخول غير صحيحة");
  - Accept-Language, English default;
  - Arabic email subject, Arabic email body exactly once;
  - French "same answer" on both endpoints.
- **Live (fr and ar):**
  - register, login, upload, birth date, search, friends, 2FA and GDPR errors are translated;
  - the rate limit answers in French with `Retry-After`;
  - the chat WebSocket error is translated;
  - password reset and resend verification answers are translated.

### Fix 6 — Birth date limits (`3cdbefd`)

- **Problem:** a birth date in the future or in the year 1200 was accepted.
- **Changed:**
  - `profiles/serializers.py` `validate_date_of_birth`: refuses dates after today and before 1900-01-01.
  - `frontend/app/profile/edit/page.tsx`: the date input has `min="1900-01-01"` and `max` = today.
- **For the evaluator:** the date is checked in the browser and again on the server, so the API refuses bad dates even without the form.
- **Test:** `profiles/tests.py` `BirthDateValidationTests` (2 tests).
- **Live (fr):** 2999 → 400 with the French message; 1890 → 400; 1995-06-15 → 200.

### Fix 7 — Empty conversations after account deletion (`2f1be79`, S1)

- **Problem:** when both people in a chat deleted their accounts, an empty conversation stayed in the database with their old ids in its name.
- **Changed:** `backend/apps/users/views/gdpr.py` `delete_my_account`:
  - before deleting the user, it remembers their conversation ids;
  - after, it deletes those of them with no participant left.
- **For the evaluator:** deleting your account removes your chats once nobody else is in them. If the other person still has an account, they keep the history.
- **Test:** `users/tests/test_gdpr.py` `DeleteConversationsTests` (3 tests: kept while one member remains, deleted with the last member and its messages, other conversations untouched).
- **Live:** user A deletes → the conversation stays; user B deletes → it is gone.
- **Existing data:** one old empty conversation, `dm_3_4`, made before this fix by an earlier audit's test accounts, is still in the database. It was **not deleted**, because the rules forbid touching existing data. You can remove it from the admin if you want. Two empty conversations created by my own temp accounts in this session were removed.

### Fix 8 — Test leftovers removed (`c666461`, S1)

- **Problem:** the test page `/page1` and the test endpoint `/api/users/secret/` were still reachable.
- **Changed:**
  - deleted `frontend/app/page1/page.tsx` and `backend/apps/users/views/test_perm.py`;
  - removed the import and the `secret/` route from `backend/apps/users/urls.py`.

  Before deleting, I checked that nothing linked to or called them.
- **For the evaluator:** no test page or debug endpoint is left in the app.
- **Test:** the users suite and `manage.py check` pass; the type check passes.
- **Live:** `/api/users/secret/` → 404; `next build` lists 19 pages (no `/page1`).

### Fix 9 — Design system in the README (`8c27403`)

- **Changed:** new README section *Design System*:
  - 19 rows of reusable components, each with its file and purpose (`AuthCard`, `Field`, `SubmitButton`, `Notice`, `Avatar`, `PageLoading`, `EmptyNote`, `Nav`, `PostCard`, `NotificationBell`, ...);
  - the color palette from `app/globals.css` (8 `brand` tokens, with their uses);
  - the typography;
  - the 14 icons of `components/icons.tsx`.
- **For the evaluator:** every page uses these shared components and tokens. The README lists where each one lives.

### Fix 10 — README and docs tell the truth (`49abb8b`, `9c5f1a7`)

- **README:**
  - Removed:
    - the "Development prototype" note;
    - the links to `docs/SUBJECT_COMPLIANCE.md` and `docs/PROJECT_AUDIT.md`, which don't exist;
    - the "10 of 14 points" text.
  - Description and Features List now describe what really works.
  - Every module has its real status. The total is **18**, with the sum shown.
  - **Advanced chat is removed from the claimed modules**, with the reason: 2 of its bullets need a game. It stays in the Features List.
  - The false sentence "Django management commands run in the backend container" is fixed: `make makemigrations` runs in a temporary container that writes to `./backend`.
  - The schema table lists every table with field types, including `email_verified`, `intra_id`, `totp_secret`, `two_factor_enabled` and `totp_last_step`; no more "planned".
  - Only the 42 redirect was tested live; the README now says so.
- **`docs/database-schema.md`:** rewritten from the real models: a diagram, then each table with field types, relations, `on_delete`, constraints and indexes.
- **`docs/modules.md`:** marked as the historical start-of-project plan.
- **Placeholders left for the team** (search the README for `to fill in`):
  1. Team table: PO / PM role for S1, S2, S4 and S5 (4 places), and the sentence naming the PO and the PM.
  2. Individual Contributions: one line each for S1 to S5.
  3. AI usage: which parts of each student's work used AI.

  Nothing was invented for these.

---

## 3. Student 1 changes

Every change in `backend/apps/users`, in plain words. None of your frontend pages (login, register, verify, reset, settings/security) changed. They benefit from `frontend/lib/i18n.tsx` now setting the `django_language` cookie.

`views/gdpr.py`:
- The import of `gettext` was added.
- "Expected a JSON object", "Wrong password", "Type your username to confirm" and "Your account was deleted." are now translated.
- `delete_my_account`: one new line before `user.delete()` saves the ids of the user's conversations. One new line after `logout()` deletes those that have no participant left (fix 7).

`views/emails.py`:
- The 4 emails (confirm email, reset password, data exported, account deleted) have translated subjects.
- Their bodies are translated with `%(username)s` and `%(link)s` placeholders instead of f-strings, so the translations can move the name and the link.

`views/login.py`: "Expected a JSON object", "Invalid input", "Invalid credentials", "Please confirm your email before logging in…" and "Login successful" are translated.

`views/register.py`: "Expected a JSON object", "Username already exists", "Email already exists", "Username or email already exists" and "User registered successfully" are translated.

`views/two_factor.py`: "Invalid input", "Invalid code", "Login again", "Too many attempts. Login again" and "Login successful" are translated.

`views/password_reset.py`:
- "Please choose a new password.", "This link is invalid or expired." and "Password changed. You can log in now." are translated.
- `SAME_ANSWER` uses `gettext_lazy`, so it is translated for each request.

`views/verify_email.py`: `SAME_ANSWER` uses `gettext_lazy`.

`views/logout.py`: "Logged out successfully" is translated.

`views/me.py`: "Authentication required" is translated.

`views/csrf.py`: "CSRF cookie set" is translated.

`validators.py`: the 10 email, username and password errors are translated.

`permissions.py`: "You are not the owner." is translated.

`urls.py`: the import of `secret_view` and the `secret/` route were removed (fix 8).

`views/test_perm.py`: deleted (fix 8).

Tests:
- `tests/test_gdpr.py`: new class `DeleteConversationsTests` (3 tests).
- `tests/test_session.py`: `from django.test import TestCase` added, plus the new class `BackendLanguageTests` (7 tests).

---

## 4. Points

| # | Module | Type | Pts | Status now |
|---|---|---|---|---|
| 1 | Frameworks (Next.js + Django) | Major | 2 | Works |
| 2 | Real-time WebSockets | Major | 2 | Works |
| 3 | User interaction (chat, profile, friends) | Major | 2 | Works |
| 4 | Standard user management | Major | 2 | Works |
| 5 | ORM | Minor | 1 | Works |
| 6 | Notification system | Minor | 1 | **Now complete**: fix 2 |
| 7 | File upload and management | Minor | 1 | **Now complete**: fixes 3, 4 |
| 8 | Advanced search | Minor | 1 | **Now complete**: fix 1 |
| 9 | Custom design system | Minor | 1 | **Now documented**: fix 9 |
| 10 | OAuth 42 | Minor | 1 | Works (redirect tested; full sign-in needs a real 42 account; renew the secret before 2026-12-30) |
| 11 | 2FA | Minor | 1 | Works |
| 12 | Multiple languages | Minor | 1 | **Now complete on the backend too**: fix 5 |
| 13 | RTL (Arabic) | Minor | 1 | Works |
| 14 | GDPR | Minor | 1 | Works; fix 7 closes the last gap |
| — | Advanced chat | Minor | 0 | Not claimed: 2 bullets need a game |
| | **Total** | | **18** | 4 majors × 2 + 10 minors × 1 |

**18 ≥ 14 required**, so there are 4 points of margin. To reach **21**, the next modules are (not started, as asked):
- **Public API** (Web, major, +2): API keys stored hashed, rate limit, documentation, at least 5 endpoints with GET/POST/PUT/DELETE.
- **PWA** (Web, minor, +1): manifest, service worker, offline page, installable.

---

## 5. What could not be done or tested

- **Full 42 sign-in:** it needs a real 42 account in a browser. Only the redirect to `api.intra.42.fr` was checked. The secret expires on **2026-12-30**.
- **Real translated emails:** the tests check the email text in `mail.outbox`. No real email was sent during the language checks, so your inbox was not spammed.
- **The presence regression from upstream** (see section 1) was reported, not changed: it is S3's code.
- **Old empty conversation `dm_3_4`:** left in place, because existing data must not be touched.
- **README placeholders** (PO/PM, contributions, AI usage): only the team can fill them.

---

## 6. Commits (oldest first, all on `audit-fixes-2026-12-10`, not pushed)

| Hash | Message |
|---|---|
| `119c993` | fix(merge): resolve the conflict markers left by the merge of origin/main |
| `d09b6e5` | fix(search): give each result list its own page so page 2 works |
| `12024ff` | feat(notifications): notify chat messages, profile updates and blocks |
| `693280f` | fix(media): serve uploaded files only to logged-in users |
| `9b508f8` | feat(posts): let the author remove one attachment from a post |
| `33bdfae` | feat(i18n): answer backend messages in the user's language |
| `3cdbefd` | fix(profile): reject birth dates in the future or before 1900 |
| `2f1be79` | fix(gdpr): delete a conversation when its last participant deletes their account |
| `c666461` | chore(users): remove the /page1 test page and the /api/users/secret/ test endpoint |
| `8c27403` | docs(readme): add the design system section |
| `49abb8b` | docs: set real module statuses, drop advanced chat from claims, fix the schema |
| `ac6482e` | fix(i18n): translate the shared answers per request and stop doubling long translations |
| `9c5f1a7` | docs(readme): say that only the 42 redirect was tested live |
| *(this file)* | docs: add the small-fixes report |

To publish when you are ready: `git push origin audit-fixes-2026-12-10`.
