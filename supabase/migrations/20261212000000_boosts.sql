-- 2x and 3x boosts: once per pack per day, a player may double one answer and
-- triple another, chosen before answering. A perfect day is now 1,000 points
-- (7 x 100, plus 100 more from the 2x and 200 from the 3x).
-- `points` stays the answer's own value; the boost multiplies it in every total.

alter table submissions add column if not exists boost smallint not null default 1
  check (boost in (1, 2, 3));
-- belt and braces: the database itself refuses a second 2x or 3x on the same day
create unique index if not exists submissions_one_boost_idx
  on submissions (player_id, puzzle_date, pack_id, boost) where boost > 1;

-- The return shapes gain a column, so these functions are replaced, not altered.
drop function if exists submit_answer(uuid, date, bigint, text, boolean);
drop function if exists submit_answer(uuid, date, bigint, text, boolean, smallint);
create function submit_answer(
  p_player_id uuid, p_date date, p_prompt_id bigint, p_input text, p_final boolean default false,
  p_boost smallint default 1
)
returns table (
  status          text,      -- answered | retry | ambiguous | late | duplicate
  canonical_name  text,
  is_correct      boolean,
  tier            text,
  points          smallint,
  n_answer        int,
  n_correct       int,
  guesses_left    int,
  same_name       int,       -- ambiguous only: how many players share the surname typed
  boost           smallint   -- 1, 2 or 3: what this answer's points are multiplied by
)
language plpgsql
set search_path = public
as $$
declare
  v_started  timestamptz;
  v_limit    smallint;
  v_pack     smallint;
  v_existing submissions%rowtype;
  v_match    record;
  v_tier     text;
  v_points   smallint := 0;
  v_sub_id   bigint;
  v_wrong    int;
  v_same     int;
begin
  select pv.started_at, p.time_limit_s, p.pack_id into v_started, v_limit, v_pack
  from prompt_views pv join prompts p on p.id = pv.prompt_id
  where pv.player_id = p_player_id and pv.puzzle_date = p_date and pv.prompt_id = p_prompt_id;

  if v_started is null then
    raise exception 'question not started' using errcode = 'P0004';
  end if;

  select * into v_existing from submissions s
  where s.player_id = p_player_id and s.puzzle_date = p_date and s.prompt_id = p_prompt_id;
  if found then
    return query
      select 'duplicate'::text, e.canonical_name, v_existing.answer_id is not null, a.tier, v_existing.points,
             st.n_answer, st.n_correct, 0, null::int, v_existing.boost
      from (select 1) x
      left join entities e on e.id = v_existing.matched_entity_id
      left join answers a on a.id = v_existing.answer_id
      left join lateral answer_stats(p_prompt_id, p_date, v_existing.answer_id) st on v_existing.answer_id is not null;
    return;
  end if;

  if now() > v_started + make_interval(secs => v_limit) + answer_grace() then
    insert into submissions (player_id, puzzle_date, pack_id, prompt_id, raw_input, status, points)
    values (p_player_id, p_date, v_pack, p_prompt_id, left(coalesce(p_input, ''), 80), 'late', 0)
    on conflict do nothing;
    return query select 'late'::text, null::text, false, null::text, 0::smallint, null::int, null::int, 0, null::int, 1::smallint;
    return;
  end if;

  select * into v_match from match_answer(p_prompt_id, p_input) limit 1;

  select count(*) into v_wrong from attempts at
  where at.player_id = p_player_id and at.puzzle_date = p_date and at.prompt_id = p_prompt_id;

  -- a bare surname shared by several players: ask for more, and don't count it
  -- as a wrong guess (unless the clock has run out, when it ends like any miss)
  if v_match.entity_id is null and not p_final then
    v_same := surname_count(p_prompt_id, p_input);
    if v_same >= 2 then
      return query select 'ambiguous'::text, null::text, false, null::text, 0::smallint, null::int, null::int,
                          max_wrong_guesses() - v_wrong, v_same, null::smallint;
      return;
    end if;
  end if;

  -- a wrong guess with time and guesses left: log it and let them try again
  if not coalesce(v_match.is_correct, false) and not p_final and v_wrong + 1 < max_wrong_guesses() then
    if btrim(coalesce(p_input, '')) <> '' then
      insert into attempts (player_id, puzzle_date, prompt_id, raw_input, matched_entity_id)
      values (p_player_id, p_date, p_prompt_id, left(p_input, 80), v_match.entity_id);
      v_wrong := v_wrong + 1;
    end if;
    return query select 'retry'::text, v_match.canonical_name, false, null::text, 0::smallint, null::int, null::int,
                        max_wrong_guesses() - v_wrong, null::int, null::smallint;
    return;
  end if;

  -- each boost can be used on one question per pack per day
  if p_boost not in (1, 2, 3) then
    raise exception 'boost must be 1, 2 or 3' using errcode = 'P0005';
  end if;
  if p_boost > 1 and exists (
    select 1 from submissions s
    where s.player_id = p_player_id and s.puzzle_date = p_date and s.pack_id = v_pack
      and s.boost = p_boost and s.prompt_id <> p_prompt_id
  ) then
    raise exception 'boost already used today' using errcode = 'P0006';
  end if;

  if v_match.is_correct then
    select a.tier, a.points into v_tier, v_points from answers a where a.id = v_match.answer_id;
  end if;

  insert into submissions (player_id, puzzle_date, pack_id, prompt_id, raw_input, answer_id, matched_entity_id, status, points, boost)
  values (p_player_id, p_date, v_pack, p_prompt_id, left(coalesce(p_input, ''), 80),
          case when v_match.is_correct then v_match.answer_id end, v_match.entity_id, 'answered', coalesce(v_points, 0), p_boost)
  on conflict (player_id, puzzle_date, prompt_id) do nothing
  returning id into v_sub_id;

  if v_sub_id is null then  -- lost a race with a double submit
    return query select * from submit_answer(p_player_id, p_date, p_prompt_id, p_input, p_final, p_boost);
    return;
  end if;

  return query
    select 'answered'::text, v_match.canonical_name, coalesce(v_match.is_correct, false), v_tier,
           coalesce(v_points, 0)::smallint, st.n_answer, st.n_correct, 0, null::int, p_boost
    from (select 1) x
    left join lateral answer_stats(p_prompt_id, p_date, v_match.answer_id) st on v_match.is_correct;
