-- Rédaction : signatures, mises à jour, publication programmée, sondage de la semaine, directs.
-- À exécuter dans Supabase (SQL Editor) après les migrations précédentes.

-- 1. Articles : auteur, date de dernière modification visible, publication programmée.
alter table public.articles add column if not exists author text
    check (author is null or char_length(author) between 1 and 80);
alter table public.articles add column if not exists edited_at timestamptz;
alter table public.articles add column if not exists scheduled_at timestamptz;

create index if not exists articles_scheduled_idx
    on public.articles (scheduled_at)
    where scheduled_at is not null and is_published = false;

-- 2. Sondage de la semaine : un seul sondage actif à la fois.
create table if not exists public.polls (
    id uuid primary key default gen_random_uuid(),
    question text not null check (char_length(question) between 5 and 200),
    options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 4),
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    closed_at timestamptz
);

create unique index if not exists polls_one_active on public.polls (is_active) where is_active;

-- Votes : un par personne et par sondage (empreinte anonyme calculée par le serveur, jamais l'adresse IP en clair).
create table if not exists public.poll_votes (
    id uuid primary key default gen_random_uuid(),
    poll_id uuid not null references public.polls (id) on delete cascade,
    option_index smallint not null check (option_index between 0 and 3),
    voter_hash text not null check (char_length(voter_hash) = 64),
    created_at timestamptz not null default now(),
    unique (poll_id, voter_hash)
);

alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;

drop policy if exists "Public reads polls" on public.polls;
create policy "Public reads polls" on public.polls for select using (true);

drop policy if exists "Admins manage polls" on public.polls;
create policy "Admins manage polls" on public.polls for all
    to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins read votes" on public.poll_votes;
create policy "Admins read votes" on public.poll_votes for select
    to authenticated using (public.is_admin());

revoke all on public.poll_votes from anon;
grant select on public.polls to anon, authenticated;
grant insert, update, delete on public.polls to authenticated;
grant select on public.poll_votes to authenticated;

-- 3. Directs : un événement suivi minute par minute (élections, match, manifestation…).
create table if not exists public.live_events (
    id uuid primary key default gen_random_uuid(),
    slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 90),
    title text not null check (char_length(title) between 3 and 160),
    description text check (description is null or char_length(description) <= 500),
    status text not null default 'live' check (status in ('live', 'ended')),
    created_at timestamptz not null default now(),
    ended_at timestamptz
);

create table if not exists public.live_posts (
    id uuid primary key default gen_random_uuid(),
    event_id uuid not null references public.live_events (id) on delete cascade,
    body text not null check (char_length(body) between 1 and 2000),
    is_important boolean not null default false,
    author text check (author is null or char_length(author) <= 80),
    created_at timestamptz not null default now()
);

create index if not exists live_posts_event_idx on public.live_posts (event_id, created_at desc);

alter table public.live_events enable row level security;
alter table public.live_posts enable row level security;

drop policy if exists "Public reads live events" on public.live_events;
create policy "Public reads live events" on public.live_events for select using (true);
drop policy if exists "Public reads live posts" on public.live_posts;
create policy "Public reads live posts" on public.live_posts for select using (true);

drop policy if exists "Admins manage live events" on public.live_events;
create policy "Admins manage live events" on public.live_events for all
    to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Admins manage live posts" on public.live_posts;
create policy "Admins manage live posts" on public.live_posts for all
    to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.live_events, public.live_posts to anon, authenticated;
grant insert, update, delete on public.live_events, public.live_posts to authenticated;

-- 4. Alerte info : stockée dans site_settings (clé « breaking_news »), lue par le serveur.
