-- Films join मेरा भारत's kinds of answer (Filmfare and National Award winners,
-- and films by star).
alter table entities drop constraint if exists entities_kind_check;
alter table entities add constraint entities_kind_check
  check (kind in ('country', 'city', 'player', 'state', 'river', 'place', 'language', 'person', 'film'));
alter table prompts drop constraint if exists prompts_answer_kind_check;
alter table prompts add constraint prompts_answer_kind_check
  check (answer_kind in ('country', 'city', 'player', 'state', 'river', 'place', 'language', 'person', 'film'));
