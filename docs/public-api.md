# Connecta public API (v1)

The public API lets a user read and change their own Connecta data from a script, without the browser session.

- Base URL: `https://localhost:8443/api/public/v1/`
- Format: JSON in, JSON out.
- Machine-readable index of all endpoints: `GET /api/public/v1/` (no key needed).
- Code: `backend/apps/public_api/`. Tests: `backend/apps/public_api/tests.py`.

## 1. Get a key

1. Log in, open **Settings**, section **Developer API keys**.
2. Type a name (for example "my script") and click **Create a key**.
3. Copy the key now. It looks like `cnk_<12 characters>_<43 characters>` and **is shown only once**.

Each user can have up to 5 active keys and can create at most 10 keys per hour. **Revoke** stops a key immediately.

Keys can also be managed with the browser session (cookie + CSRF), like the rest of the site:

| Method | Path | What it does |
|---|---|---|
| GET | `/api/public/keys/` | List your keys: name, prefix, dates, active or not. Never the secret. |
| POST | `/api/public/keys/` | Body `{"name": "..."}` (1–50 characters). Answer 201 with the full `key`, once. |
| DELETE | `/api/public/keys/{id}/` | Revoke one of your keys. Answer 204. Another user's key gives 404. |

## 2. Security

- **The key is never stored.** The server keeps only an HMAC-SHA256 hash of its secret part, made with the project's `SECRET_KEY`, and compares hashes in constant time. A database leak does not reveal usable keys.
- Send the key in the **`X-API-Key`** header on every request. Cookies are not used by `/api/public/v1/`, so CSRF does not apply and a logged-in browser cannot be tricked into calling it.
- A missing, wrong or revoked key gives **401** with `WWW-Authenticate: X-API-Key`. A disabled user's key is refused too.
- Everything goes over HTTPS through Nginx.
- A key acts as its owner: you can only change your own posts and profile (403 otherwise).
- `last_used_at` shows when a key was last used, so a leaked key can be spotted and revoked.
- Keys appear in the GDPR data export (name, prefix, dates; never the secret) and are deleted with the account.

## 3. Rate limit

**60 requests per minute per key.** Request 61 gets **429 Too Many Requests** with a `Retry-After` header (seconds). Each key has its own counter. The index `GET /api/public/v1/` is limited per IP address.

## 4. Endpoints

| Method | Path | Body | Answer |
|---|---|---|---|
| GET | `/api/public/v1/posts/` | — | 200, paginated list, newest first: `count`, `next`, `previous`, `results`. Query: `page`, `author` (user id). |
| POST | `/api/public/v1/posts/` | `{"content": "text"}` | 201, the new post. 400 if the text is empty or longer than 5000 characters. Friends are notified. |
| GET | `/api/public/v1/posts/{id}/` | — | 200, one post. 404 if it does not exist. |
| PUT | `/api/public/v1/posts/{id}/` | `{"content": "text"}` | 200, the post with its new text. 403 if it isn't yours. People who reacted or commented are notified. |
| DELETE | `/api/public/v1/posts/{id}/` | — | 204. The post, its comments, reactions and files are deleted. 403 if it isn't yours. |
| GET | `/api/public/v1/me/` | — | 200, your profile: `username`, `bio`, `location`, `date_of_birth`, `avatar`, `cover`. |
| PUT | `/api/public/v1/me/` | any of `bio`, `location`, `date_of_birth` | 200, the updated profile. The same checks as the site apply (bio up to 250 characters, birth date between 1900 and today). Friends are notified. |
| GET | `/api/public/v1/friends/` | — | 200, `[{"id", "username", "is_online"}]`, sorted by name. |

Error messages follow the `django_language` cookie or the `Accept-Language` header (English, French, Arabic).

A post object:

```json
{
  "id": 12,
  "author": "alice",
  "author_avatar": null,
  "content": "hello from the API",
  "created_at": "2026-12-11T01:05:00.000000Z",
  "updated_at": "2026-12-11T01:05:00.000000Z",
  "attachments": [],
  "reaction_counts": {"liked": 0, "haha": 0, "sad": 0, "angry": 0},
  "my_reaction": null
}
```

`author` is the username, `my_reaction` is your own reaction or `null`. Attachment and avatar URLs point to `/media/...`, which needs a logged-in browser session (files are private).

## 5. Examples

`-k` accepts the development self-signed certificate.

```bash
KEY="cnk_..."
curl -k https://localhost:8443/api/public/v1/
curl -k -H "X-API-Key: $KEY" https://localhost:8443/api/public/v1/me/
curl -k -H "X-API-Key: $KEY" -H "Content-Type: application/json" \
     -X POST -d '{"content": "Posted from my script"}' https://localhost:8443/api/public/v1/posts/
curl -k -H "X-API-Key: $KEY" -H "Content-Type: application/json" \
     -X PUT -d '{"content": "Edited"}' https://localhost:8443/api/public/v1/posts/12/
curl -k -H "X-API-Key: $KEY" -X DELETE https://localhost:8443/api/public/v1/posts/12/
curl -k -H "X-API-Key: $KEY" -H "Content-Type: application/json" \
     -X PUT -d '{"bio": "Updated by a script"}' https://localhost:8443/api/public/v1/me/
curl -k -H "X-API-Key: $KEY" https://localhost:8443/api/public/v1/friends/
```
