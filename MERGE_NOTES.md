# Connecta merge: Friends + Profile

This archive is based on `ft_transcendence-main` and integrates the Friends and Profile features from the Wiam project.

## Integrated frontend
- `/friends`: incoming invitations, sent requests (including cancel), suggestions, and accepted friends.
- `/profile/me`: the logged-in user's profile.
- `/profile/[id]`: another user's profile with friend actions.
- `/profile/edit`: edit bio, location, date of birth, and upload an avatar.
- The new pages use the existing Connecta brand palette and the main project's navigation.

## Integrated backend
- `apps.friends` and `apps.profiles` have been added.
- API routes:
  - `/api/friends/`
  - `/api/profile/`
- Pillow is included for `ImageField` avatar uploads.
- Existing `users.User` already has the `bio` field required by the Profile serializer.

## First run
From the project root, configure `.env` using `.env.example`, then run:

```bash
docker compose up -d --build
docker compose exec backend python manage.py migrate
```

If the services were already running, rebuild after extracting this merged project:

```bash
docker compose down
docker compose up -d --build
docker compose exec backend python manage.py migrate
```

Then open `https://localhost` (accept the local development certificate if prompted).

## Notes
- The archive preserves the main project's posts, chat, authentication, Docker, and Connecta home page.
- A TypeScript production build could not be run in this workspace because `node_modules` is not installed; the Python files were syntax-checked.
