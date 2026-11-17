-- Vidéos téléversées par la rédaction (glisser-déposer dans l'administration).
-- Les fichiers vont directement du navigateur vers ce stockage public.
-- 50 Mo maximum : c'est la taille maximale d'un fichier sur le plan gratuit de Supabase.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'videos',
    'videos',
    true,
    52428800,
    array['video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Video files are public" on storage.objects;
create policy "Video files are public"
    on storage.objects for select
    to anon, authenticated
    using (bucket_id = 'videos');

drop policy if exists "Admins upload video files" on storage.objects;
create policy "Admins upload video files"
    on storage.objects for insert
    to authenticated
    with check (bucket_id = 'videos' and public.is_admin());

drop policy if exists "Admins delete video files" on storage.objects;
create policy "Admins delete video files"
    on storage.objects for delete
    to authenticated
    using (bucket_id = 'videos' and public.is_admin());
