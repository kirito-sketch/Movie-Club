-- Phase 4: Discussion (PRD 7.12, 8.9 to 8.14, 9.4 to 9.6; PLAN 3.2).
-- Takes and their 5-step slider, replies two levels deep with attachments and reactions,
-- the "changed my mind" credit, and Making Of links. Everything carries group_id; who can
-- read what is decided here by RLS, through the discussion gate:
--   member, has watched the film, and (has their own rating or the week has revealed).

-- Tables ----------------------------------------------------------------------------------------

create table public.takes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  at_seconds integer check (at_seconds >= 0),
  is_callout_answer boolean not null default false,
  pinned_at timestamptz,
  hidden_at timestamptz,
  deleted_at timestamptz,
  edited_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check (deleted_at is not null or char_length(body) between 1 and 200)
);
create index takes_week_idx on public.takes (week_id, created_at desc);

create table public.take_responses (
  take_id uuid not null references public.takes (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  step smallint not null check (step between -2 and 2),
  reason text check (char_length(reason) <= 140),
  updated_at timestamptz not null default now(),
  primary key (take_id, profile_id),
  check (step <> 0 or reason is null)
);
create index take_responses_week_idx on public.take_responses (week_id);

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  take_id uuid not null references public.takes (id) on delete cascade,
  parent_id uuid references public.replies (id) on delete cascade,
  quoted_reply_id uuid references public.replies (id) on delete set null,
  depth smallint not null check (depth between 0 and 2),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  mentions uuid[] not null default '{}',
  at_seconds integer check (at_seconds >= 0),
  edited_at timestamptz,
  hidden_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check (deleted_at is not null or char_length(body) between 1 and 2000),
  check ((depth = 0) = (parent_id is null))
);
create index replies_take_idx on public.replies (take_id, created_at);
create index replies_week_idx on public.replies (week_id);

-- A person (from the credits), another film, a link or an uploaded image (8.13).
-- The timestamp attachment is the post's own at_seconds.
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  take_id uuid references public.takes (id) on delete cascade,
  reply_id uuid references public.replies (id) on delete cascade,
  kind text not null check (kind in ('person', 'film', 'link', 'image')),
  payload jsonb not null check (pg_column_size(payload) <= 2048),
  position smallint not null default 0,
  check ((take_id is null) <> (reply_id is null))
);
create index attachments_take_idx on public.attachments (take_id);
create index attachments_reply_idx on public.attachments (reply_id);

create table public.reactions (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('take', 'reply')),
  target_id uuid not null,
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  emoji text not null check (emoji in ('👍', '😂', '😮', '🔥', '❤️', '🍿')),
  created_at timestamptz not null default now(),
  primary key (profile_id, target_type, target_id)
);
create index reactions_week_idx on public.reactions (week_id);

