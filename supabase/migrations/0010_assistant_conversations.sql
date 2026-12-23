-- Create the missing assistant storage and its existing search/quota helpers.
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'New chat' check (length(title) <= 120),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (length(content) <= 20000),
  label text,
  mode text,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- The existing assistant also persists answers saved from the conversation UI.
create table if not exists public.saved_answers (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  question text not null,
  answer text not null,
  label text,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.saved_answers enable row level security;
alter table public.ai_usage enable row level security;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert, update, delete on public.messages to authenticated;
grant select, insert, update, delete on public.saved_answers to authenticated;

-- Replace any previous policies on these assistant-only tables so policies
-- cannot accidentally broaden access through permissive-policy OR behavior.
do $$
declare p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('conversations', 'messages', 'saved_answers')
  loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

create policy conversations_owner_all
  on public.conversations for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy messages_conversation_owner_all
  on public.messages for all to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );

create policy saved_answers_owner_all
  on public.saved_answers for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function public.take_ai_credit()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return false; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  if (select count(*) from public.ai_usage
      where user_id = auth.uid() and at > now() - interval '1 hour') >= 20 then
    return false;
  end if;
  insert into public.ai_usage(user_id) values (auth.uid());
  return true;
end;
$$;
grant execute on function public.take_ai_credit() to authenticated;

create or replace function public.search_knowledge(q text, n int default 5)
returns table(id bigint, title text, content text, url text)
language sql
stable
as $$
  with t as (
    select to_tsquery('english', string_agg(w, ' | ')) tq
    from (
      select distinct w
      from regexp_split_to_table(lower(q), '[^a-z0-9]+') w
      where length(w) > 2
      limit 12
    ) words
  )
  select k.id, k.title, k.content, s.url
  from public.knowledge_chunks k
  join t on k.fts @@ t.tq
  left join public.sources s on s.id = k.source_id
  where k.verified
  order by ts_rank(k.fts, t.tq) desc
  limit least(n, 10)
$$;
grant execute on function public.search_knowledge(text, integer) to authenticated;

notify pgrst, 'reload schema';
