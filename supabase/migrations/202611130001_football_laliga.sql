-- Autorise LaLiga (PD) dans le cache des classements : la route
-- /api/football/[code] accepte ce code, mais la contrainte initiale l'excluait.
alter table public.football_standings
    drop constraint if exists football_standings_competition_code_check;

alter table public.football_standings
    add constraint football_standings_competition_code_check
    check (competition_code in ('FL1', 'PD', 'PL', 'BL1', 'SA', 'CL'));
