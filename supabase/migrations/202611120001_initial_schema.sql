create table if not exists public.categories (
    slug text primary key,
    title text not null,
    sub_menu jsonb not null default '[]'::jsonb,
    citation text not null default '',
    signature text not null default '',
    image_url text not null default '',
    repere_title text not null default '',
    repere_desc text not null default '',
    repere_links jsonb not null default '[]'::jsonb,
    sort_order integer not null default 0,
    updated_at timestamptz not null default now()
);

create table if not exists public.admin_users (
    user_id uuid primary key references auth.users (id) on delete cascade,
    created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select exists (
        select 1
        from public.admin_users
        where user_id = (select auth.uid())
    );
$$;

create table if not exists public.articles (
    slug text primary key check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
    category_key text not null references public.categories (slug) on update cascade,
    category text not null,
    type text not null,
    title text not null,
    deck text not null,
    image_url text not null,
    image_alt text not null default '',
    sections jsonb not null default '[]'::jsonb,
    is_published boolean not null default true,
    is_featured boolean not null default false,
    sort_order integer not null default 0,
    published_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists articles_category_order_idx
    on public.articles (category_key, sort_order, published_at desc)
    where is_published;
create index if not exists articles_featured_order_idx
    on public.articles (sort_order, published_at desc)
    where is_published and is_featured;

create table if not exists public.reader_preferences (
    user_id uuid primary key references auth.users (id) on delete cascade,
    theme text not null default 'light' check (theme in ('light', 'dark')),
    updated_at timestamptz not null default now()
);

create table if not exists public.saved_articles (
    user_id uuid not null references auth.users (id) on delete cascade,
    article_slug text not null references public.articles (slug) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (user_id, article_slug)
);

create index if not exists saved_articles_user_order_idx
    on public.saved_articles (user_id, created_at desc);

create table if not exists public.football_standings (
    competition_code text primary key
        check (competition_code in ('FL1', 'PL', 'BL1', 'SA', 'CL')),
    payload jsonb not null,
    fetched_at timestamptz not null default now()
);

alter table public.categories enable row level security;
alter table public.admin_users enable row level security;
alter table public.articles enable row level security;
alter table public.reader_preferences enable row level security;
alter table public.saved_articles enable row level security;
alter table public.football_standings enable row level security;

drop policy if exists "Categories are public" on public.categories;
create policy "Categories are public"
    on public.categories for select
    to anon, authenticated
    using (true);

drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories"
    on public.categories for all
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

drop policy if exists "Users can see their admin membership" on public.admin_users;
create policy "Users can see their admin membership"
    on public.admin_users for select
    to authenticated
    using (user_id = (select auth.uid()));

drop policy if exists "Published articles are public" on public.articles;
create policy "Published articles are public"
    on public.articles for select
    to anon, authenticated
    using (is_published or public.is_admin());

drop policy if exists "Admins manage articles" on public.articles;
create policy "Admins manage articles"
    on public.articles for all
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

drop policy if exists "Readers manage their preferences" on public.reader_preferences;
create policy "Readers manage their preferences"
    on public.reader_preferences for all
    to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

drop policy if exists "Readers manage their saved articles" on public.saved_articles;
create policy "Readers manage their saved articles"
    on public.saved_articles for all
    to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

drop policy if exists "Football standings are public" on public.football_standings;
create policy "Football standings are public"
    on public.football_standings for select
    to anon, authenticated
    using (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'article-images',
    'article-images',
    true,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Article images are public" on storage.objects;
create policy "Article images are public"
    on storage.objects for select
    to anon, authenticated
    using (bucket_id = 'article-images');

drop policy if exists "Admins upload article images" on storage.objects;
create policy "Admins upload article images"
    on storage.objects for insert
    to authenticated
    with check (bucket_id = 'article-images' and public.is_admin());

drop policy if exists "Admins update article images" on storage.objects;
create policy "Admins update article images"
    on storage.objects for update
    to authenticated
    using (bucket_id = 'article-images' and public.is_admin())
    with check (bucket_id = 'article-images' and public.is_admin());

drop policy if exists "Admins delete article images" on storage.objects;
create policy "Admins delete article images"
    on storage.objects for delete
    to authenticated
    using (bucket_id = 'article-images' and public.is_admin());

grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.articles to authenticated;
grant select on public.articles to anon;
grant select on public.admin_users to authenticated;
grant select, insert, update, delete on public.reader_preferences to authenticated;
grant select, insert, delete on public.saved_articles to authenticated;
grant select on public.football_standings to anon, authenticated;