end;
$$;


grant execute on function submit_answer(uuid, date, bigint, text, boolean, smallint) to service_role;

drop function if exists player_day(uuid, text, date);
create function player_day(p_player_id uuid, p_pack_slug text, p_date date)
returns table (
  ord             int,
  prompt_id       bigint,
  time_limit_s    smallint,
  status          text,      -- unseen | in_progress | expired | answered | late
  prompt_text     text,
  remaining_ms    int,
  raw_input       text,
  canonical_name  text,
  is_correct      boolean,
  tier            text,
  points          smallint,
  n_answer        int,
  n_correct       int,
  tried           text[],    -- wrong guesses so far, oldest first
  boost           smallint   -- 1, 2 or 3 once answered
)
language sql stable
set search_path = public
as $$
  select
    t.ord::int,
    t.id,
    t.time_limit_s,
    case
      when s.id is not null then s.status
      when v.started_at is null then 'unseen'
      when now() > v.started_at + make_interval(secs => t.time_limit_s) + answer_grace() then 'expired'
      else 'in_progress'
    end,
    case when v.started_at is not null then t.text end,
    case when v.started_at is not null and s.id is null then
      greatest(0, extract(epoch from (v.started_at + make_interval(secs => t.time_limit_s) - now())) * 1000)::int
    end,
    s.raw_input,
    e.canonical_name,
    s.answer_id is not null,
    a.tier,
    coalesce(s.points, 0)::smallint,
    st.n_answer,
    st.n_correct,
    coalesce((
      select array_agg(coalesce(te.canonical_name, at.raw_input) order by at.created_at)
      from attempts at
      left join entities te on te.id = at.matched_entity_id
      where at.player_id = p_player_id and at.puzzle_date = p_date and at.prompt_id = t.id
    ), '{}'),
    coalesce(s.boost, 1)::smallint
  from todays_prompts(p_pack_slug, p_date) with ordinality as t(id, text, time_limit_s, theme, difficulty, ord)
  left join prompt_views v on v.player_id = p_player_id and v.puzzle_date = p_date and v.prompt_id = t.id
  left join submissions s  on s.player_id = p_player_id and s.puzzle_date = p_date and s.prompt_id = t.id
  left join answers a      on a.id = s.answer_id
  left join entities e     on e.id = s.matched_entity_id
  left join lateral answer_stats(t.id, p_date, s.answer_id) st on s.answer_id is not null
  order by t.ord;
$$;
grant execute on function player_day(uuid, text, date) to service_role;

-- totals everywhere count the boost
create or replace function day_totals(p_pack_id smallint, p_date date)
returns table (player_id uuid, total int, correct int, done int, questions int)
language sql stable
set search_path = public
as $$
  select v.player_id,
         coalesce(sum(s.points * s.boost), 0)::int,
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

drop function if exists player_journey(uuid);
create or replace function player_journey(p_player_id uuid)
returns table (
  puzzle_date date,
  pack_slug   text,
  total       int,
  correct     int,
  done        int,
  questions   int,
  tiers       text[],
  boosts      smallint[]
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
         coalesce(sum(s.points * s.boost), 0)::int,
         (count(*) filter (where s.points > 0))::int,
         (count(*) filter (
           where s.id is not null
              or (v.started_at is not null
                  and now() > v.started_at + make_interval(secs => p.time_limit_s) + answer_grace())
         ))::int,
         cardinality(dp.prompt_ids)::int,
         array_agg(case when s.points > 0 then a.tier end order by u.ord),
         array_agg(coalesce(s.boost, 1) order by u.ord)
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
revoke execute on function player_journey(uuid) from public;
grant execute on function player_journey(uuid) to service_role;
