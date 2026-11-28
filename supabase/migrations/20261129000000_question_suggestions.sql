-- Players can suggest questions for future puzzles. Suggestions are only ever
-- read by you (Supabase table editor or the review view below); nothing is
-- shown to other players. Review by setting status to 'accepted' or
-- 'rejected' and, if you like, leaving a note.

create table question_suggestions (
  id              bigint generated always as identity primary key,
  pack_id         smallint not null references packs(id),
  question        text not null check (char_length(question) between 10 and 200),
  example_answers text[] not null default '{}'
                  check (cardinality(example_answers) <= 5),
  credit_name     text check (credit_name is null or char_length(credit_name) <= 40),
  -- the anonymous player cookie, used only to limit how many one player sends
  player_id       uuid,
  status          text not null default 'new' check (status in ('new', 'accepted', 'rejected')),
  review_note     text,
  created_at      timestamptz not null default now()
);
create index on question_suggestions (status, created_at desc);
create index on question_suggestions (player_id, created_at desc);
alter table question_suggestions enable row level security;
grant select, insert, update on question_suggestions to service_role;

-- Newest unreviewed first, with the pack name instead of its id.
create view suggestion_review with (security_invoker = true) as
select s.id, p.slug as pack, s.question, s.example_answers, s.credit_name,
       s.status, s.review_note, s.created_at
from question_suggestions s
join packs p on p.id = s.pack_id
order by (s.status = 'new') desc, s.created_at desc;
grant select on suggestion_review to service_role;
