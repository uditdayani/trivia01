-- Answer-matching checks for city questions in the Geography pack.
-- Run after loading supabase/data/geography.sql.
-- Each row: prompt slug, what the player typed, expected city (null = no match), expected correct?
do $$
declare
  t record;
  r record;
  n int := 0;
begin
  for t in
    select * from (values
      -- plain names, accents optional
      ('capitals-europe',         'London',          'London',            true),
      ('capitals-europe',         'paris',           'Paris',             true),
      ('capitals-south-america',  'Bogota',          'Bogotá',            true),
      ('capitals-europe',         'Chisinau',        'Chișinău',          true),
      -- old and English names
      ('capitals-europe',         'Kiev',            'Kyiv',              true),
      ('capitals-asia',           'Peking',          'Beijing',           true),
      ('capitals-asia',           'Nur-Sultan',      'Astana',            true),
      ('capitals-asia',           'Ulaanbaatar',     'Ulan Bator',        true),
      ('cities-india-1m',         'Bombay',          'Mumbai',            true),
      ('cities-india-1m',         'Bangalore',       'Bengaluru',         true),
      ('cities-india-1m',         'Calcutta',        'Kolkata',           true),
      ('cities-india-1m',         'Allahabad',       'Prayagraj',         true),
      ('cities-india-1m',         'Haora',           'Howrah',            true),
      ('cities-germany-500k',     'Köln',            'Cologne',           true),
      ('cities-europe-1m-not-capital', 'St Petersburg', 'Saint Petersburg', true),
      -- "<country> City" capitals answer to the country's name
      ('capitals-americas',       'Mexico',          'Mexico City',       true),
      ('capitals-americas',       'Panama',          'Panama City',       true),
      ('capitals-americas',       'Washington',      'Washington D.C.',   true),
      -- a name several cities share resolves to the one that's correct
      ('capitals-asia',           'Delhi',           'New Delhi',         true),
      ('cities-india-1m',         'Delhi',           'Delhi',             true),
      ('cities-india-1m',         'Hyderabad',       'Hyderabad',         true),
      ('cities-usa-1m',           'San Jose',        'San Jose, United States', true),
      ('capitals-americas',       'San Jose',        'San José',          true),
      -- real cities that aren't right for the question
      ('capitals-europe',         'Mexico City',     'Mexico City',       false),
      ('cities-usa-1m',           'Brooklyn',        'Brooklyn',          false),
      ('capitals-asia',           'Saigon',          'Ho Chi Minh City',  false),
      -- typos
      ('capitals-europe',         'Budapset',        'Budapest',          true),
      ('cities-japan-1m',         'Yokahama',        'Yokohama',          true),
      ('cities-india-1m',         'Banglore',        'Bengaluru',         true),
      ('capitals-americas',       'Ottowa',          'Ottawa',            true),
      -- countries and cities don't mix: a country is unknown in a city question and vice versa
      ('capitals-europe',         'France',          null,                null),
      ('landlocked',              'Paris',           null,                null),
      ('region-asia',             'Mexico',          'Mexico',            false),
      -- made-up names stay unknown
      ('capitals-europe',         'Atlantis',        null,                null)
    ) as v(prompt_slug, input, expected, correct)
  loop
    select m.* into r
    from prompts p, match_answer(p.id, t.input) m
    where p.slug = t.prompt_slug;

    if t.expected is null then
      if r.entity_id is not null then
        raise exception 'FAIL [%] "%": expected no match, got % (%, %)',
          t.prompt_slug, t.input, r.canonical_name, r.match_kind, r.score;
      end if;
    elsif r.entity_id is null or r.canonical_name <> t.expected or r.is_correct <> t.correct then
      raise exception 'FAIL [%] "%": expected % / correct=%, got % / correct=% (%, %)',
        t.prompt_slug, t.input, t.expected, t.correct, r.canonical_name, r.is_correct, r.match_kind, r.score;
    end if;
    n := n + 1;
    r := null;
  end loop;
  raise notice 'all % city cases passed', n;
end $$;
