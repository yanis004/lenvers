-- Newsletter « La lettre du matin » : inscriptions des lecteurs.
-- Les inscriptions passent uniquement par le serveur (/api/newsletter, clé service) :
-- aucun accès public à la table, la liste n'est lisible que par l'administration.
create table if not exists public.newsletter_subscribers (
    id uuid primary key default gen_random_uuid(),
    email text not null unique
        check (char_length(email) between 6 and 254 and email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    status text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
    unsubscribe_token uuid not null unique default gen_random_uuid(),
    source text check (source is null or char_length(source) <= 60),
    created_at timestamptz not null default now(),
    unsubscribed_at timestamptz
);

alter table public.newsletter_subscribers enable row level security;

drop policy if exists "Admins read subscribers" on public.newsletter_subscribers;
create policy "Admins read subscribers"
    on public.newsletter_subscribers for select
    to authenticated
    using (public.is_admin());

drop policy if exists "Admins delete subscribers" on public.newsletter_subscribers;
create policy "Admins delete subscribers"
    on public.newsletter_subscribers for delete
    to authenticated
    using (public.is_admin());

revoke all on public.newsletter_subscribers from anon;
grant select, delete on public.newsletter_subscribers to authenticated;
