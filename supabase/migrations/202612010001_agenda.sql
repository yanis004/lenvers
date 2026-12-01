-- « Sortir à Lille » : agenda des sorties (concerts, expos, spectacles…), saisi par la rédaction.
-- À exécuter une fois dans Supabase (SQL Editor).

create table if not exists public.agenda_events (
    id uuid primary key default gen_random_uuid(),
    title text not null check (char_length(title) between 3 and 140),
    category text not null default 'Sortie' check (category in ('Concert', 'Expo', 'Spectacle', 'Cinéma', 'Sport', 'Marché', 'Festival', 'Sortie')),
    starts_at timestamptz not null,
    ends_at timestamptz check (ends_at is null or ends_at >= starts_at),
    place text not null check (char_length(place) between 2 and 140),
    city text not null default 'Lille' check (char_length(city) between 2 and 80),
    description text check (description is null or char_length(description) <= 600),
    price text check (price is null or char_length(price) <= 60),
    url text check (url is null or url ~ '^https://'),
    image_url text check (image_url is null or image_url ~ '^https://'),
    is_published boolean not null default true,
    created_at timestamptz not null default now()
);

create index if not exists agenda_events_upcoming on public.agenda_events (starts_at) where is_published;

alter table public.agenda_events enable row level security;

drop policy if exists "Public reads published agenda" on public.agenda_events;
create policy "Public reads published agenda" on public.agenda_events for select
    using (is_published);

drop policy if exists "Admins manage agenda" on public.agenda_events;
create policy "Admins manage agenda" on public.agenda_events for all
    to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.agenda_events to anon, authenticated;
grant insert, update, delete on public.agenda_events to authenticated;
