-- Tier recalibration report.
--
-- Points are fixed before a question is played and never change for that day.
-- Once a question has been played enough, this compares each answer's planned
-- tier with how often players actually gave it, so the tier can be corrected
-- before the question is used again. Nothing here changes any tier: it only
-- reports. Changes go through pipeline/calibration_report.py and a data reload.

-- How many correct answers a question needs before its numbers mean much.
create or replace function calibration_min_plays() returns int
language sql immutable as $$ select 100 $$;

-- Tier order, from most expected (0) to least (5).
create or replace function tier_rank(p_tier text) returns int
language sql immutable as $$
  select case p_tier
    when 'Wycheproof'  then 0
    when 'Fuji'        then 1
    when 'Mont Blanc'  then 2
    when 'Kilimanjaro' then 3
    when 'Aconcagua'   then 4
    when 'Everest'     then 5
  end
$$;

-- The tier an answer's share of correct answers points to. Everest is never
-- suggested from numbers alone: it's a deliberate pick of the answer that's
-- correct but logically unexpected, not just a rare one.
--   given by 20% or more of correct players  -> Wycheproof (Boreen: "1 in 5")
--   10% to 20%                               -> Fuji
--   5% to 10%                                -> Mont Blanc
--   2% to 5%                                 -> Kilimanjaro
--   under 2%                                 -> Aconcagua
create or replace function share_tier(p_share real) returns text
language sql immutable as $$
  select case
    when p_share >= 0.20 then 'Wycheproof'
    when p_share >= 0.10 then 'Fuji'
    when p_share >= 0.05 then 'Mont Blanc'
    when p_share >= 0.02 then 'Kilimanjaro'
    else 'Aconcagua'
  end
$$;

-- Is this question in a puzzle someone could be playing right now? Today's,
-- yesterday's (finishable just after midnight UTC) or tomorrow's (in case a
-- reload runs close to midnight). Data reloads leave these questions' tiers
-- alone so nobody's points change mid-day.
create or replace function prompt_in_play(p_prompt_id bigint) returns boolean
language sql stable
set search_path = public
as $$
  select exists (
    select 1 from daily_puzzles d
    where d.puzzle_date between (now() at time zone 'utc')::date - 1
                            and (now() at time zone 'utc')::date + 1
      and p_prompt_id = any (d.prompt_ids)
  )
$$;

-- One row per correct answer of every question that has been played, with
-- its planned tier, how often it was actually given, and what that suggests.
create or replace view tier_calibration with (security_invoker = true) as
with plays as (
  select s.prompt_id,
         count(*) filter (where s.answer_id is not null) as correct,
         count(*) filter (where s.status = 'answered') as answered,
         count(distinct s.puzzle_date) as days_used,
         max(s.puzzle_date) as last_played
  from submissions s
  group by s.prompt_id
), given as (
  select s.answer_id, count(*) as times
  from submissions s
  where s.answer_id is not null
  group by s.answer_id
), rows as (
  select pr.id as prompt_id,
         k.slug as pack,
         pr.slug as question_slug,
         pr.text as question,
         e.canonical_name as answer,
         a.tier as planned,
         coalesce(g.times, 0) as times_given,
         pl.correct as correct_plays,
         (case when pl.correct > 0 then coalesce(g.times, 0)::real / pl.correct else 0 end)::real as share,
         pl.correct >= calibration_min_plays() as enough_data,
         pl.days_used,
         pl.last_played
  from answers a
  join prompts pr on pr.id = a.prompt_id
  join packs k on k.id = pr.pack_id
  join entities e on e.id = a.entity_id
  join plays pl on pl.prompt_id = a.prompt_id
  left join given g on g.answer_id = a.id
)
select r.prompt_id, r.pack, r.question_slug, r.question, r.answer, r.planned,
       r.times_given, r.correct_plays,
       round((r.share * 100)::numeric, 1) as percent_given,
       share_tier(r.share) as suggested,
       -- how far apart planned and suggested are, in tier steps; Everest
       -- counts as Aconcagua here, since numbers can't suggest Everest
       least(tier_rank(r.planned), 4) - tier_rank(share_tier(r.share)) as steps,
       case
         when not r.enough_data then 'not enough plays yet'
         when r.planned = 'Everest' and r.share >= 0.10 then 'Everest pick is common'
         when r.planned = 'Everest' then 'ok'
         when least(tier_rank(r.planned), 4) - tier_rank(share_tier(r.share)) >= 2 then 'more common than planned'
         when least(tier_rank(r.planned), 4) - tier_rank(share_tier(r.share)) <= -2 then 'rarer than planned'
         when least(tier_rank(r.planned), 4) <> tier_rank(share_tier(r.share)) then 'one step off'
         else 'ok'
       end as verdict,
       r.enough_data, r.days_used, r.last_played
from rows r;

-- One row per played question: how much data there is and how well the
-- planned tiers held up.
create or replace view calibration_summary with (security_invoker = true) as
select c.pack, c.question_slug, c.question,
       max(c.correct_plays) as correct_plays,
       max(c.days_used) as days_used,
       max(c.last_played) as last_played,
       bool_or(c.enough_data) as enough_data,
       count(*) as answers,
       count(*) filter (where c.times_given = 0) as never_given,
       count(*) filter (where c.verdict = 'ok') as ok,
       count(*) filter (where c.verdict = 'one step off') as one_step_off,
       count(*) filter (where c.verdict in ('more common than planned', 'rarer than planned',
                                            'Everest pick is common')) as to_review,
       prompt_in_play(c.prompt_id) as in_play_now
from tier_calibration c
group by c.prompt_id, c.pack, c.question_slug, c.question
order by to_review desc, correct_plays desc;

grant execute on function calibration_min_plays(), tier_rank(text), share_tier(real),
  prompt_in_play(bigint) to service_role;
grant select on tier_calibration, calibration_summary to service_role;
