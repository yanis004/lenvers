-- Envoi de la newsletter : historique des lettres envoyées et réglages du site.
-- À exécuter après 202611160001_newsletter.sql.

-- 1. Historique : une ligne par envoi (automatique, manuel ou test).
create table if not exists public.newsletter_issues (
    id uuid primary key default gen_random_uuid(),
    issue_date date not null,
    kind text not null check (kind in ('auto', 'manual', 'test')),
    subject text not null check (char_length(subject) <= 200),
    article_count integer not null default 0,
    recipient_count integer not null default 0,
    status text not null check (status in ('sent', 'failed', 'skipped')),
    error text check (error is null or char_length(error) <= 500),
    created_at timestamptz not null default now()
);

-- Une seule lettre automatique envoyée par jour, même si la tâche planifiée se relance.
create unique index if not exists newsletter_issues_one_auto_per_day
    on public.newsletter_issues (issue_date)
    where kind = 'auto' and status = 'sent';

alter table public.newsletter_issues enable row level security;

drop policy if exists "Admins read newsletter issues" on public.newsletter_issues;
create policy "Admins read newsletter issues"
    on public.newsletter_issues for select
    to authenticated
    using (public.is_admin());

revoke all on public.newsletter_issues from anon;
grant select on public.newsletter_issues to authenticated;

-- 2. Réglages simples du site (clé → valeur JSON), modifiables par l'administration.
create table if not exists public.site_settings (
    key text primary key check (key ~ '^[a-z0-9_]{1,60}$'),
    value jsonb not null,
    updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

drop policy if exists "Admins manage settings" on public.site_settings;
create policy "Admins manage settings"
    on public.site_settings for all
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

revoke all on public.site_settings from anon;
grant select, insert, update on public.site_settings to authenticated;

-- Envoi automatique désactivé par défaut : on l'active depuis l'admin après un test.
insert into public.site_settings (key, value)
values ('newsletter_auto', 'false'::jsonb)
on conflict (key) do nothing;
