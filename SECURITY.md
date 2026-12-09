# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Report it privately by either of these means:

- GitHub’s “Report a vulnerability” button on the repository’s **Security** tab (private vulnerability reporting), or
- an e-mail to **lenvers.redaction@gmail.com** with “Security” in the subject.

Include what you found, the steps to reproduce it, and the impact you expect. Please do not access or modify data that is not yours, and do not run denial-of-service tests against the live site.

You can expect an acknowledgement within a few days. This is a small project, so there is no formal service-level agreement, but confirmed vulnerabilities are fixed as a priority.

## Scope

In scope: the code in this repository and the site it powers (<https://lenvers.netlify.app>), including the admin, the `/api/*` routes and the Supabase Row Level Security policies in `supabase/migrations/`.

Out of scope: vulnerabilities in third-party services (Supabase, Netlify, Brevo, OpenAI…) that should be reported to those vendors.

## Supported versions

Only the latest commit on the `main` branch is supported.

## Notes for people running their own instance

- `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `VAPID_PRIVATE_KEY`, `OPENAI_API_KEY` and `BREVO_API_KEY` are secrets. Keep them in `.env.local` (ignored by Git) or in your host’s environment settings, never in the repository.
- The service-role key bypasses Row Level Security and must stay on the server. Never prefix it with `NEXT_PUBLIC_`.
- If a secret may have been exposed, revoke it at its provider and generate a new one immediately.
- Admin access is granted only to users listed in `public.admin_users`. Keep that list short.
