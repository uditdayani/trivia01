-- A bare surname shared by several players ("smith", "sharma") used to come
-- back as "not a player we know". Now it comes back as 'ambiguous' with how
-- many players share it, so the game can ask for a first name or initial.
-- It doesn't use up one of the player's wrong guesses.

-- How many players in the prompt's pack have exactly this surname, for a
-- single-word input. 0 for multi-word input or packs without people.
create or replace function surname_count(p_prompt_id bigint, p_input text)
returns int
language sql stable
set search_path = public, extensions
as $$
  select case
    when position(' ' in normalize_answer(coalesce(p_input, ''))) > 0 then 0
    else (
      select count(*)::int
      from entities e
      join prompts p on p.id = p_prompt_id and p.pack_id = e.pack_id
      where e.surname is not null
        and e.surname = normalize_answer(coalesce(p_input, ''))
    )
  end;
$$;

-- Fuzzy matching: multi-word guesses only match multi-word names.
create or replace function match_answer(p_prompt_id bigint, p_input text)
returns table (
  entity_id       bigint,
  canonical_name  text,
  is_correct      boolean,
  answer_id       bigint,
  match_kind      text,
  score           real
)
language plpgsql stable
set search_path = public, extensions
as $$
declare
  v_pack   smallint;
  v_norm   text;
  v_people boolean;
begin
  select pack_id into v_pack from prompts where id = p_prompt_id;
  if v_pack is null then
    raise exception 'unknown prompt %', p_prompt_id;
  end if;

  v_norm := normalize_answer(coalesce(p_input, ''));
  if v_norm = '' then
    return;
  end if;

  -- 1. exact
  return query
    select e.id, e.canonical_name, a.id is not null, a.id, 'exact'::text, 1::real
    from entity_aliases ea
    join entities e on e.id = ea.entity_id
    left join answers a on a.entity_id = e.id and a.prompt_id = p_prompt_id
    where e.pack_id = v_pack and ea.alias_normalized = v_norm
    order by (a.id is not null) desc, e.popularity desc
    limit 1;
  if found then
    return;
  end if;

  select exists (select 1 from entities where pack_id = v_pack and surname is not null) into v_people;

  if v_people and position(' ' in v_norm) > 0 then
    -- 2 and 3: split "first [middle] surname" every possible way
    return query
      with toks as (
        select string_to_array(v_norm, ' ') as t
      ), splits as (
        select (select string_agg(left(x, 1), '') from unnest(t[1:k]) as x) as ini,
               array_to_string(t[k + 1:], ' ') as sur
        from toks, generate_series(1, cardinality(t) - 1) as k
      ), cands as (
        select e.id, e.canonical_name, a.id as aid, e.popularity,
               levenshtein(e.surname, s.sur) as dist, length(s.sur) as len
        from splits s
        join entities e on e.pack_id = v_pack and e.initials like s.ini || '%'
         and (e.surname = s.sur
              or (length(s.sur) >= 4
                  and levenshtein(e.surname, s.sur) <= case when length(s.sur) >= 5 then 2 else 1 end))
        left join answers a on a.entity_id = e.id and a.prompt_id = p_prompt_id
      )
      select c.id, c.canonical_name, c.aid is not null, c.aid,
             case when c.dist = 0 then 'name' else 'name-typo' end,
             (1 - c.dist::real / greatest(c.len, 1))::real
      from cands c
      order by c.dist, (c.aid is not null) desc, c.popularity desc
      limit 1;
    if found then
      return;
    end if;
  end if;

  -- 4. surname alone
  if v_people and position(' ' in v_norm) = 0 then
    return query
      with c as (
        select e.id, e.canonical_name, e.popularity, a.id as aid,
               row_number() over (order by e.popularity desc) as rn,
               lead(e.popularity) over (order by e.popularity desc) as next_pop
        from entities e
        left join answers a on a.entity_id = e.id and a.prompt_id = p_prompt_id
        where e.pack_id = v_pack and e.surname = v_norm
      )
      select c.id, c.canonical_name, c.aid is not null, c.aid, 'surname'::text, 1::real
      from c
      where c.rn = 1 and (c.next_pop is null or c.popularity >= 2 * c.next_pop);
    if found then
      return;
    end if;
  end if;

  -- very short input: exact only
  if length(v_norm) < 4 then
    return;
  end if;

  -- 5. fuzzy
  return query
    with scored as (
      select ea.entity_id as eid, max(similarity(ea.alias_normalized, v_norm)) as s
      from entity_aliases ea
      join entities e on e.id = ea.entity_id
      where e.pack_id = v_pack and ea.alias_normalized % v_norm
        -- a guess of two or more words only fuzzy-matches names of two or more
        -- words, so "sachin kohli" can't scrape through on "sachin" alone
        and (position(' ' in v_norm) = 0 or position(' ' in ea.alias_normalized) > 0)
      group by ea.entity_id
    ), ranked as (
      select eid, s,
             lead(s) over (order by s desc) as next_s,
             row_number() over (order by s desc) as rn
      from scored
    )
    select e.id, e.canonical_name, a.id is not null, a.id, 'fuzzy'::text, r.s
    from ranked r
    join entities e on e.id = r.eid
    left join answers a on a.entity_id = e.id and a.prompt_id = p_prompt_id
    where r.rn = 1 and r.s >= 0.5 and (r.next_s is null or r.s - r.next_s >= 0.1);
