# Database schema

PostgreSQL, accessed only through the Django ORM. Migrations are in `backend/apps/<app>/migrations/`.

Every table has an automatic primary key `id` (bigint). "→" is a foreign key. `on_delete` says what happens to the row when the row it points to is deleted.

## Diagram

```mermaid
erDiagram
    User ||--o| Profile : "has"
    User ||--o{ Post : "writes"
    Post ||--o{ PostAttachment : "has files"
    User ||--o{ Like : "reacts"
    Post ||--o{ Like : "receives"
    User ||--o{ Comment : "writes"
    Post ||--o{ Comment : "receives"
    User ||--o{ Friendship : "sends (sender)"
    User ||--o{ Friendship : "receives (receiver)"
    User }o--o{ Conversation : "participants"
    Conversation ||--o{ Message : "contains"
    User ||--o{ Message : "sends"
    User ||--o{ ChatBlock : "blocks (blocker)"
    User ||--o{ ChatBlock : "is blocked (blocked)"
    User ||--o{ Notification : "receives (recipient)"
    User |o--o{ Notification : "causes (actor)"
    User ||--o{ ApiKey : "owns"
```

## Tables

### `users_user` — `User` (app `users`, extends Django's `AbstractUser`)

| Field | Type | Notes |
|---|---|---|
| `username` | varchar(150) | unique (from `AbstractUser`) |
| `email` | varchar(254) | unique |
| `password` | varchar(128) | salted PBKDF2-SHA256 hash, never the plain password |
| `first_name`, `last_name` | varchar(150) | from `AbstractUser`, may be empty |
| `is_active`, `is_staff`, `is_superuser` | bool | from `AbstractUser` |
| `date_joined`, `last_login` | datetime | from `AbstractUser` (`last_login` may be null) |
| `email_verified` | bool | default false; login needs a confirmed email |
| `bio` | text (max 250) | may be empty |
| `is_online` | bool | default false |
| `last_seen` | datetime | null allowed |
| `intra_id` | integer | unique, null allowed; the 42 user id for OAuth accounts |
| `totp_secret` | varchar(32) | 2FA secret, empty when 2FA is off |
| `two_factor_enabled` | bool | default false |
| `totp_last_step` | bigint | null allowed; last accepted 2FA time step, so a code cannot be reused |

Also linked to Django's `auth_group` and `auth_permission` tables (many-to-many, unused by the app).

### `profiles_profile` — `Profile`

| Field | Type | Notes |
|---|---|---|
| `user` | → `User`, one-to-one | `on_delete=CASCADE`, related name `profile` |
| `avatar` | image | `avatars/`, null allowed |
| `cover` | image | `covers/`, null allowed |
| `date_of_birth` | date | null allowed; the API refuses future dates and dates before 1900 |
| `location` | varchar(100) | may be empty |

### `posts_post` — `Post`

| Field | Type | Notes |
|---|---|---|
| `author` | → `User` | `on_delete=CASCADE`, related name `posts` |
| `content` | text | may be empty when the post has files |
| `created_at`, `updated_at` | datetime | set automatically |

### `posts_postattachment` — `PostAttachment`

| Field | Type | Notes |
|---|---|---|
| `post` | → `Post` | `on_delete=CASCADE`, related name `attachments` |
| `file` | file | `posts/<year>/<month>/<day>/` |
| `file_name` | varchar(255) | original name |
| `file_type` | varchar(100) | MIME type (JPEG, PNG, GIF, WebP or PDF) |
| `file_size` | positive integer | bytes, at most 5 MB |
| `created_at` | datetime | |

### `posts_like` — `Like`

| Field | Type | Notes |
|---|---|---|
| `user` | → `User` | `on_delete=CASCADE`, related name `likes` |
| `post` | → `Post` | `on_delete=CASCADE`, related name `likes` |
| `reaction` | varchar(10) | `liked`, `haha`, `sad` or `angry` |
| `created_at` | datetime | |

