-- Keep the private Storage object path on the existing owner-protected profile.
alter table public.profiles
  add column if not exists avatar_path text;

-- Preserve profile images created by the earlier Auth-metadata-only uploader.
update public.profiles p
set avatar_path = nullif(u.raw_user_meta_data ->> 'avatar_path', '')
from auth.users u
where p.id = u.id
  and p.avatar_path is null
  and nullif(u.raw_user_meta_data ->> 'avatar_path', '') is not null;

comment on column public.profiles.avatar_path is
  'Private user-avatars Storage object path; visible and writable only to the profile owner.';
