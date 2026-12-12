-- Answer-matching checks for the मेरा भारत (Mera Bharat) pack.
-- Run after loading supabase/data/mera_bharat.sql.
-- Each row: prompt slug, what the player typed, expected answer (null = no match), expected correct?
do $$
declare
  t record;
  r record;
  n int := 0;
begin
  for t in
    select * from (values
      -- states: old names, short forms, UTs
      ('mb-state-or-ut',          'Orissa',              'Odisha',                     true),
      ('mb-state-or-ut',          'UP',                  'Uttar Pradesh',              true),
      ('mb-state-or-ut',          'Pondicherry',         'Puducherry',                 true),
      ('mb-state-or-ut',          'Maharastra',          'Maharashtra',                true),
      ('mb-coastal',              'Daman',               'Dadra and Nagar Haveli and Daman and Diu', true),
      ('mb-coastal',              'Bihar',               'Bihar',                      false),
      ('mb-coastal',              'Mumbai',              null,                         null),
      -- capitals: seasonal ones count; a city that isn't one is real but wrong
      ('mb-state-capital',        'Nagpur',              'Nagpur',                     true),
      ('mb-state-capital',        'Bangalore',           'Bengaluru',                  true),
      ('mb-state-capital',        'Trivandrum',          'Thiruvananthapuram',         true),
      ('mb-state-capital',        'Bhubaneshwar',        'Bhubaneswar',                true),
      ('mb-state-capital',        'Panjim',              'Panaji',                     true),
      ('mb-state-capital',        'Pune',                'Pune',                       false),
      ('mb-state-capital',        'Kerala',              null,                         null),
      -- rivers
      ('mb-bay-of-bengal',        'Cauvery',             'Kaveri',                     true),
      ('mb-bay-of-bengal',        'Ganges',              'Ganga',                      true),
      ('mb-bay-of-bengal',        'Narmada',             'Narmada',                    false),
      ('mb-arabian-sea',          'Tapti',               'Tapi',                       true),
      ('mb-ganga-tributary',      'Yamuna',              'Yamuna',                     true),
      ('mb-ganga-tributary',      'Sarayu',              'Ghaghara',                   true),
      -- heritage, by any common name
      ('mb-unesco',               'Qutub Minar',         'Qutb Minar',                 true),
      ('mb-unesco',               'Konark',              'Sun Temple, Konark',         true),
      ('mb-unesco',               'Victoria Terminus',   'Chhatrapati Shivaji Terminus', true),
      ('mb-unesco',               'Darjeeling Himalayan Railway', 'Mountain Railways of India', true),
      ('mb-unesco',               'Golden Temple',       'Golden Temple',              false),
      ('mb-unesco',               'Gateway of India',    'Gateway of India',           false),
      -- languages
      ('mb-scheduled-language',   'Oriya',               'Odia',                       true),
      ('mb-scheduled-language',   'Bangla',              'Bengali',                    true),
      ('mb-scheduled-language',   'English',             'English',                    false),
      ('mb-classical-language',   'Hindi',               'Hindi',                      false),
      ('mb-classical-language',   'Pali',                'Pali',                       true),
      -- people: full names, initials, surnames, nicknames, common wrong guesses
      ('mb-bharat-ratna',         'Sachin Tendulkar',    'Sachin Tendulkar',           true),
      ('mb-bharat-ratna',         'Tendulkar',           'Sachin Tendulkar',           true),
      ('mb-bharat-ratna',         'APJ Abdul Kalam',     'A. P. J. Abdul Kalam',       true),
      ('mb-bharat-ratna',         'Abdul Kalam',         'A. P. J. Abdul Kalam',       true),
      ('mb-bharat-ratna',         'CV Raman',            'C. V. Raman',                true),
      ('mb-bharat-ratna',         'Sardar Patel',        'Vallabhbhai Patel',          true),
      ('mb-bharat-ratna',         'Mahatma Gandhi',      'Mahatma Gandhi',             false),
      ('mb-bharat-ratna',         'Netaji',              'Subhas Chandra Bose',        false),
      ('mb-bharat-ratna',         'Lata Mangeshkr',      'Lata Mangeshkar',            true),
      ('mb-prime-minister',       'Indira Gandhi',       'Indira Gandhi',              true),
      ('mb-prime-minister',       'Modi',                'Narendra Modi',              true),
      ('mb-prime-minister',       'Gulzarilal Nanda',    'Gulzarilal Nanda',           true),
      ('mb-prime-minister',       'Abdul Kalam',         'A. P. J. Abdul Kalam',       false),
      ('mb-olympic-individual',   'Neeraj Chopra',       'Neeraj Chopra',              true),
      ('mb-olympic-individual',   'PV Sindhu',           'P. V. Sindhu',               true),
      ('mb-olympic-individual',   'Milkha Singh',        'Milkha Singh',               false),
      ('mb-olympic-individual',   'PT Usha',             'P. T. Usha',                 false),
      -- cities by state: renamed cities by either name, nicknames, suburbs and traps
      ('mb-cities-maharashtra',   'Ahmednagar',          'Ahilyanagar',                true),
      ('mb-cities-maharashtra',   'Aurangabad',          'Aurangabad',                 true),
      ('mb-cities-maharashtra',   'Sambhajinagar',       'Aurangabad',                 true),
      ('mb-cities-maharashtra',   'Borivli',             'Borivli',                    false),
      ('mb-cities-karnataka',     'Gulbarga',            'Kalaburagi',                 true),
      ('mb-cities-karnataka',     'KGF',                 'Kolar Gold Fields',          true),
      ('mb-cities-karnataka',     'Mysore',              'Mysuru',                     true),
      ('mb-cities-uttar-pradesh', 'Faizabad',            'Ayodhya',                    true),
      ('mb-cities-uttar-pradesh', 'Allahabad',           'Prayagraj',                  true),
      ('mb-cities-uttar-pradesh', 'Aligarh',             'Aligarh',                    true),
      ('mb-cities-haryana',       'Gurgaon',             'Gurugram',                   true),
      ('mb-cities-punjab',        'Chandigarh',          'Chandigarh',                 false),
      ('mb-cities-tamil-nadu',    'Tanjore',             'Thanjavur',                  true),
      ('mb-cities-west-bengal',   'Malda',               'English Bazar',              true),
      ('mb-cities-telangana',     'Pune',                'Pune',                       false),
      -- films: release titles, short forms, same title for different films
      ('mb-films-srk',            'Kabhi Khushi Kabhie Gham', 'Kabhi Khushi Kabhie Gham', true),
      ('mb-films-srk',            'K3G',                 'Kabhi Khushi Kabhie Gham',   true),
      ('mb-films-srk',            'DDLJ',                'Dilwale Dulhania Le Jayenge', true),
      ('mb-films-srk',            'Rocketry',            'Rocketry: The Nambi Effect', true),
      ('mb-films-srk',            'Sholay',              'Sholay',                     false),
      ('mb-films-amitabh',        'Sholay',              'Sholay',                     true),
      ('mb-films-amitabh',        'Brahmastra',          'Brahmāstra Part One: Shiva', true),
      ('mb-films-amitabh',        'The Great Gatsby',    'The Great Gatsby',           true),
      ('mb-films-aamir',          '3 Idiots',            '3 Idiots',                   true),
      ('mb-films-aamir',          'Lagan',               'Lagaan',                     true),
      ('mb-films-rajinikanth',    'Enthiran',            'Enthiran',                   true),
      ('mb-filmfare-best-film',   'Sholay',              'Sholay',                     false),
      -- kinds stay apart: a state isn't a river, a river isn't a person
      ('mb-bay-of-bengal',        'Krishna',             'Krishna',                    true),
      ('mb-state-or-ut',          'Ganga',               null,                         null),
      ('mb-bharat-ratna',         'Atlantis',            null,                         null)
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
  raise notice 'all % Mera Bharat cases passed', n;
end $$;
