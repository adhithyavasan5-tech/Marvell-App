alter table character_versions add strength text, add speed text, add durability text, add intelligence text, add combat_skills text, add strengths text, add weaknesses text, add teams text[];
insert into storage.buckets(id,name,public) values ('cutouts','cutouts',true) on conflict do nothing;
create policy cutout_admin on storage.objects for all to authenticated using (bucket_id='cutouts' and public.is_admin()) with check (bucket_id='cutouts' and public.is_admin());
