create table teams(id bigint generated always as identity primary key, name text not null, universe_id bigint not null references universes, background text, leadership text, resources text, strengths text, weaknesses text, achievements text, unique(name,universe_id));
create table team_members(team_id bigint references teams on delete cascade, version_id bigint references character_versions on delete cascade, primary key(team_id,version_id));
do $$ declare t text; begin foreach t in array array['teams','team_members'] loop
 execute format('alter table %I enable row level security', t);
 execute format('grant select on %I to anon, authenticated', t);
 execute format('grant insert,update,delete on %I to authenticated', t);
 execute format('create policy public_read on %I for select using (true)', t);
 execute format('create policy admin_all on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
end loop; end $$;
create table ai_usage(user_id uuid not null, at timestamptz not null default now());
alter table ai_usage enable row level security;
create function take_ai_credit() returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then return false; end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
 if (select count(*) from public.ai_usage where user_id=auth.uid() and at>now()-interval '1 hour')>=20 then return false; end if;
 insert into public.ai_usage(user_id) values(auth.uid());
 return true;
end $$;
