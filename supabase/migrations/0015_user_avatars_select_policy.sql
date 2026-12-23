begin;

-- Signed URLs for private avatar objects require SELECT visibility. This
-- migration intentionally leaves the working INSERT/UPDATE/DELETE policies
-- untouched.
drop policy if exists "user-avatars owner select" on storage.objects;

create policy "user-avatars owner select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'user-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

notify pgrst, 'reload schema';

commit;
