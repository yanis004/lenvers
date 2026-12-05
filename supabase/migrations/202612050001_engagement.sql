-- Engagement des lecteurs : alertes par rubrique et réactions aux articles.
-- À exécuter une fois dans Supabase (SQL Editor). Sans elle, le site fonctionne : les alertes générales
-- continuent, et les réactions restent masquées.

-- 1. Alertes par rubrique ------------------------------------------------------------------------
-- Rubriques suivies par chaque appareil abonné aux alertes (clés comme 'region', 'sports').
alter table public.push_subscriptions
    add column if not exists topics text[] not null default '{}'::text[];
create index if not exists push_subscriptions_topics_idx on public.push_subscriptions using gin (topics);

-- Date d'envoi de l'alerte « nouvel article » : une seule alerte par article, même s'il est republié.
alter table public.articles
    add column if not exists topic_push_at timestamptz;

-- 2. Réactions aux articles ----------------------------------------------------------------------
-- Compteurs anonymes (😮 👏 😡 🤔) : aucune donnée personnelle, aucun compte.
create table if not exists public.article_reactions (
    article_slug text not null references public.articles (slug) on update cascade on delete cascade,
    kind text not null check (kind in ('wow', 'bravo', 'colere', 'question')),
    count integer not null default 0 check (count >= 0),
    primary key (article_slug, kind)
);

alter table public.article_reactions enable row level security;

-- Lecture publique des compteurs ; aucune écriture directe (tout passe par la fonction ci-dessous).
drop policy if exists "Public reads reactions" on public.article_reactions;
create policy "Public reads reactions"
    on public.article_reactions for select
    to anon, authenticated
    using (true);
revoke insert, update, delete on public.article_reactions from anon, authenticated;
grant select on public.article_reactions to anon, authenticated;

-- +1 sur une réaction, et -1 sur l'ancienne si le lecteur change d'avis. Appelée par le serveur (clé service).
create or replace function public.react_to_article(p_slug text, p_kind text, p_previous text default null)
returns setof public.article_reactions
language plpgsql
security definer
set search_path = public
as $$
begin
    if p_kind is not null then
        insert into public.article_reactions (article_slug, kind, count)
        values (p_slug, p_kind, 1)
        on conflict (article_slug, kind) do update set count = public.article_reactions.count + 1;
    end if;
    if p_previous is not null and p_previous is distinct from p_kind then
        update public.article_reactions
        set count = greatest(count - 1, 0)
        where article_slug = p_slug and kind = p_previous;
    end if;
    return query select * from public.article_reactions where article_slug = p_slug;
end;
$$;

revoke all on function public.react_to_article(text, text, text) from public, anon, authenticated;
