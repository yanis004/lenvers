-- Notifications push : appareils des lecteurs qui ont accepté les alertes.
-- Les abonnements passent uniquement par le serveur (/api/push/subscribe, clé service) :
-- aucun accès public à la table.
create table if not exists public.push_subscriptions (
    id uuid primary key default gen_random_uuid(),
    endpoint text not null unique check (char_length(endpoint) between 20 and 1000 and endpoint like 'https://%'),
    p256dh text not null check (char_length(p256dh) between 20 and 200),
    auth text not null check (char_length(auth) between 8 and 100),
    user_agent text check (user_agent is null or char_length(user_agent) <= 300),
    created_at timestamptz not null default now(),
    last_success_at timestamptz
);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- Historique des alertes envoyées (évite d'envoyer deux fois la même par erreur).
create table if not exists public.push_notifications (
    id uuid primary key default gen_random_uuid(),
    article_slug text,
    title text not null check (char_length(title) <= 200),
    body text check (body is null or char_length(body) <= 400),
    url text not null,
    sent_count integer not null default 0,
    failed_count integer not null default 0,
    removed_count integer not null default 0,
    created_at timestamptz not null default now()
);

alter table public.push_notifications enable row level security;

drop policy if exists "Admins read push notifications" on public.push_notifications;
create policy "Admins read push notifications"
    on public.push_notifications for select
    to authenticated
    using (public.is_admin());

revoke all on public.push_notifications from anon;
grant select on public.push_notifications to authenticated;
