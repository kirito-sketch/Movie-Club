-- Avatars and group covers: public read under random paths (DECISIONS D24).
-- Writes only into a folder named after the uploader's own auth uid.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp']),
  ('group-covers', 'group-covers', true, 10 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "own folder insert" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('avatars', 'group-covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "own folder update" on storage.objects for update to authenticated
  using (
    bucket_id in ('avatars', 'group-covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "own folder delete" on storage.objects for delete to authenticated
  using (
    bucket_id in ('avatars', 'group-covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