end;
$$;

-- The return shape gains a column, so the function is replaced, not altered.
drop function submit_answer(uuid, date, bigint, text, boolean);

create function submit_answer(
  p_player_id uuid, p_date date, p_prompt_id bigint, p_input text, p_final boolean default false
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
  same_name       int        -- ambiguous only: how many players share the surname typed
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
             st.n_answer, st.n_correct, 0, null::int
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
    return query select 'late'::text, null::text, false, null::text, 0::smallint, null::int, null::int, 0, null::int;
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
                          max_wrong_guesses() - v_wrong, v_same;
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
                        max_wrong_guesses() - v_wrong, null::int;
    return;
  end if;

  if v_match.is_correct then
    select a.tier, a.points into v_tier, v_points from answers a where a.id = v_match.answer_id;
  end if;

  insert into submissions (player_id, puzzle_date, pack_id, prompt_id, raw_input, answer_id, matched_entity_id, status, points)
  values (p_player_id, p_date, v_pack, p_prompt_id, left(coalesce(p_input, ''), 80),
          case when v_match.is_correct then v_match.answer_id end, v_match.entity_id, 'answered', coalesce(v_points, 0))
  on conflict (player_id, puzzle_date, prompt_id) do nothing
  returning id into v_sub_id;

  if v_sub_id is null then  -- lost a race with a double submit
    return query select * from submit_answer(p_player_id, p_date, p_prompt_id, p_input, p_final);
    return;
  end if;

  return query
    select 'answered'::text, v_match.canonical_name, coalesce(v_match.is_correct, false), v_tier,
           coalesce(v_points, 0)::smallint, st.n_answer, st.n_correct, 0, null::int
    from (select 1) x
    left join lateral answer_stats(p_prompt_id, p_date, v_match.answer_id) st on v_match.is_correct;
end;
$$;

grant execute on function surname_count(bigint, text) to service_role;
grant execute on function submit_answer(uuid, date, bigint, text, boolean) to service_role;

-- Alias fixes, matching the rebuilt supabase/data/cricket.sql. Hand-picked
-- aliases now always beat generated short forms, which moves three names:
--   "virat"  from Virat Singh to Virat Kohli (Cricsheet lists Kohli as "V Kohli")
--   "rashid" no longer also points at AU Rashid (Rashid Khan keeps it)
--   "sachin" no longer points at Sachin Baby (Sachin Tendulkar keeps it)
-- Does nothing on a database where the cricket pack isn't loaded yet.
delete from entity_aliases ea
using entities e, packs k
where ea.entity_id = e.id and e.pack_id = k.id and k.slug = 'cricket'
  and (e.canonical_name, ea.alias_normalized) in
      (('Virat Singh', 'virat'), ('AU Rashid', 'rashid'), ('Sachin Baby', 'sachin'));

insert into entity_aliases (entity_id, alias_normalized)
select e.id, 'virat'
from entities e join packs k on k.id = e.pack_id
where k.slug = 'cricket' and e.canonical_name = 'V Kohli'
on conflict do nothing;
