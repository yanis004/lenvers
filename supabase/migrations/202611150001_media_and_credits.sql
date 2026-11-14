-- 1. Crédit photo des articles (ex. image reprise de l'article d'origine).
alter table public.articles add column if not exists image_credit text
    check (image_credit is null or char_length(image_credit) <= 120);

-- 2. Podcasts et vidéos gérés depuis l'administration.
create table if not exists public.media_items (
    id uuid primary key default gen_random_uuid(),
    kind text not null check (kind in ('podcast', 'video')),
    title text not null check (char_length(title) between 1 and 160),
    description text not null default '' check (char_length(description) <= 600),
    -- Podcast : fichier audio (Supabase Storage ou lien direct HTTPS vers un MP3…).
    audio_url text check (audio_url is null or audio_url ~ '^https://'),
    -- Vidéo : lien YouTube ou Vimeo.
    video_url text check (video_url is null or video_url ~ '^https://'),
    duration_label text not null default '' check (char_length(duration_label) <= 20),
    is_published boolean not null default true,
    published_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    check ((kind = 'podcast' and audio_url is not null) or (kind = 'video' and video_url is not null))
);

create index if not exists media_items_published_idx
    on public.media_items (kind, published_at desc)
    where is_published;

alter table public.media_items enable row level security;

drop policy if exists "Published media are public" on public.media_items;
create policy "Published media are public"
    on public.media_items for select
    to anon, authenticated
    using (is_published or public.is_admin());

drop policy if exists "Admins manage media" on public.media_items;
create policy "Admins manage media"
    on public.media_items for all
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

grant select on public.media_items to anon;
grant select, insert, update, delete on public.media_items to authenticated;

-- 3. Stockage des fichiers audio des podcasts (50 Mo max, limite du plan gratuit Supabase).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'podcasts',
    'podcasts',
    true,
    52428800,
    array['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/webm']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Podcast files are public" on storage.objects;
create policy "Podcast files are public"
    on storage.objects for select
    to anon, authenticated
    using (bucket_id = 'podcasts');

drop policy if exists "Admins upload podcast files" on storage.objects;
create policy "Admins upload podcast files"
    on storage.objects for insert
    to authenticated
    with check (bucket_id = 'podcasts' and public.is_admin());

drop policy if exists "Admins delete podcast files" on storage.objects;
create policy "Admins delete podcast files"
    on storage.objects for delete
    to authenticated
    using (bucket_id = 'podcasts' and public.is_admin());

-- 4. Import automatique des épisodes depuis le flux RSS d'un podcast (Ausha, Acast…).
alter table public.media_items add column if not exists external_guid text;
alter table public.media_items add column if not exists image_url text
    check (image_url is null or image_url ~ '^https://');
-- Un épisode importé n'est créé qu'une seule fois (plusieurs NULL autorisés).
create unique index if not exists media_items_external_guid_key on public.media_items (external_guid);

create table if not exists public.podcast_feeds (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(name) between 1 and 120),
    feed_url text not null unique check (feed_url ~ '^https://'),
    is_active boolean not null default true,
    last_checked_at timestamptz,
    last_error text,
    created_at timestamptz not null default now()
);

alter table public.podcast_feeds enable row level security;

drop policy if exists "Admins manage podcast feeds" on public.podcast_feeds;
create policy "Admins manage podcast feeds"
    on public.podcast_feeds for all
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

grant select, insert, update, delete on public.podcast_feeds to authenticated;