Constraint: one reaction per user and post (`unique_user_like_per_post`).

### `posts_comment` — `Comment`

| Field | Type | Notes |
|---|---|---|
| `user` | → `User` | `on_delete=CASCADE`, related name `comments` |
| `post` | → `Post` | `on_delete=CASCADE`, related name `comments` |
| `content` | text | 1 to 5000 characters |
| `created_at` | datetime | |

### `friends_friendship` — `Friendship`

| Field | Type | Notes |
|---|---|---|
| `sender` | → `User` | `on_delete=CASCADE`, related name `sent_friend_requests` |
| `receiver` | → `User` | `on_delete=CASCADE`, related name `received_friend_requests` |
| `status` | varchar(10) | `pending`, `accepted` or `rejected` |
| `created_at`, `updated_at` | datetime | |

Constraints: one request per direction (`friends_unique_request_direction`), no request to yourself (`friends_prevent_self_request`). Indexes on (`receiver`, `status`) and (`sender`, `status`).

### `chat_conversation` — `Conversation`

| Field | Type | Notes |
|---|---|---|
| `name` | varchar(255) | unique; `dm_<smaller id>_<bigger id>` for a direct chat |
| `participants` | many-to-many ↔ `User` | table `chat_conversation_participants`, related name `chat_conversations` |
| `explicitly_started` | bool | default false |
| `created_at` | datetime | |

When the last participant deletes their account, the conversation is deleted too.

### `chat_message` — `Message`

| Field | Type | Notes |
|---|---|---|
| `conversation` | → `Conversation` | `on_delete=CASCADE`, related name `messages` |
| `sender` | → `User` | `on_delete=CASCADE`, related name `chat_messages` |
| `content` | text | at most 2000 characters |
| `created_at` | datetime | messages are ordered by it |
| `read_at` | datetime | null until the receiver reads it (read receipts) |

### `chat_chatblock` — `ChatBlock`

| Field | Type | Notes |
|---|---|---|
| `blocker` | → `User` | `on_delete=CASCADE`, related name `chat_blocks_created` |
| `blocked` | → `User` | `on_delete=CASCADE`, related name `chat_blocks_received` |
| `created_at` | datetime | |

Constraints: one block per pair (`unique_chat_block`), no blocking yourself (`chat_block_cannot_block_self`).

### `notifications_notification` — `Notification`

| Field | Type | Notes |
|---|---|---|
| `recipient` | → `User` | `on_delete=CASCADE`, related name `notifications` |
| `actor` | → `User` | `on_delete=SET_NULL`, null allowed, related name `notifications_sent` |
| `event_type` | varchar(32) | 17 types: post created/updated/deleted, reaction added/changed/removed, comment created/deleted, friend request sent/accepted/declined/cancelled, friend removed, message received, profile updated, user blocked/unblocked |
| `message` | varchar(300) | English text; the frontend shows a translated text per `event_type` |
| `target_url` | varchar(500) | page to open, may be empty |
| `is_read` | bool | default false |
| `created_at` | datetime | |

Index on (`recipient`, `is_read`, `-created_at`).

### `public_api_apikey` — `ApiKey` (app `public_api`)

| Field | Type | Notes |
|---|---|---|
| `owner` | → `User` | `on_delete=CASCADE`, related name `api_keys` |
| `name` | varchar(50) | chosen by the user |
| `prefix` | varchar(16) | unique; public part of the key, used to find it |
| `key_hash` | varchar(64) | HMAC-SHA256 of the secret part; the key itself is never stored |
| `created_at` | datetime | |
| `last_used_at` | datetime | null until first use |
| `revoked_at` | datetime | null while the key is active |

## Not in PostgreSQL

- Sessions: Django's `django_session` table (session cookie).
- Online presence (which sockets are open) and open chat rooms: temporary Redis data. `User.is_online` and `last_seen` are saved in PostgreSQL.
- Rate-limit counters: Redis cache (database 1).
- Uploaded files: the `media_data` Docker volume; only their paths are in the tables above.
