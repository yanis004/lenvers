<p align="center">
  <img src="public/legacy/images/og-default.png" alt="L’envers — L’actualité qui retourne la tête" width="640">
</p>

<h1 align="center">L’envers</h1>

<p align="center">
  An independent French news site and a complete newsroom toolkit, built with Next.js and Supabase.
</p>

<p align="center">
  <a href="https://github.com/yanis004/lenvers/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/yanis004/lenvers/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://lenvers.netlify.app">Live site</a>
</p>

---

## About

**L’envers** (“the reverse side”, tagline *“L’actualité qui retourne la tête”*) is a French-language news publication covering politics, international affairs, society, economy, culture, the Lille region, sports and the planet.

The repository contains the whole product: the reader-facing site, a private admin where the editors write and publish, and the scheduled jobs that keep the site alive (scheduled publishing, newsletter, draft generation). It is designed to run on free tiers of Supabase and Netlify.

The public interface is in French. The code, comments and this documentation are meant to be readable by anyone; some source comments are still in French (see [Roadmap](#roadmap)).

## Features

**For readers**
- Front page with a lead story, rubric pages (politics, international, society, economy, culture, region, sports, planet) and article pages with share cards and SEO metadata rendered on the server.
- Live blogs (“Direct”) with timestamped updates and an “ended” state, plus breaking-news banners.
- Regional map of the cities cited in recent articles, and a “Sortir à Lille” events agenda.
- Football standings (football-data.org), stock quotes (Twelve Data), live radio stations, podcasts and video.
- Reader accounts with saved articles and preferences, reactions, polls, and a word-games page.
- Installable PWA with an offline page, web push notifications and a daily e-mail newsletter.
- Cookie consent and self-hosted fonts, built around the CNIL / GDPR requirements.

**For editors (admin)**
- Rich article editor with photos, videos, quotes, embeds and live-blog updates; drafts, scheduled publication and a “headline” option that pins an article to the top of the home page and of its rubric.
- Free-photo search (Wikimedia Commons, Openverse, optional Pexels) with credits.
- Draft generation from RSS sources with OpenAI. Generated articles are **always saved as drafts** and reviewed by a human before publication.
- Antenna tools: breaking alerts, live events, events agenda, polls, radio stations, podcast feeds, push notifications and newsletter management.

## Tech stack

| Area | Technology |
| --- | --- |
| Framework | [Next.js](https://nextjs.org) 16 (App Router) and React 19 |
| Data, auth, storage | [Supabase](https://supabase.com) (Postgres with Row Level Security, Auth, Storage) |
| Front end | Static HTML, CSS and vanilla JavaScript served from `public/legacy/` |
| Images | [sharp](https://sharp.pixelplumbing.com) for resized variants and share cards |
| Push | [web-push](https://github.com/web-push-libs/web-push) (VAPID) |
| Hosting | [Netlify](https://www.netlify.com) (CDN cache, scheduled functions); a `vercel.json` cron is also provided |
| CI | GitHub Actions |

External services are all optional except Supabase: OpenAI, Brevo, football-data.org, Twelve Data, Pexels.

## Architecture

```
app/                    Next.js routes
  api/                  Public JSON routes (site data, agenda, live, polls, radio…)
  api/admin/            Admin-only routes (articles, media, newsletter, push…)
  api/cron/             Scheduled-job endpoints, protected by CRON_SECRET
  admin/, adminlogin/   Admin shell and login (Supabase Auth)
lib/                    Server code: Supabase clients, article rules, news generation,
                        newsletter, push, SEO, cache purging
netlify/functions/      Scheduled functions that call the /api/cron/* routes
proxy.js                Request proxy (formerly “middleware”): admin access control and
                        server-side pre-filling of the home, rubric and article pages
public/legacy/          The reader-facing site: HTML, CSS and vanilla JS
public/sw.js            Service worker
supabase/migrations/    Versioned SQL schema (tables, RLS policies, storage buckets)
supabase/seed.sql       Initial categories and demo articles
scripts/                Repository tooling
```

How a page is served:

1. `/` redirects to `/legacy/index.html`.
2. `proxy.js` intercepts the home page, rubric pages and article pages and rewrites them to routes that inject the site data (and article meta tags) into the static HTML. Readers get content immediately and crawlers see real titles and descriptions.
3. Site data comes from `/api/site-data`, cached on the Netlify CDN under the `site-data` tag. Publishing from the admin purges that tag (`lib/purge-cache.js`).
4. The admin lives at `/admin` and requires a Supabase user listed in `public.admin_users`. Database policies enforce the same rule through `is_admin()`.

## Getting started

### Prerequisites

- Node.js 20.9 or later (Node 22 is used in CI, see `.nvmrc`)
- npm
- A free [Supabase](https://supabase.com) project

### 1. Install

```sh
git clone https://github.com/yanis004/lenvers.git
cd lenvers
npm ci
```

### 2. Configure Supabase

1. In the Supabase SQL Editor, run every file in [`supabase/migrations/`](supabase/migrations) **in filename order**. They create the tables, Row Level Security policies and storage buckets.
2. Run [`supabase/seed.sql`](supabase/seed.sql) to load the categories and demo articles.
3. In *Authentication*, create a user for yourself, then make it an admin:

   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'you@example.com';
   ```

### 3. Set environment variables

```sh
cp .env.example .env.local
```

Fill in at least the three Supabase values from *Project Settings → API*. Everything else in [`.env.example`](.env.example) is optional and enables one feature each.

| Variable | Needed for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Required.** Public Supabase connection |
| `SUPABASE_SERVICE_ROLE_KEY` | **Required.** Server-only; never expose it or prefix it with `NEXT_PUBLIC_` |
| `SITE_URL` | Canonical URLs when not hosted on Netlify |
| `CRON_SECRET` | Scheduled jobs and draft generation |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `ARTICLES_PER_RUN` | Automatic article drafts |
| `BREVO_API_KEY`, `NEWSLETTER_SENDER_EMAIL`, `NEWSLETTER_SENDER_NAME` | Newsletter |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web push |
| `FOOTBALL_DATA_API_KEY`, `TWELVE_DATA_API_KEY` | Football and markets widgets |
| `PEXELS_API_KEY` | More free-photo results |

`.env.local` is ignored by Git. If a key is ever exposed, revoke it and generate a new one.

### 4. Run

```sh
npm run dev
```

Open the address printed by Next.js. The admin is at `/adminlogin`.

### Useful commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run check` | Syntax-check the plain JavaScript that the build does not compile (`public/legacy`, service worker, Netlify functions) |
| `npm run supabase:seed:generate` | Regenerate `supabase/seed.sql` from the static data in `public/legacy/data.js` |

## Deployment

The project targets Netlify. Connect the repository, set the environment variables above, and apply the Supabase migrations before the first deploy. The scheduled functions in `netlify/functions/` run only on the published deploy:

| Function | Schedule | Purpose |
| --- | --- | --- |
| `publish-scheduled` | every 5 minutes | Publish articles whose scheduled time has come |
| `send-newsletter` | hourly | Ask the site to send the daily newsletter (it sends once a day, if enabled in the admin) |
| `generate-articles` | hourly | Start a batch of draft generation |

A `vercel.json` with a daily cron for draft generation is included for Vercel users; the other jobs are Netlify-specific for now.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first, and follow the [Code of Conduct](CODE_OF_CONDUCT.md). Security issues should be reported privately, see [SECURITY.md](SECURITY.md).

Good places to start are listed in the roadmap below.

> **Note for contributors using AI coding tools:** `AGENTS.md` warns that this Next.js version differs from older releases. Read the guides in `node_modules/next/dist/docs/` before changing Next.js code.

## Roadmap

The roadmap lists real gaps found in the repository today, not marketing features.

**Good first issues**
- Add Open Graph / README screenshots of the home page, an article, the live blog and the admin.
- Translate the remaining French code comments to English.
- Add more cities (with coordinates) to the regional map list in `public/legacy/carte.js`.
- Consolidate duplicated CSS rules in `public/legacy/style.css` (it is about 22,000 lines and some selectors are declared several times).

**Technical improvements**
- Add automated tests, starting with the pure functions in `lib/` (article validation, slug generation, agenda input cleaning, site-data mapping).
- Add ESLint, and consider type-checking with JSDoc or TypeScript.
- Move the Netlify scheduled jobs to a host-agnostic setup, so Vercel and self-hosted deployments get the same jobs.
- Split the large browser scripts (`data.js`, `admin.js`, `vitrine.js`) into smaller modules.

**Product**
- Internationalisation of the interface (it is French only today).
- Accessibility audit of the admin and of the reader interface.
