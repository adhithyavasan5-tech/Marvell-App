alter table character_versions add main_story text;
create table character_images(id bigint generated always as identity primary key, version_id bigint not null references character_versions on delete cascade, url text not null, caption text, sort int not null default 0);
create index on character_images(version_id);
alter table character_images enable row level security;
grant select on character_images to anon, authenticated;
grant insert,update,delete on character_images to authenticated;
create policy public_read on character_images for select using (true);
create policy admin_all on character_images for all to authenticated using (is_admin()) with check (is_admin());
