-- Score spread, journey log, restore codes, and easy-to-hard daily order.
--
-- 1. day_totals / score_spread: every finished player's points for a pack's day,
--    so results can show where a score sits among everyone else's.
-- 2. player_journey: a player's past climbs, for the journey log page.
-- 3. Restore codes: a short code that moves a player's history to another
--    device. Server-only: the browser never calls these functions directly.
-- 4. Days not yet played are re-planned with their questions ordered easiest
--    first (most possible answers) to hardest.
-- 5. Questions can be retired: the scheduler skips them, but their history stays.

create index if not exists prompt_views_day_idx on prompt_views (puzzle_date, prompt_id);

-- A question is done when it has a submission or its clock (plus grace) has run out.
create or replace function day_totals(p_pack_id smallint, p_date date)
returns table (player_id uuid, total int, correct int, done int, questions int)
language sql stable
set search_path = public
as $$
  select v.player_id,
         coalesce(sum(s.points), 0)::int,
         (count(*) filter (where s.points > 0))::int,
         (count(*) filter (
           where s.id is not null
              or now() > v.started_at + make_interval(secs => p.time_limit_s) + answer_grace()
         ))::int,
         max(cardinality(dp.prompt_ids))::int
  from daily_puzzles dp
  join prompt_views v on v.puzzle_date = dp.puzzle_date and v.prompt_id = any (dp.prompt_ids)
  join prompts p on p.id = v.prompt_id
  left join submissions s
         on s.player_id = v.player_id and s.puzzle_date = v.puzzle_date and s.prompt_id = v.prompt_id
  where dp.pack_id = p_pack_id and dp.puzzle_date = p_date
  group by v.player_id;
$$;

-- Finished players' totals, grouped: (points, how many players scored exactly that).
create or replace function score_spread(p_pack_slug text, p_date date)
returns table (total int, players int)
language sql stable
set search_path = public
as $$
  select t.total, count(*)::int
  from packs k
  cross join lateral day_totals(k.id, p_date) t
  where k.slug = p_pack_slug and t.done = t.questions
  group by t.total
  order by t.total;
$$;

-- Every day a player opened at least one question, newest first.
-- tiers: the tier id per question in puzzle order, null where no points.
create or replace function player_journey(p_player_id uuid)
returns table (
  puzzle_date date,
  pack_slug   text,
  total       int,
  correct     int,
  done        int,
  questions   int,
  tiers       text[]
)
language sql stable
set search_path = public
as $$
  with days as (
    select distinct dp.puzzle_date, dp.pack_id
    from prompt_views v
    join daily_puzzles dp on dp.puzzle_date = v.puzzle_date and v.prompt_id = any (dp.prompt_ids)
    where v.player_id = p_player_id
  )
  select d.puzzle_date,
         k.slug,
         coalesce(sum(s.points), 0)::int,
         (count(*) filter (where s.points > 0))::int,
         (count(*) filter (
           where s.id is not null
              or (v.started_at is not null
                  and now() > v.started_at + make_interval(secs => p.time_limit_s) + answer_grace())
         ))::int,
         cardinality(dp.prompt_ids)::int,
         array_agg(case when s.points > 0 then a.tier end order by u.ord)
  from days d
  join daily_puzzles dp on dp.puzzle_date = d.puzzle_date and dp.pack_id = d.pack_id
  join packs k on k.id = dp.pack_id
  cross join lateral unnest(dp.prompt_ids) with ordinality as u(pid, ord)
  join prompts p on p.id = u.pid
  left join prompt_views v
         on v.player_id = p_player_id and v.puzzle_date = d.puzzle_date and v.prompt_id = u.pid
  left join submissions s
         on s.player_id = p_player_id and s.puzzle_date = d.puzzle_date and s.prompt_id = u.pid
  left join answers a on a.id = s.answer_id
  group by d.puzzle_date, k.slug, dp.prompt_ids
  order by d.puzzle_date desc, k.slug;
$$;

-- Restore codes: 8 characters from an alphabet without look-alikes (no 0/O, 1/I/L).
alter table players add column if not exists restore_code text unique;

create or replace function player_restore_code(p_player_id uuid)
returns text
language plpgsql
set search_path = public
as $$
declare
  v_code  text;
  v_bytes bytea;
  v_chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  insert into players (id) values (p_player_id) on conflict (id) do nothing;
  select restore_code into v_code from players where id = p_player_id;
  if v_code is not null then
    return v_code;
  end if;
  loop
    -- gen_random_uuid() draws from a secure random source; use its bytes
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    for i in 0 .. 7 loop
      v_code := v_code || substr(v_chars, 1 + (get_byte(v_bytes, i) % length(v_chars)), 1);
    end loop;
    begin
      update players set restore_code = v_code where id = p_player_id;
      return v_code;
    exception when unique_violation then
      -- vanishingly rare: try another code
    end;
  end loop;
