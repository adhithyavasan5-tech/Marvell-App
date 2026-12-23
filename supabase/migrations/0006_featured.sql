create table featured_images(id bigint generated always as identity primary key, url text not null, caption text, movie_id bigint references movies on delete set null, sort int not null default 0);
alter table featured_images enable row level security;
grant select on featured_images to anon, authenticated;
grant insert,update,delete on featured_images to authenticated;
create policy public_read on featured_images for select using (true);
create policy admin_all on featured_images for all to authenticated using (is_admin()) with check (is_admin());
