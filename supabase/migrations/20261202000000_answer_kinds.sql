-- Answer types. Geography questions can now ask for cities as well as
-- countries, so every answer has a type and every question says which type
-- it wants. Matching only looks within that type: in a city question "Mexico"
-- finds Mexico City, never the country, and an unknown city is "not a city we
-- know" rather than a wrong country.

alter table entities add column kind text not null default 'country'
  check (kind in ('country', 'city', 'player'));
alter table prompts add column answer_kind text not null default 'country'
  check (answer_kind in ('country', 'city', 'player'));

update entities e set kind = 'player' from packs k where k.id = e.pack_id and k.slug = 'cricket';
update prompts p set answer_kind = 'player' from packs k where k.id = p.pack_id and k.slug = 'cricket';

create index on entities (pack_id, kind);

-- matching, now within the question's answer type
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
  v_kind   text;
  v_norm   text;
  v_people boolean;
begin
  select pack_id, answer_kind into v_pack, v_kind from prompts where id = p_prompt_id;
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
    where e.pack_id = v_pack and e.kind = v_kind and ea.alias_normalized = v_norm
    order by (a.id is not null) desc, e.popularity desc
    limit 1;
  if found then
    return;
  end if;

  -- a country's name in a city question is the country, not a misspelt city:
  -- "France" isn't a typo of the Brazilian city Franca. (Not the other way
  -- round: "Columbia" in a country question still means Colombia, even though
  -- a US city has that name.)
  if v_kind <> 'country' and exists (
       select 1 from entity_aliases ea join entities e on e.id = ea.entity_id
       where e.pack_id = v_pack and e.kind = 'country' and ea.alias_normalized = v_norm) then
    return;
  end if;

  select exists (select 1 from entities where pack_id = v_pack and kind = v_kind and surname is not null) into v_people;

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
        join entities e on e.pack_id = v_pack and e.kind = v_kind and e.initials like s.ini || '%'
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
        where e.pack_id = v_pack and e.kind = v_kind and e.surname = v_norm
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

  -- 4b. a typo in a place name: one wrong, missing or extra letter, or two
  -- letters swapped ("Budapset" -> Budapest); names of 9+ letters allow two
  -- changes. Only when one name is clearly the closest, so "Atlantis" isn't
  -- taken for Atlanta.
  if v_kind <> 'player' and length(v_norm) >= 4 then
    return query
      with d as (
        select distinct on (ea.entity_id)
               ea.entity_id as eid, ea.alias_normalized as al,
               levenshtein(ea.alias_normalized, v_norm) as dist
        from entity_aliases ea
        join entities e on e.id = ea.entity_id
        where e.pack_id = v_pack and e.kind = v_kind
          and abs(length(ea.alias_normalized) - length(v_norm)) <= 2
        order by ea.entity_id, levenshtein(ea.alias_normalized, v_norm)
      ), ranked as (
        select d.eid, d.al, d.dist,
               row_number() over (order by d.dist) as rn,
               lead(d.dist) over (order by d.dist) as next_dist
        from d
      )
      select e.id, e.canonical_name, a.id is not null, a.id, 'typo'::text,
             (1 - r.dist::real / greatest(length(v_norm), 1))::real
      from ranked r
      join entities e on e.id = r.eid
      left join answers a on a.entity_id = e.id and a.prompt_id = p_prompt_id
      where r.rn = 1
        and (r.next_dist is null or r.next_dist > r.dist)
        and (r.dist <= 1
             or (r.dist = 2 and length(v_norm) >= 9)
             or (r.dist = 2 and length(r.al) = length(v_norm)
                 and (select string_agg(ch, '' order by ch) from regexp_split_to_table(r.al, '') ch)
                   = (select string_agg(ch, '' order by ch) from regexp_split_to_table(v_norm, '') ch)));
    if found then
      return;
    end if;
  end if;

  -- 5. fuzzy
  return query
    with scored as (
      select ea.entity_id as eid, max(similarity(ea.alias_normalized, v_norm)) as s
      from entity_aliases ea
      join entities e on e.id = ea.entity_id
      where e.pack_id = v_pack and e.kind = v_kind and ea.alias_normalized % v_norm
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
    -- thousands of cities sit close together, so they need a closer match
    where r.rn = 1 and r.s >= case when v_kind = 'city' then 0.65 else 0.5 end
      and (r.next_s is null or r.s - r.next_s >= 0.1);
end;
$$;

-- shared surnames, counted within the question's answer type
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
      join prompts p on p.id = p_prompt_id and p.pack_id = e.pack_id and p.answer_kind = e.kind
      where e.surname is not null
        and e.surname = normalize_answer(coalesce(p_input, ''))
    )
  end;
$$;