end;
$$;

-- The player a code belongs to, or null. Accepts "k7qm-4xtd", spaces, dashes.
create or replace function player_by_restore_code(p_code text)
returns uuid
language sql stable
set search_path = public
as $$
  select id from players
  where restore_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

revoke execute on function day_totals(smallint, date) from public;
revoke execute on function score_spread(text, date) from public;
revoke execute on function player_journey(uuid) from public;
revoke execute on function player_restore_code(uuid) from public;
revoke execute on function player_by_restore_code(text) from public;
grant execute on function day_totals(smallint, date) to service_role;
grant execute on function score_spread(text, date) to service_role;
grant execute on function player_journey(uuid) to service_role;
grant execute on function player_restore_code(uuid) to service_role;
grant execute on function player_by_restore_code(text) to service_role;

-- 5. Retired questions stay for past results but are never scheduled again.
alter table prompts add column if not exists retired boolean not null default false;

-- 4. Easiest question first. difficulty runs 1 (40+ possible answers) to 4 (under 15).
create or replace function schedule_puzzles(p_pack_slug text, p_from date, p_days int)
returns int
language plpgsql
set search_path = public
as $$
declare
  v_pack   smallint;
  v_day    date;
  v_picked bigint[];
  v_count  int := 0;
  r        record;
begin
  select id into v_pack from packs where slug = p_pack_slug and is_active;
  if v_pack is null then
    return 0;
  end if;

  for i in 0 .. p_days - 1 loop
    v_day := p_from + i;
    continue when exists (select 1 from daily_puzzles where puzzle_date = v_day and pack_id = v_pack);

    if v_day <= current_date then
      -- freeze what the old picker served that day
      select array_agg(c.id order by c.ord) into v_picked
      from (
        select p.id, row_number() over (order by md5('order:' || v_day::text || ':' || p.id)) as ord
        from (
          select p.id, p.theme,
                 row_number() over (partition by p.theme order by md5(v_day::text || ':' || p.id)) as rn
          from prompts p where p.pack_id = v_pack
        ) p
        where p.rn = 1
        order by md5('order:' || v_day::text || ':' || p.id)
        limit 7
      ) c;
    else
      v_picked := '{}';
      for r in
        select p.id, p.theme
        from prompts p
        left join lateral (
          select max(dp.puzzle_date) as last_used
          from daily_puzzles dp
          where dp.pack_id = v_pack and p.id = any (dp.prompt_ids)
        ) u on true
        where p.pack_id = v_pack and not p.retired
        order by u.last_used nulls first, md5(v_day::text || ':' || p.id)
      loop
        exit when cardinality(v_picked) = 7;
        if (select count(*) from prompts q where q.id = any (v_picked) and q.theme = r.theme) < 2 then
          v_picked := v_picked || r.id;
        end if;
      end loop;
      -- easiest first; ties in a fixed shuffle so themes don't arrive in last-used order
      select array_agg(x.id order by x.difficulty, md5('order:' || v_day::text || ':' || x.id))
        into v_picked
      from prompts x where x.id = any (v_picked);
    end if;

    if cardinality(v_picked) = 7 then
      insert into daily_puzzles (puzzle_date, pack_id, prompt_ids, status)
      values (v_day, v_pack, v_picked, case when v_day < current_date then 'final' when v_day = current_date then 'live' else 'scheduled' end);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- the fallback picker (used only when a day has no schedule) skips retired questions too
create or replace function todays_prompts(p_pack_slug text, p_date date)
returns table (id bigint, text text, time_limit_s smallint, theme text, difficulty smallint)
language plpgsql stable
set search_path = public
as $$
begin
  return query
    select p.id, p.text, p.time_limit_s, p.theme, p.difficulty
    from daily_puzzles dp
    join packs k on k.id = dp.pack_id
    cross join lateral unnest(dp.prompt_ids) with ordinality as u(pid, ord)
    join prompts p on p.id = u.pid
    where k.slug = p_pack_slug and k.is_active and dp.puzzle_date = p_date
    order by u.ord;
  if found then
    return;
  end if;

  return query
    with candidates as (
      select p.id, p.text, p.time_limit_s, p.theme, p.difficulty,
             row_number() over (partition by p.theme order by md5(p_date::text || ':' || p.id)) as rn
      from prompts p
      join packs k on k.id = p.pack_id
      where k.slug = p_pack_slug and k.is_active and not p.retired
    )
    select c.id, c.text, c.time_limit_s, c.theme, c.difficulty
    from candidates c
    where c.rn = 1
    order by c.difficulty, md5('order:' || p_date::text || ':' || c.id)
    limit 7;
end;
$$;

-- re-plan days nobody has opened yet, so they get the new order
select reschedule_future(slug) from packs where is_active;
