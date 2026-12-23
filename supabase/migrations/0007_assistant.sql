create table conversations(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade, title text not null default 'New chat' check(length(title)<=120), updated_at timestamptz not null default now());
create table messages(id bigint generated always as identity primary key, conversation_id uuid not null references conversations on delete cascade, role text not null check(role in('user','assistant')), content text not null check(length(content)<=20000), label text, mode text, sources jsonb not null default '[]', created_at timestamptz not null default now());
create index on messages(conversation_id,created_at);
create table saved_answers(id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references auth.users on delete cascade, question text not null, answer text not null, label text, created_at timestamptz not null default now());
do $$ declare t text; begin foreach t in array array['conversations','messages','saved_answers'] loop
 execute format('alter table %I enable row level security', t);
 execute format('grant select,insert,update,delete on %I to authenticated', t);
end loop; end $$;
create policy own on conversations for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy own on saved_answers for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy own on messages for all to authenticated
 using (exists(select 1 from conversations c where c.id=conversation_id and c.user_id=auth.uid()))
 with check (exists(select 1 from conversations c where c.id=conversation_id and c.user_id=auth.uid()));
create function search_knowledge(q text, n int default 5) returns table(id bigint, title text, content text, url text) language sql stable as $$
 with t as (select to_tsquery('english', string_agg(w,' | ')) tq from (select distinct w from regexp_split_to_table(lower(q),'[^a-z0-9]+') w where length(w)>2 limit 12) x)
 select k.id,k.title,k.content,s.url from knowledge_chunks k join t on k.fts @@ t.tq left join sources s on s.id=k.source_id where k.verified order by ts_rank(k.fts,t.tq) desc limit least(n,10)
$$;
grant execute on function search_knowledge to authenticated;
