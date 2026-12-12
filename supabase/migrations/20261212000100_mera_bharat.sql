-- मेरा भारत (Mera Bharat): Indian general knowledge. Its answers are states,
-- rivers, places, languages and people as well as cities, so answers and
-- questions get those kinds. Matching already keeps each kind apart.
alter table entities drop constraint if exists entities_kind_check;
alter table entities add constraint entities_kind_check
  check (kind in ('country', 'city', 'player', 'state', 'river', 'place', 'language', 'person'));
alter table prompts drop constraint if exists prompts_answer_kind_check;
alter table prompts add constraint prompts_answer_kind_check
  check (answer_kind in ('country', 'city', 'player', 'state', 'river', 'place', 'language', 'person'));

-- A new pack's first day: the fallback picker took one question per theme, so a
-- pack with six themes served six questions. It now takes up to two per theme,
-- like the scheduler, and the scheduler freezes exactly what it served.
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
      -- the day was served by the fallback picker (todays_prompts): freeze the same 7
      select array_agg(c.id order by c.difficulty, md5('order:' || v_day::text || ':' || c.id)) into v_picked
      from (
        select p.id, p.difficulty
        from (
          select p.id, p.difficulty,
                 row_number() over (partition by p.theme order by md5(v_day::text || ':' || p.id)) as rn
          from prompts p where p.pack_id = v_pack and not p.retired
        ) p
        where p.rn <= 2
        order by p.rn, md5('order:' || v_day::text || ':' || p.id)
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

  -- no schedule for this day (a new pack, or before the nightly job): up to two
  -- questions per theme, the same seven schedule_puzzles freezes for the day
  return query
    with candidates as (
      select p.id, p.text, p.time_limit_s, p.theme, p.difficulty,
             row_number() over (partition by p.theme order by md5(p_date::text || ':' || p.id)) as rn
      from prompts p
      join packs k on k.id = p.pack_id
      where k.slug = p_pack_slug and k.is_active and not p.retired
    ), picked as (
      select c.* from candidates c
      where c.rn <= 2
      order by c.rn, md5('order:' || p_date::text || ':' || c.id)
      limit 7
    )
    select x.id, x.text, x.time_limit_s, x.theme, x.difficulty
    from picked x
    order by x.difficulty, md5('order:' || p_date::text || ':' || x.id);
end;
$$;
