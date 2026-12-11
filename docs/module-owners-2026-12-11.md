# Connecta — who owns which module (2026-12-11)

**20 points claimed, 19 counted** (the subject counts at most 14 + 5 bonus). Owners come from `README.md`. The first name listed for a module is the lead; "+" means a helper.

## Modules and owners

| # | Module | Type | Pts | Lead | Helpers |
|---|---|---|---|---|---|
| 1 | Frameworks (Next.js + Django) | Major | 2 | All | — |
| 2 | Real-time WebSockets | Major | 2 | S3 | — |
| 3 | User interaction (chat, profile, friends) | Major | 2 | S3 (chat), S4 (profile, friends) | — |
| 4 | Standard user management | Major | 2 | S1 | — |
| 5 | ORM | Minor | 1 | S2 | S1 |
| 6 | Notification system | Minor | 1 | S5 | S3 |
| 7 | File upload and management | Minor | 1 | S2 | S4 |
| 8 | Advanced search | Minor | 1 | S5 | S2 |
| 9 | Custom design system | Minor | 1 | S2 | — |
| 10 | OAuth 2.0 with 42 | Minor | 1 | S1 | — |
| 11 | Two-factor authentication | Minor | 1 | S1 | — |
| 12 | Multiple languages | Minor | 1 | S4 | S1 |
| 13 | Right-to-left (Arabic) | Minor | 1 | S4 | — |
| 14 | GDPR | Minor | 1 | S1 | S4 |
| 15 | **Public API** | Major | 2 | **S1 (to confirm by the team)** | — |
| | **Total** | | **20** | | |

## Points led by each student

Module 1 is shared by all. Module 3 is counted as 1 point for S3 and 1 point for S4.

| Student | Login | Modules led | Points |
|---|---|---|---|
| S1 | mhamdali | User management (2), OAuth 42 (1), 2FA (1), GDPR (1), Public API (2) | **7** |
| S2 | maen-naj | ORM (1), File upload (1), Design system (1) | **3** |
| S3 | abkaram | WebSockets (2), User interaction: chat (1) | **3** |
| S4 | wikhamli | User interaction: profile and friends (1), Languages (1), RTL (1) | **3** |
| S5 | eerriyag | Notifications (1), Advanced search (1) | **2** |

## Who should take the Public API?

| Option | For | Against |
|---|---|---|
| **S1 (recommended)** | API keys, key authentication, rate limit and the `ApiKey` table are authentication and database work, S1's area. It was built on S1's branch and reuses S1's code (users, permissions, GDPR export), so S1 can explain it best. | S1 would lead 7 points, much more than the others. |
| S5 | Fewest points (2); already owns search, also an API-style feature. Gives a more even split. | Must learn the code before the evaluation. |
| S2 | Most endpoints are about posts, S2's area. | S2 already leads 3 modules. |

**The module is small to learn:** `backend/apps/public_api/` (about 360 lines without the tests), the Settings section `frontend/components/settings/DeveloperSection.tsx`, and `docs/public-api.md`.

## What the owner must be able to demo

1. Create a key in **Settings → Developer API keys**, and explain why it is shown only once (only its hash is stored).
2. Call the API: `curl -k -H "X-API-Key: cnk_..." https://localhost/api/public/v1/me/`.
3. Create, edit and delete a post with POST, PUT and DELETE.
4. Show the rate limit: request 61 in a minute gives **429** with `Retry-After`.
5. Revoke the key and show that the same call now gives **401**.
6. Show the documentation: `docs/public-api.md`, the Settings section, and `GET /api/public/v1/`.

## Decision

Team decision: Public API owner = **[S1 / S2 / S3 / S4 / S5: to fill in]**. Then update the owner in `README.md` (Modules table and Features List).
