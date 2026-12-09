# Contributing to L’envers

Thanks for your interest. This guide explains how to set the project up and what a good contribution looks like. Please also follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- For a bug or a small fix, open a pull request directly.
- For a new feature or a visible design change, open an issue first so the direction can be agreed before you spend time on it.
- Never include secrets, personal data or real subscriber e-mails in an issue or a pull request. Security problems go through [SECURITY.md](SECURITY.md), not public issues.

## Set up your environment

Follow “Getting started” in the [README](README.md): install with `npm ci`, run the Supabase migrations and seed on your own free Supabase project, copy `.env.example` to `.env.local`, then `npm run dev`.

Use a **separate Supabase project** for development, never the production one.

## How the code is organised

- `public/legacy/` is the reader-facing site: plain HTML, CSS and vanilla JavaScript, no bundler. Edit these files directly.
- `app/` and `lib/` are the Next.js routes and server code (plain JavaScript, no TypeScript).
- `supabase/migrations/` holds the SQL schema. Add a **new** migration file for any schema change, named `YYYYMMDDNNNN_description.sql`. Do not edit migrations that have already been applied.

This Next.js version has breaking changes compared with older releases. Read the relevant guide in `node_modules/next/dist/docs/` before changing Next.js code (see also `AGENTS.md`).

## Checks to run before opening a pull request

```sh
npm run check   # syntax of the browser scripts, service worker and Netlify functions
npm run build   # production build
```

Both run in CI on every pull request, together with `npm audit` for production dependencies.

If you change the static data in `public/legacy/data.js`, regenerate the seed with `npm run supabase:seed:generate` and commit the result.

There is no automated test suite yet (see the roadmap). Please describe in your pull request how you tested the change by hand, and for visual changes include before/after screenshots in light and dark mode and on a narrow mobile width.

## Code style

- Match the surrounding code: 4-space indentation, double quotes, semicolons.
- Keep changes focused. A bug fix does not need surrounding refactoring.
- Prefer short comments that explain *why*, not *what*. New comments may be written in English; many existing ones are in French.
- Keep the editorial identity (colours, typography, tone) unless the issue is specifically about design.
- Reader-facing text stays in French. Use proper French typography (non-breaking spaces before `:`, `;`, `?`, `!`, typographic apostrophes).
- Do not add a dependency for something a few lines of code can do. If you must, explain why in the pull request.

## Commits and pull requests

- Write commit messages in the imperative mood, with a short subject line. English or French is fine.
- Fill in the pull request template: what changed, why, and how you tested it.
- Keep pull requests small enough to review in one sitting.

## Reporting bugs and requesting features

Use the issue templates. A good bug report says what you did, what you expected, what happened, and in which browser and device.
