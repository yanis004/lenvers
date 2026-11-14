-- Génération automatique d'articles à partir de flux d'actualité (RSS/Atom).
-- Les articles générés arrivent en brouillon (is_published = false) et
-- doivent être relus puis publiés depuis l'administration.

-- Origine d'un article généré, affichée aux lecteurs une fois publié.
alter table public.articles add column if not exists source_url text;
alter table public.articles add column if not exists source_name text;
alter table public.articles add column if not exists generated_by text;

-- Flux d'actualité suivis, chacun rattaché à une rubrique.
create table if not exists public.news_sources (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(name) between 1 and 120),
    feed_url text not null unique check (feed_url ~ '^https://'),
    category_key text not null references public.categories (slug) on update cascade on delete cascade,
    is_active boolean not null default true,
    last_checked_at timestamptz,
    last_error text,
    created_at timestamptz not null default now()
);

-- Chaque actualité vue n'est traitée qu'une seule fois (clé unique).
create table if not exists public.news_items (
    id bigint generated always as identity primary key,
    source_id uuid references public.news_sources (id) on delete set null,
    item_key text not null unique,
    link text,
    title text,
    status text not null default 'pending'
        check (status in ('pending', 'generated', 'skipped', 'failed')),
    article_slug text references public.articles (slug) on update cascade on delete set null,
    error text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists news_items_created_idx on public.news_items (created_at desc);

alter table public.news_sources enable row level security;
alter table public.news_items enable row level security;

drop policy if exists "Admins manage news sources" on public.news_sources;
create policy "Admins manage news sources"
    on public.news_sources for all
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

drop policy if exists "Admins read news items" on public.news_items;
create policy "Admins read news items"
    on public.news_items for select
    to authenticated
    using (public.is_admin());

grant select, insert, update, delete on public.news_sources to authenticated;
grant select on public.news_items to authenticated;