-- "Changed my mind" (8.12): a mind change credited to a take or a reply; one point each.
create table public.persuasion_credits (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  mind_change_id uuid not null unique references public.mind_changes (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  credited_profile_id uuid not null references public.profiles (id) on delete cascade,
  take_id uuid references public.takes (id) on delete cascade,
  reply_id uuid references public.replies (id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((take_id is null) <> (reply_id is null))
);
create index persuasion_credits_week_idx on public.persuasion_credits (week_id);

alter table public.callouts add column answered_take_id uuid references public.takes (id) on delete set null;

-- Making Of links (8.14, 9.5).
create table public.links (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  url text not null check (char_length(url) <= 2000 and url ~* '^https?://'),
  normalized_url text not null,
  tag text not null check (tag in ('interview', 'bts', 'article', 'trivia', 'theory', 'review', 'clip', 'podcast', 'essay')),
  note text check (char_length(note) <= 140),
  contains_spoilers boolean not null default true,
  preview jsonb not null default '{}' check (pg_column_size(preview) <= 4096),
  shared_by uuid not null references public.profiles (id) on delete cascade,
  pinned_at timestamptz,
  hidden_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (group_id, title_id, normalized_url)
);

create table public.link_sharers (
  link_id uuid not null references public.links (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (link_id, profile_id)
);

create table public.link_likes (
  link_id uuid not null references public.links (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  primary key (link_id, profile_id)
);

-- Helpers -----------------------------------------------------------------------------------------

-- The discussion gate (PLAN 3.3): member, watched, and own rating or the week revealed.
create function private.can_discuss(p_week uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.weeks w
    where w.id = p_week
      and w.winner_title_id is not null
      and w.status in ('watching', 'revealed')
      and private.is_member(w.group_id)
      and private.has_watched(w.winner_title_id)
      and (
        w.status = 'revealed'
        or exists (
          select 1 from public.ratings r
          where r.profile_id = private.current_profile_id() and r.title_id = w.winner_title_id
        )
      )
  );
$$;

-- Hidden posts: only their author and admins still see them (moderation, Phase 5).
create function private.can_see_post(p_group uuid, p_author uuid, p_hidden timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_hidden is null or p_author = private.current_profile_id() or private.is_admin(p_group);
$$;

create function private.link_visible(p_link uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.links l
    where l.id = p_link
      and private.is_member(l.group_id)
      and l.deleted_at is null
      and (not l.contains_spoilers or l.shared_by = private.current_profile_id() or private.has_watched(l.title_id))
      and private.can_see_post(l.group_id, l.shared_by, l.hidden_at)
  );
$$;

-- The same URL twice is one card (8.14): lower-case host, no www, no tracking parameters,
-- no fragment, no trailing slash; YouTube short and Shorts links become watch?v= links.
create function private.normalize_url(p_url text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  m text[];
  v_scheme text;
  v_host text;
  v_path text;
  v_query text;
  v_keep text[] := '{}';
  v_param text;
begin
  m := regexp_match(btrim(p_url), '^(https?)://([^/?#]+)([^?#]*)(\?[^#]*)?', 'i');
  if m is null then
    return null;
  end if;
  v_scheme := 'https';
  v_host := regexp_replace(lower(m[2]), '^(www\.|m\.)', '');
  v_host := regexp_replace(v_host, ':(80|443)$', '');
  v_path := coalesce(nullif(regexp_replace(m[3], '/+$', ''), ''), '');
  v_query := coalesce(substr(m[4], 2), '');

  if v_host = 'youtu.be' and v_path ~ '^/[A-Za-z0-9_-]+' then
    return 'https://youtube.com/watch?v=' || substring(v_path from '^/([A-Za-z0-9_-]+)');
  end if;
  if v_host = 'youtube.com' and v_path ~ '^/(shorts|embed|live)/[A-Za-z0-9_-]+' then
    return 'https://youtube.com/watch?v=' || substring(v_path from '^/(?:shorts|embed|live)/([A-Za-z0-9_-]+)');
  end if;
  if v_host = 'youtube.com' and v_path = '/watch' then
    v_param := substring(v_query from '(?:^|&)v=([A-Za-z0-9_-]+)');
    if v_param is not null then
      return 'https://youtube.com/watch?v=' || v_param;
    end if;
  end if;

  if v_query <> '' then
    foreach v_param in array string_to_array(v_query, '&') loop
      if v_param <> '' and lower(split_part(v_param, '=', 1)) !~
         '^(utm_.*|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igsh|igshid|si|feature|ref|ref_src|ref_url|share|s|t|_hsenc|_hsmi|yclid|spm)$' then
        v_keep := v_keep || v_param;
      end if;
    end loop;
  end if;
  return v_scheme || '://' || v_host || v_path
    || case when cardinality(v_keep) > 0 then '?' || array_to_string((select array_agg(x order by x) from unnest(v_keep) x), '&') else '' end;
end;
$$;

-- How evenly the group is split between agree and disagree (8.9): 1 is 50/50, 0 is one-sided.
-- Needs at least 3 responses (unsure counts towards the 3, not towards either side).
create function private.split_score(p_agree integer, p_disagree integer, p_total integer)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when p_total < 3 or p_agree + p_disagree = 0 then null
    else round(1 - abs(p_agree - p_disagree)::numeric / (p_agree + p_disagree), 3)
  end;
$$;

-- Only these helpers: the engine functions stay revoked from members (Phase 3).
grant execute on function private.can_discuss(uuid), private.can_see_post(uuid, uuid, timestamptz),
  private.link_visible(uuid), private.normalize_url(text), private.split_score(integer, integer, integer)
  to authenticated, service_role;

-- RLS -------------------------------------------------------------------------------------------

alter table public.takes enable row level security;
alter table public.take_responses enable row level security;
alter table public.replies enable row level security;
alter table public.attachments enable row level security;
alter table public.reactions enable row level security;
alter table public.persuasion_credits enable row level security;
alter table public.links enable row level security;
alter table public.link_sharers enable row level security;
alter table public.link_likes enable row level security;

create policy takes_select on public.takes for select to authenticated
  using (private.can_discuss(week_id) and private.can_see_post(group_id, author_id, hidden_at));
create policy take_responses_select on public.take_responses for select to authenticated
  using (private.can_discuss(week_id));
create policy replies_select on public.replies for select to authenticated
  using (private.can_discuss(week_id) and private.can_see_post(group_id, author_id, hidden_at));
create policy attachments_select on public.attachments for select to authenticated
  using (private.can_discuss(week_id));
create policy reactions_select on public.reactions for select to authenticated
  using (private.can_discuss(week_id));
create policy persuasion_credits_select on public.persuasion_credits for select to authenticated
  using (private.can_discuss(week_id));
create policy links_select on public.links for select to authenticated
  using (private.link_visible(id));
create policy link_sharers_select on public.link_sharers for select to authenticated
  using (private.link_visible(link_id));
create policy link_likes_select on public.link_likes for select to authenticated
  using (private.link_visible(link_id));

revoke all on public.takes, public.take_responses, public.replies, public.attachments, public.reactions,
  public.persuasion_credits, public.links, public.link_sharers, public.link_likes from anon;
revoke insert, update, delete on public.takes, public.take_responses, public.replies, public.attachments,
  public.reactions, public.persuasion_credits, public.links, public.link_sharers, public.link_likes from authenticated;
grant select on public.takes, public.take_responses, public.replies, public.attachments, public.reactions,
  public.persuasion_credits, public.links, public.link_sharers, public.link_likes to authenticated;

-- Live updates (9.6 step 4): Realtime applies the select policies above to each subscriber.
alter publication supabase_realtime add table public.takes, public.take_responses, public.replies,
  public.reactions, public.persuasion_credits, public.links, public.link_likes, public.link_sharers;

-- Images in replies: private bucket, folder per group then uploader; signed URLs to read.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reply-images', 'reply-images', false, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "reply images read" on storage.objects for select to authenticated
  using (bucket_id = 'reply-images' and private.is_member(((storage.foldername(name))[1])::uuid));
create policy "reply images insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'reply-images'
    and private.is_member(((storage.foldername(name))[1])::uuid)
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

-- RPCs ------------------------------------------------------------------------------------------

create function private.discuss_week(p_week uuid)
returns public.weeks
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks;
begin
  select * into w from public.weeks where id = p_week;
  if not found or not private.is_member(w.group_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.can_discuss(p_week) then
    raise exception 'not_yet' using errcode = '42501';
  end if;
  return w;
end;
$$;

create function private.check_at_seconds(p_title uuid, p_at integer)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_runtime smallint;
begin
  if p_at is null then
    return;
  end if;
  select runtime into v_runtime from public.titles where id = p_title;
  if p_at < 0 or (v_runtime is not null and v_runtime > 0 and p_at > v_runtime * 60) then
    raise exception 'bad_timestamp' using errcode = '22023';
  end if;
end;
$$;

-- Attachments arrive as [{kind, ...payload}], at most 4 per post.
create function private.add_attachments(p_group uuid, p_week uuid, p_take uuid, p_reply uuid, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_i integer := 0;
  v_kind text;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return;
  end if;
  if jsonb_array_length(p_items) > 4 then
    raise exception 'too_many_attachments' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_kind := v_item ->> 'kind';
    if v_kind = 'link' and coalesce(v_item ->> 'url', '') !~* '^https?://' then
      raise exception 'bad_attachment' using errcode = '22023';
    elsif v_kind = 'image' and coalesce(v_item ->> 'path', '') not like p_group::text || '/' || auth.uid()::text || '/%' then
      raise exception 'bad_attachment' using errcode = '22023';
    elsif v_kind in ('person', 'film') and coalesce(v_item ->> 'name', v_item ->> 'title', '') = '' then
      raise exception 'bad_attachment' using errcode = '22023';
    elsif v_kind is null or v_kind not in ('person', 'film', 'link', 'image') then
      raise exception 'bad_attachment' using errcode = '22023';
    end if;
    insert into public.attachments (group_id, week_id, take_id, reply_id, kind, payload, position)
    values (p_group, p_week, p_take, p_reply, v_kind, v_item - 'kind', v_i);
    v_i := v_i + 1;
  end loop;
end;
$$;

-- Post a take (8.9, 9.6). With p_callout, it answers this member's call-out (8.11).
create function public.post_take(
  p_week uuid,
  p_body text,
  p_at_seconds integer default null,
  p_attachments jsonb default '[]'::jsonb,
  p_callout boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  w public.weeks := private.discuss_week(p_week);
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if char_length(v_body) = 0 then
    raise exception 'empty' using errcode = '22023';
  end if;
  if char_length(v_body) > 200 then
    raise exception 'take_too_long' using errcode = '22023';
  end if;
  perform private.check_at_seconds(w.winner_title_id, p_at_seconds);
  if (select count(*) from public.takes
      where author_id = v_me and group_id = w.group_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'slow_down' using errcode = '22023';
  end if;
  if p_callout and not exists (
    select 1 from public.callouts where week_id = p_week and profile_id = v_me and answered_take_id is null
  ) then
    raise exception 'no_callout' using errcode = '22023';
  end if;

  insert into public.takes (group_id, week_id, title_id, author_id, body, at_seconds, is_callout_answer)
  values (w.group_id, p_week, w.winner_title_id, v_me, v_body, p_at_seconds, p_callout)
  returning id into v_id;
  perform private.add_attachments(w.group_id, p_week, v_id, null, p_attachments);
  if p_callout then
    update public.callouts set answered_take_id = v_id where week_id = p_week and profile_id = v_me;
  end if;
  return v_id;
end;
$$;

-- Edit a take while nobody has answered it; it locks after the first response (8.9).
create function public.edit_take(p_take uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.takes;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into t from public.takes where id = p_take for update;
  if not found or t.author_id <> private.current_profile_id() or t.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.discuss_week(t.week_id);
  if exists (select 1 from public.take_responses where take_id = p_take)
     or exists (select 1 from public.replies where take_id = p_take) then
    raise exception 'locked' using errcode = '22023';
  end if;
  if char_length(v_body) = 0 or char_length(v_body) > 200 then
    raise exception 'take_too_long' using errcode = '22023';
  end if;
  update public.takes set body = v_body, edited_at = now() where id = p_take;
end;
$$;

-- Delete a take: gone if nobody answered, else it stays as "Deleted by author" (PLAN 3.2).
create function public.delete_take(p_take uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.takes;
begin
  select * into t from public.takes where id = p_take for update;
  if not found or not private.is_member(t.group_id)
     or (t.author_id <> private.current_profile_id() and not private.is_admin(t.group_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.callouts set answered_take_id = null where answered_take_id = p_take;
  if exists (select 1 from public.take_responses where take_id = p_take)
     or exists (select 1 from public.replies where take_id = p_take)
     or exists (select 1 from public.persuasion_credits where take_id = p_take) then
    update public.takes set body = '', at_seconds = null, deleted_at = now() where id = p_take;
    delete from public.attachments where take_id = p_take;
    delete from public.reactions where target_type = 'take' and target_id = p_take;
  else
    delete from public.reactions where target_type = 'take' and target_id = p_take;
    delete from public.takes where id = p_take;
  end if;
end;
$$;

-- Move your slider (8.9). Never on your own take; unsure has no reason; null step removes it.
create function public.respond_take(p_take uuid, p_step integer, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  t public.takes;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into t from public.takes where id = p_take;
  if not found or t.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.discuss_week(t.week_id);
  if t.author_id = v_me then
    raise exception 'own_take' using errcode = '22023';
  end if;
  if p_step is null then
    delete from public.take_responses where take_id = p_take and profile_id = v_me;
    return;
  end if;
  if p_step not between -2 and 2 then
    raise exception 'bad_step' using errcode = '22023';
  end if;
  if char_length(v_reason) > 140 then
    raise exception 'reason_too_long' using errcode = '22023';
  end if;
  insert into public.take_responses (take_id, profile_id, group_id, week_id, step, reason)
  values (p_take, v_me, t.group_id, t.week_id, p_step, case when p_step = 0 then null else v_reason end)
  on conflict (take_id, profile_id) do update set
    step = excluded.step, reason = excluded.reason, updated_at = now();
end;
$$;

-- Reply (8.13): two levels under the top reply; deeper replies sit at the deepest level and
-- quote the reply they answer. Mentions must be members of the group.
create function public.post_reply(
  p_take uuid,
  p_body text,
  p_parent uuid default null,
  p_at_seconds integer default null,
  p_mentions uuid[] default '{}',
  p_attachments jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  t public.takes;
  p public.replies;
  v_body text := btrim(coalesce(p_body, ''));
  v_parent uuid;
  v_quote uuid;
  v_depth smallint := 0;
  v_mentions uuid[];
  v_id uuid;
begin
  select * into t from public.takes where id = p_take;
  if not found or t.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.discuss_week(t.week_id);
  if char_length(v_body) = 0 then
    raise exception 'empty' using errcode = '22023';
  end if;
  if char_length(v_body) > 2000 then
    raise exception 'reply_too_long' using errcode = '22023';
  end if;
  perform private.check_at_seconds(t.title_id, p_at_seconds);
  if (select count(*) from public.replies
      where author_id = v_me and group_id = t.group_id and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'slow_down' using errcode = '22023';
  end if;

  if p_parent is not null then
    select * into p from public.replies where id = p_parent and take_id = p_take;
    if not found then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if p.depth < 2 then
      v_parent := p.id;
      v_depth := p.depth + 1;
    else
      v_parent := p.parent_id;
      v_depth := 2;
      v_quote := p.id;
    end if;
  end if;

  select coalesce(array_agg(distinct m.profile_id), '{}') into v_mentions
  from public.memberships m
  where m.group_id = t.group_id and m.status = 'active' and m.profile_id = any (coalesce(p_mentions, '{}'))
    and m.profile_id <> v_me;

  insert into public.replies (group_id, week_id, take_id, parent_id, quoted_reply_id, depth, author_id, body, mentions, at_seconds)
  values (t.group_id, t.week_id, p_take, v_parent, v_quote, v_depth, v_me, v_body, v_mentions, p_at_seconds)
  returning id into v_id;
  perform private.add_attachments(t.group_id, t.week_id, null, v_id, p_attachments);
  return v_id;
end;
$$;

-- Edit within 15 minutes, by the author (PLAN 3.2).
create function public.edit_reply(p_reply uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.replies;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into r from public.replies where id = p_reply for update;
  if not found or r.author_id <> private.current_profile_id() or r.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.discuss_week(r.week_id);
  if r.created_at < now() - interval '15 minutes' then
    raise exception 'edit_window' using errcode = '22023';
  end if;
  if char_length(v_body) = 0 or char_length(v_body) > 2000 then
    raise exception 'reply_too_long' using errcode = '22023';
  end if;
  update public.replies set body = v_body, edited_at = now() where id = p_reply;
end;
$$;

create function public.delete_reply(p_reply uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.replies;
begin
  select * into r from public.replies where id = p_reply for update;
  if not found or not private.is_member(r.group_id)
     or (r.author_id <> private.current_profile_id() and not private.is_admin(r.group_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  delete from public.reactions where target_type = 'reply' and target_id = p_reply;
  if exists (select 1 from public.replies where parent_id = p_reply or quoted_reply_id = p_reply)
     or exists (select 1 from public.persuasion_credits where reply_id = p_reply) then
    update public.replies set body = '', at_seconds = null, mentions = '{}', deleted_at = now() where id = p_reply;
    delete from public.attachments where reply_id = p_reply;
  else
    delete from public.replies where id = p_reply;
  end if;
end;
$$;

-- One reaction per person per post, from the set of 6; null clears it (8.13).
create function public.react(p_target_type text, p_target uuid, p_emoji text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_group uuid;
  v_week uuid;
begin
  if p_target_type = 'take' then
    select group_id, week_id into v_group, v_week from public.takes where id = p_target and deleted_at is null;
  elsif p_target_type = 'reply' then
    select group_id, week_id into v_group, v_week from public.replies where id = p_target and deleted_at is null;
  end if;
  if v_week is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.discuss_week(v_week);
  if p_emoji is null then
    delete from public.reactions where profile_id = v_me and target_type = p_target_type and target_id = p_target;
    return;
  end if;
  insert into public.reactions (profile_id, target_type, target_id, group_id, week_id, emoji)
  values (v_me, p_target_type, p_target, v_group, v_week, p_emoji)
  on conflict (profile_id, target_type, target_id) do update set emoji = excluded.emoji, created_at = now();
end;
$$;

-- Credit your latest uncredited change of mind this week to a take or a reply (8.12).
create function public.credit_mind_change(p_week uuid, p_take uuid default null, p_reply uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  w public.weeks := private.discuss_week(p_week);
  v_change uuid;
  v_author uuid;
begin
  if (p_take is null) = (p_reply is null) then
    raise exception 'bad_target' using errcode = '22023';
  end if;
  if p_take is not null then
    select author_id into v_author from public.takes where id = p_take and week_id = p_week and deleted_at is null;
  else
    select author_id into v_author from public.replies where id = p_reply and week_id = p_week and deleted_at is null;
  end if;
  if v_author is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_author = v_me then
    raise exception 'own_post' using errcode = '22023';
  end if;
  select mc.id into v_change
  from public.mind_changes mc
  where mc.week_id = p_week and mc.profile_id = v_me
    and not exists (select 1 from public.persuasion_credits pc where pc.mind_change_id = mc.id)
  order by mc.created_at desc
  limit 1;
  if v_change is null then
    raise exception 'no_change' using errcode = '22023';
  end if;
  insert into public.persuasion_credits (group_id, week_id, mind_change_id, profile_id, credited_profile_id, take_id, reply_id)
  values (w.group_id, p_week, v_change, v_me, v_author, p_take, p_reply);
end;
$$;

-- Share a Making Of link (8.14, 9.5). The same URL on the same title adds you as "also shared by".
-- Returns the link id and whether it merged into an existing card.
create function public.share_link(
  p_group uuid,
  p_title uuid,
  p_url text,
  p_tag text,
  p_note text default null,
  p_spoilers boolean default true,
  p_preview jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_norm text := private.normalize_url(p_url);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  l public.links;
begin
  if not private.is_member(p_group) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.group_titles where group_id = p_group and title_id = p_title) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_norm is null or char_length(p_url) > 2000 then
    raise exception 'bad_url' using errcode = '22023';
  end if;
  if char_length(v_note) > 140 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;
  if p_tag is null or p_tag not in ('interview', 'bts', 'article', 'trivia', 'theory', 'review', 'clip', 'podcast', 'essay') then
    raise exception 'pick_a_tag' using errcode = '22023';
  end if;

  select * into l from public.links where group_id = p_group and title_id = p_title and normalized_url = v_norm for update;
  if found and l.deleted_at is null then
    if l.shared_by <> v_me then
      insert into public.link_sharers (link_id, profile_id, group_id) values (l.id, v_me, p_group)
      on conflict do nothing;
    end if;
    return jsonb_build_object('id', l.id, 'merged', true);
  elsif found then
    delete from public.links where id = l.id;
  end if;

  insert into public.links (group_id, title_id, url, normalized_url, tag, note, contains_spoilers, preview, shared_by)
  values (p_group, p_title, btrim(p_url), v_norm, p_tag, v_note, coalesce(p_spoilers, true),
          coalesce(p_preview, '{}'::jsonb) - 'html', v_me)
  returning * into l;
  return jsonb_build_object('id', l.id, 'merged', false);
end;
$$;

create function public.like_link(p_link uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  l public.links;
begin
  select * into l from public.links where id = p_link;
  if not found or not private.link_visible(p_link) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if l.shared_by = v_me then
    raise exception 'own_link' using errcode = '22023';
  end if;
  if p_on then
    insert into public.link_likes (link_id, profile_id, group_id) values (p_link, v_me, l.group_id) on conflict do nothing;
  else
    delete from public.link_likes where link_id = p_link and profile_id = v_me;
  end if;
end;
$$;

-- Admins pin up to 3 links per title (8.14).
create function public.pin_link(p_link uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.links;
begin
  select * into l from public.links where id = p_link for update;
  if not found or not private.is_admin(l.group_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_on and l.pinned_at is null and (
    select count(*) from public.links
    where group_id = l.group_id and title_id = l.title_id and pinned_at is not null and deleted_at is null
  ) >= 3 then
    raise exception 'three_pins' using errcode = '22023';
  end if;
  update public.links set pinned_at = case when p_on then coalesce(pinned_at, now()) end where id = p_link;
end;
$$;

create function public.delete_link(p_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.links;
begin
  select * into l from public.links where id = p_link for update;
  if not found or not private.is_member(l.group_id)
     or (l.shared_by <> private.current_profile_id() and not private.is_admin(l.group_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  delete from public.links where id = p_link;
end;
$$;

-- How many spoiler links wait for someone who has not watched (9.5 step 5): a count only.
create function public.spoiler_link_count(p_group uuid, p_title uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.is_member(p_group) then (
    select count(*)::integer from public.links l
    where l.group_id = p_group and l.title_id = p_title and l.deleted_at is null and l.hidden_at is null
      and not private.link_visible(l.id)
  ) else 0 end;
$$;

-- Persuasion points per member in a group (8.12): credited changes of mind.
create function public.persuasion_points(p_group uuid)
returns table (profile_id uuid, points integer)
language sql
stable
security definer
set search_path = ''
as $$
  select pc.credited_profile_id, count(*)::integer
  from public.persuasion_credits pc
  where pc.group_id = p_group and private.is_member(p_group)
  group by pc.credited_profile_id;
$$;

revoke execute on function private.discuss_week(uuid), private.add_attachments(uuid, uuid, uuid, uuid, jsonb)
  from authenticated, anon, public;
grant execute on function public.post_take(uuid, text, integer, jsonb, boolean), public.edit_take(uuid, text),
  public.delete_take(uuid), public.respond_take(uuid, integer, text),
  public.post_reply(uuid, text, uuid, integer, uuid[], jsonb), public.edit_reply(uuid, text), public.delete_reply(uuid),
  public.react(text, uuid, text), public.credit_mind_change(uuid, uuid, uuid),
  public.share_link(uuid, uuid, text, text, text, boolean, jsonb), public.like_link(uuid, boolean),
  public.pin_link(uuid, boolean), public.delete_link(uuid), public.spoiler_link_count(uuid, uuid),
  public.persuasion_points(uuid)
  to authenticated;
revoke execute on function public.post_take(uuid, text, integer, jsonb, boolean), public.edit_take(uuid, text),
  public.delete_take(uuid), public.respond_take(uuid, integer, text),
  public.post_reply(uuid, text, uuid, integer, uuid[], jsonb), public.edit_reply(uuid, text), public.delete_reply(uuid),
  public.react(text, uuid, text), public.credit_mind_change(uuid, uuid, uuid),
  public.share_link(uuid, uuid, text, text, text, boolean, jsonb), public.like_link(uuid, boolean),
  public.pin_link(uuid, boolean), public.delete_link(uuid), public.spoiler_link_count(uuid, uuid),
  public.persuasion_points(uuid)
  from anon, public;
