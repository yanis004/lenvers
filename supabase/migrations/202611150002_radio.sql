-- Radio en direct : stations proposées dans le mini-lecteur du site.
-- Flux officiels publics ; l'administration peut en ajouter, masquer ou retirer.
create table if not exists public.radio_stations (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(name) between 1 and 80),
    stream_url text not null unique check (stream_url ~ '^https://'),
    website_url text check (website_url is null or website_url ~ '^https://'),
    is_active boolean not null default true,
    sort_order integer not null default 0,
    created_at timestamptz not null default now()
);

alter table public.radio_stations enable row level security;

drop policy if exists "Active radio stations are public" on public.radio_stations;
create policy "Active radio stations are public"
    on public.radio_stations for select
    to anon, authenticated
    using (is_active or public.is_admin());

drop policy if exists "Admins manage radio stations" on public.radio_stations;
create policy "Admins manage radio stations"
    on public.radio_stations for all
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

grant select on public.radio_stations to anon;
grant select, insert, update, delete on public.radio_stations to authenticated;

insert into public.radio_stations (name, stream_url, website_url, sort_order) values
    ('franceinfo', 'https://icecast.radiofrance.fr/franceinfo-midfi.mp3', 'https://www.radiofrance.fr/franceinfo', 0),
    ('France Inter', 'https://icecast.radiofrance.fr/franceinter-midfi.mp3', 'https://www.radiofrance.fr/franceinter', 1),
    ('France Culture', 'https://icecast.radiofrance.fr/franceculture-midfi.mp3', 'https://www.radiofrance.fr/franceculture', 2),
    ('FIP', 'https://icecast.radiofrance.fr/fip-midfi.mp3', 'https://www.radiofrance.fr/fip', 3),
    ('France Musique', 'https://icecast.radiofrance.fr/francemusique-midfi.mp3', 'https://www.radiofrance.fr/francemusique', 4),
    ('Mouv''', 'https://icecast.radiofrance.fr/mouv-midfi.mp3', 'https://www.radiofrance.fr/mouv', 5)
on conflict (stream_url) do nothing;
