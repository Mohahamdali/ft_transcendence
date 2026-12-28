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
    Comment ||--o{ Comment : "has replies"
    User ||--o{ CommentLike : "likes"
    Comment ||--o{ CommentLike : "receives"
    User ||--o{ SavedPost : "saves"
    Post ||--o{ SavedPost : "is saved in"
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
    User |o--o{ Conversation : "owns (group chat)"
    Conversation ||--o{ GroupRead : "read state"
    User ||--o{ GroupRead : "has read"
    User ||--o{ Call : "makes (caller)"
    User ||--o{ Call : "receives (callee)"
    Group ||--o{ Membership : "has members"
    User ||--o{ Membership : "belongs"
    Group |o--o{ Post : "contains"
    User ||--o{ Listing : "sells"
    Listing ||--o{ ListingImage : "has pictures"
    User ||--o| UserSettings : "has"
    User ||--o{ UserSession : "signs in"
    User ||--o{ RecoveryCode : "has"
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
| `group` | → `Group` | `on_delete=CASCADE`, null for a personal post |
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
| `parent` | → `Comment` | null for a top-level comment, `on_delete=CASCADE`, related name `replies`; threads are one level deep |
| `content` | text | 1 to 5000 characters |
| `created_at` | datetime | |

### `posts_commentlike` — `CommentLike`

| Field | Type | Notes |
|---|---|---|
| `user` | → `User` | `on_delete=CASCADE`, related name `comment_likes` |
| `comment` | → `Comment` | `on_delete=CASCADE`, related name `likes` |
| `created_at` | datetime | |

Constraint: one like per user and comment (`unique_user_like_per_comment`).

### `posts_savedpost` — `SavedPost`

| Field | Type | Notes |
|---|---|---|
| `user` | → `User` | `on_delete=CASCADE`, related name `saved_posts` |
| `post` | → `Post` | `on_delete=CASCADE`, related name `saves` |
| `created_at` | datetime | the Saved feed is ordered by it |

Constraint: a post is saved once per user (`unique_saved_post_per_user`).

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
| `name` | varchar(255) | unique; `dm_<smaller id>_<bigger id>` for a direct chat, `grp_<random>` for a group chat |
| `participants` | many-to-many ↔ `User` | table `chat_conversation_participants`, related name `chat_conversations` |
| `explicitly_started` | bool | default false |
| `is_group` | bool | default false |
| `title` | varchar(80) | group chats only |
| `owner` | → `User` | `on_delete=SET_NULL`, null allowed; manages the group chat |
| `created_at` | datetime | |

When the last participant deletes their account, the conversation is deleted too.

### `chat_message` — `Message`

| Field | Type | Notes |
|---|---|---|
| `conversation` | → `Conversation` | `on_delete=CASCADE`, related name `messages` |
| `sender` | → `User` | `on_delete=CASCADE`, related name `chat_messages` |
| `content` | text | at most 2000 characters, empty for a voice message |
| `audio` | file | voice recording under `chat/voice/`; only the participants can download it |
| `audio_duration` | smallint | seconds (1 to 300), null for a text message |
| `attachment` | file | photo, video or document under `chat/files/`; only the participants can download it |
| `attachment_name`, `attachment_size`, `attachment_kind` | varchar(180), int, varchar(5) | original name, bytes, and `image`, `video` or `file` |
| `reply_to` | → `Message` | `on_delete=SET_NULL`; always a message of the same conversation |
| `game` | → `Game` | `on_delete=CASCADE`; set on a game invitation |
| `deleted_at` | datetime | set when the sender unsends it; the text and files are erased |
| `created_at` | datetime | messages are ordered by it |
| `read_at` | datetime | null until the receiver reads it (direct chats; group chats use `GroupRead`) |

### `chat_messagereaction` — `MessageReaction`

| Field | Type | Notes |
|---|---|---|
| `message`, `user` | → `Message`, → `User` | `on_delete=CASCADE`; unique pair, so one reaction per person |
| `emoji` | varchar(8) | one of six emojis |

### `games_game` — `Game`

The primary key is a random UUID. The rules live in `backend/apps/games/rules.py`.

| Field | Type | Notes |
|---|---|---|
| `kind` | varchar(12) | `tictactoe`, `connect4` or `reversi` |
| `player1`, `player2` | → `User` | `on_delete=CASCADE`; `player1` sent the invitation and moves first |
| `status` | varchar(10) | `invited`, `active`, `finished`, `declined` or `cancelled` |
| `board` | varchar(64) | one character per cell: `.`, `1` or `2` |
| `turn`, `winner` | smallint | 1 or 2; `winner` is null for a draw or an unfinished game |
| `resigned` | bool | |
| `last_cell`, `winning_line`, `move_count` | smallint, json, smallint | |
| `created_at`, `updated_at` | datetime | |

### `chat_chatblock` — `ChatBlock`

| Field | Type | Notes |
|---|---|---|
| `blocker` | → `User` | `on_delete=CASCADE`, related name `chat_blocks_created` |
| `blocked` | → `User` | `on_delete=CASCADE`, related name `chat_blocks_received` |
| `created_at` | datetime | |

Constraints: one block per pair (`unique_chat_block`), no blocking yourself (`chat_block_cannot_block_self`).

### `chat_groupread` — `GroupRead`

| Field | Type | Notes |
|---|---|---|
| `conversation`, `user` | → `Conversation`, → `User` | `on_delete=CASCADE`; unique pair |
| `last_message_id` | bigint | last message this member has seen |

### `calls_call` — `Call`

The primary key is a random UUID. Sound and picture are never stored.

| Field | Type | Notes |
|---|---|---|
| `caller`, `callee` | → `User` | `on_delete=CASCADE` |
| `video` | bool | |
| `status` | varchar(10) | `ringing`, `active`, `ended`, `declined` or `missed` |
| `created_at`, `answered_at`, `ended_at` | datetime | the last two may be null |

### `groups_group` — `Group` and `groups_membership` — `Membership`

| Field | Type | Notes |
|---|---|---|
| `Group.name`, `description` | varchar(80), text (max 1000) | |
| `Group.cover` | image | `groups/`, may be empty |
| `Group.privacy` | varchar(10) | `public` or `private`; a private group cannot become public |
| `Membership.group`, `user` | → `Group`, → `User` | `on_delete=CASCADE`; unique pair |
| `Membership.role` | varchar(10) | `owner`, `admin`, `member`, or `pending` until approved |

### `marketplace_listing` — `Listing` and `marketplace_listingimage` — `ListingImage`

| Field | Type | Notes |
|---|---|---|
| `seller` | → `User` | `on_delete=CASCADE`, related name `listings` |
| `title`, `description`, `location` | varchar(100), text (max 3000), varchar(100) | |
| `price`, `currency` | decimal(10, 2), varchar(3) | `EUR`, `MAD` or `USD`; 0 means free |
| `category`, `condition` | varchar | fixed lists |
| `is_sold` | bool | index on (`is_sold`, `-created_at`) |
| `ListingImage.image` | image | `marketplace/`, up to 6; re-encoded on upload, which removes location data |

### `reels_reel` — `Reel`, with `ReelLike`, `ReelView` and `ReelComment` (app `reels`)

| Field | Type | Notes |
|---|---|---|
| `Reel.author` | → `User` | `on_delete=CASCADE`, related name `reels` |
| `Reel.video` | file | `reels/%Y/%m/`, random name; MP4 or WebM up to 50 MB, checked by content |
| `Reel.caption` | varchar(300) | may be empty |
| `ReelLike`, `ReelView` | → `Reel`, → `User` | `on_delete=CASCADE`; one row per person and reel |
| `ReelComment.content` | varchar(500) | `reel`, `user` with `on_delete=CASCADE` |

The 90-second limit is checked in the browser only.

### `users_usersettings`, `users_usersession`, `users_recoverycode`

| Field | Type | Notes |
|---|---|---|
| `UserSettings.message_privacy`, `call_privacy`, `details_privacy` | varchar(10) | `everyone`, `friends` or `nobody` |
| `UserSettings.show_online`, `login_alerts`, `notify_*` | bool | created on the first change; defaults apply until then |
| `UserSession.session_key` | varchar(40) | unique; never sent to the browser through the API |
| `UserSession.user_agent`, `ip_address`, `created_at`, `last_used` | | shown in Settings |
| `RecoveryCode.code_hash`, `used_at` | varchar(64), datetime | HMAC-SHA256; each code works once |

### `notifications_notification` — `Notification`

| Field | Type | Notes |
|---|---|---|
| `recipient` | → `User` | `on_delete=CASCADE`, related name `notifications` |
| `actor` | → `User` | `on_delete=SET_NULL`, null allowed, related name `notifications_sent` |
| `event_type` | varchar(32) | 26 types: post created/updated/deleted, reaction added/changed/removed, comment created/deleted/replied/liked, friend request sent/accepted/declined/cancelled, friend removed, message received, profile updated, user blocked/unblocked, call missed, group join requested/approved, added to a group chat, game invitation, reel liked/commented |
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
