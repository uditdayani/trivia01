"""Cities for the Geography pack: the world's cities of 100,000+ people plus
every national capital, with the names players actually type.

Data: GeoNames (CC BY 4.0) via pipeline/refresh_cities.py. Populations are
GeoNames figures, usually within city limits, not metro areas, so questions
avoid big population thresholds that people judge by metro size.

Capitals come from the same country data as the rest of the pack (mledoze),
so "capital" means the same thing everywhere. A few seats of government that
players commonly name as the capital are accepted too (EXTRA_CAPITALS).
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

from build_geography import Country, norm

DATA = Path(__file__).parent / "data"

# official capital name (country data) -> GeoNames name, where they differ
CAPITAL_GEONAMES = {
    "St. George's": "Saint George's",
    "Astana": "Nur-Sultan",
    "South Tarawa": "Tarawa",
    "Palikir": "Palikir - National Government Center",
    "Naypyidaw": "Nay Pyi Taw",
    "Panama City": "Panamá",
    "City of San Marino": "San Marino",
    "Sana'a": "Sanaa",
}

# capitals missing from GeoNames' list: (name, latitude, longitude)
CAPITALS_NOT_IN_GEONAMES = {
    "PSE": ("Ramallah", 31.90, 35.20),
}

# seats of government, or cities widely named as the capital, accepted as
# capitals in capital questions (GeoNames name)
EXTRA_CAPITALS = {
    "BOL": ["La Paz"],          # seat of government; Sucre is the constitutional capital
    "NLD": ["The Hague"],       # seat of government; Amsterdam is the capital
    "MYS": ["Putrajaya"],       # administrative capital
    "BEN": ["Cotonou"],         # seat of government; Porto-Novo is the capital
    "SWZ": ["Mbabane"],         # executive capital; Lobamba is the royal and legislative capital
    "LKA": ["Colombo"],         # commercial capital, seat of many ministries
    "CIV": ["Abidjan"],         # economic capital; Yamoussoukro is the capital
}

# old, English and local names players type (GeoNames name, country cca2 -> names)
CITY_ALIASES: dict[tuple[str, str], list[str]] = {
    ("Mumbai", "IN"): ["Bombay"],
    ("Chennai", "IN"): ["Madras"],
    ("Kolkata", "IN"): ["Calcutta"],
    ("Bengaluru", "IN"): ["Bangalore"],
    ("Pune", "IN"): ["Poona"],
    ("Kanpur", "IN"): ["Cawnpore"],
    ("Vadodara", "IN"): ["Baroda"],
    ("Thiruvananthapuram", "IN"): ["Trivandrum"],
    ("Cochin", "IN"): ["Kochi"],
    ("Allahābād", "IN"): ["Allahabad", "Prayag"],
    ("Hāora", "IN"): ["Haora"],
    ("Pimpri", "IN"): ["Pimpri Chinchwad", "Pimpri"],
    ("Köln", "DE"): ["Koln", "Koeln"],
    ("Hannover", "DE"): ["Hannover"],
    ("Frankfurt am Main", "DE"): ["Frankfurt am Main"],
    ("Logan City", "AU"): ["Logan"],
    ("Gurgaon", "IN"): ["Gurugram"],
    ("Varanasi", "IN"): ["Benares", "Banaras"],
    ("Mysore", "IN"): ["Mysuru"],
    ("Visakhapatnam", "IN"): ["Vizag", "Vishakhapatnam"],
    ("New Delhi", "IN"): ["Delhi"],
    ("Beijing", "CN"): ["Peking"],
    ("Guangzhou", "CN"): ["Canton"],
    ("Nanjing", "CN"): ["Nanking"],
    ("Ho Chi Minh City", "VN"): ["Saigon", "HCMC"],
    ("Yangon", "MM"): ["Rangoon"],
    ("Kyiv", "UA"): ["Kiev"],
    ("Kharkiv", "UA"): ["Kharkov"],
    ("Odessa", "UA"): ["Odessa"],
    ("Chisinau", "MD"): ["Kishinev"],
    ("Almaty", "KZ"): ["Alma-Ata"],
    ("Nur-Sultan", "KZ"): ["Astana", "Akmola"],
    ("Ulan Bator", "MN"): ["Ulaanbaatar", "Ulanbaatar"],
    ("Dhaka", "BD"): ["Dacca"],
    ("Chittagong", "BD"): ["Chattogram"],
    ("Istanbul", "TR"): ["Constantinople"],
    ("Ankara", "TR"): ["Angora"],
    ("Saint Petersburg", "RU"): ["St Petersburg", "St. Petersburg", "Leningrad", "Petersburg"],
    ("Volgograd", "RU"): ["Stalingrad"],
    ("Mexico City", "MX"): ["Mexico", "Ciudad de Mexico", "CDMX"],
    ("Panamá", "PA"): ["Panama City", "Panama"],
    ("Guatemala City", "GT"): ["Guatemala"],
    ("Kuwait City", "KW"): ["Kuwait"],
    ("Washington, D.C.", "US"): ["Washington", "Washington DC", "DC"],
    ("New York City", "US"): ["New York", "NYC"],
    ("Los Angeles", "US"): ["LA"],
    ("Rome", "IT"): ["Roma"],
    ("Milan", "IT"): ["Milano"],
    ("Naples", "IT"): ["Napoli"],
    ("Turin", "IT"): ["Torino"],
    ("Florence", "IT"): ["Firenze"],
    ("Munich", "DE"): ["Munchen", "Muenchen"],
    ("Vienna", "AT"): ["Wien"],
    ("Prague", "CZ"): ["Praha"],
    ("Warsaw", "PL"): ["Warszawa"],
    ("Lisbon", "PT"): ["Lisboa"],
    ("Copenhagen", "DK"): ["Kobenhavn"],
    ("Brussels", "BE"): ["Bruxelles", "Brussel"],
    ("Antwerpen", "BE"): ["Antwerp"],
    ("Gent", "BE"): ["Ghent"],
    ("The Hague", "NL"): ["Den Haag"],
    ("Athens", "GR"): ["Athina"],
    ("Bucharest", "RO"): ["Bucuresti"],
    ("Belgrade", "RS"): ["Beograd"],
    ("Moscow", "RU"): ["Moskva"],
    ("Seoul", "KR"): ["Soul"],
    ("Sanaa", "YE"): ["Sana'a", "Sana"],
    ("Nay Pyi Taw", "MM"): ["Naypyidaw", "Naypyitaw"],
    ("Tarawa", "KI"): ["South Tarawa"],
    ("Palikir - National Government Center", "FM"): ["Palikir"],
    ("San Marino", "SM"): ["City of San Marino"],
    ("Saint George's", "GD"): ["St. George's", "St George's"],
    ("Cairo", "EG"): ["Al Qahirah"],
    ("Abu Dhabi", "AE"): ["Abu Zabi"],
    ("Kinshasa", "CD"): ["Leopoldville"],
    ("Harare", "ZW"): ["Salisbury"],
    ("Jakarta", "ID"): ["Batavia"],
    ("Tokyo", "JP"): ["Edo"],
}


# Parts of a bigger city that GeoNames lists as places of their own. They stay
# as known names (so typing them gets "not a correct answer", not "unknown"),
# but never count as cities in population or "biggest city" questions.
CITY_PARTS = {
    ("Brooklyn", "US"), ("Queens", "US"), ("Manhattan", "US"), ("The Bronx", "US"), ("Staten Island", "US"),
    ("Camayenne", "GN"), ("Soweto", "ZA"), ("Yono", "JP"), ("Najafgarh", "IN"), ("Shivaji Nagar", "IN"),
    ("Brent", "GB"), ("Islington", "GB"), ("City of Westminster", "GB"), ("Archway", "GB"), ("Bexley", "GB"),
}
# populations GeoNames has badly wrong (district or region figures); excluded
# from population questions
BAD_POPULATION = {("Nowrangapur", "IN"), ("Teni", "IN"), ("Tirunelveli", "IN"), ("Gorakhpur", "IN")}

# how a city is shown, where GeoNames uses an old name, a local spelling or
# transliteration marks players won't type (GeoNames name, country -> shown name).
# The GeoNames form stays an accepted spelling.
DISPLAY = {
    ("Bhubaneshwar", "IN"): "Bhubaneswar", ("Dehra Dūn", "IN"): "Dehradun",
    ("Allahābād", "IN"): "Prayagraj", ("Sūrat", "IN"): "Surat", ("Ludhiāna", "IN"): "Ludhiana",
    ("Thāne", "IN"): "Thane", ("Ghāziābād", "IN"): "Ghaziabad", ("Rājkot", "IN"): "Rajkot",
    ("Hāora", "IN"): "Howrah", ("Kalyān", "IN"): "Kalyan", ("Pimpri", "IN"): "Pimpri-Chinchwad",
    ("Köln", "DE"): "Cologne", ("Hannover", "DE"): "Hanover", ("Frankfurt am Main", "DE"): "Frankfurt",
    ("Rostov-na-Donu", "RU"): "Rostov-on-Don", ("Nizhniy Novgorod", "RU"): "Nizhny Novgorod",
    ("Odessa", "UA"): "Odesa",
    ("Cochin", "IN"): "Kochi", ("Gurgaon", "IN"): "Gurugram", ("Mysore", "IN"): "Mysuru",
}


@dataclass
class City:
    slug: str          # "city-<geonames id>" or "city-<country>-capital" when synthesised
    name: str          # how it's shown
    geonames_name: str
    country: Country
    pop: int
    lat: float
    lon: float
    capital: bool = False
    part: bool = False         # a district of a bigger city, see CITY_PARTS
    pop_ok: bool = True        # population usable for population questions
    aliases: list[str] = field(default_factory=list)


def load_cities(countries: list[Country]) -> list[City]:
    raw = json.loads((DATA / "cities.json").read_text(encoding="utf-8"))
    known = {(r["name"], r["country"]) for r in raw}
    stale = [k for k in [*CITY_ALIASES, *DISPLAY, *CITY_PARTS, *BAD_POPULATION] if k not in known]
    if stale:
        raise SystemExit(f"cities.py names no city in cities.json: {stale}")
    by_cc2 = {c.raw["cca2"]: c for c in countries}
    cities: dict[int, City] = {}
    for r in raw:
        country = by_cc2.get(r["country"])
        if not country:
            continue  # territories (Hong Kong, Puerto Rico...) aren't in the country list
        if r["pop"] < 100_000 and r["code"] not in ("PPLC",):
            continue  # small places are only kept when they're a capital
        key = (r["name"], r["country"])
        cities[r["id"]] = City(f"city-{r['id']}", r["name"], r["name"], country, r["pop"], r["lat"], r["lon"],
                               part=key in CITY_PARTS, pop_ok=key not in CITY_PARTS and key not in BAD_POPULATION)

    # capitals, from the country data
    for country in countries:
        names = list(country.raw.get("capital") or []) + EXTRA_CAPITALS.get(country.code, [])
        for official in names:
            gname = CAPITAL_GEONAMES.get(official, official)
            match = [c for c in cities.values() if c.country is country and norm(c.geonames_name) == norm(gname)]
            if not match:
                # a capital under 100,000 people that GeoNames doesn't mark as PPLC
                match = [City(f"city-{r['id']}", r["name"], r["name"], country, r["pop"], r["lat"], r["lon"])
                         for r in raw if r["country"] == country.raw["cca2"] and norm(r["name"]) == norm(gname)]
                for m in match:
                    cities[int(m.slug.split("-")[1])] = m
            if not match and country.code in CAPITALS_NOT_IN_GEONAMES:
                n, lat, lon = CAPITALS_NOT_IN_GEONAMES[country.code]
                synth = City(f"city-{country.code.lower()}-capital", n, n, country, 0, lat, lon)
                cities[-len(cities) - 1] = synth
                match = [synth]
            if not match:
                raise SystemExit(f"capital {official} of {country.name} not found in cities.json")
            best = max(match, key=lambda c: c.pop)
            best.capital = True
            if official != best.name and official not in EXTRA_CAPITALS.get(country.code, []):
                best.aliases.append(best.name)
                best.name = official  # show the capital as the country data names it

    for c in cities.values():
        shown = DISPLAY.get((c.geonames_name, c.country.raw["cca2"]))
        if shown and not c.capital:
            c.aliases.append(c.name)
            c.name = shown

    # A name shared by several kept cities keeps its plain form for the capital
    # (or, if none is a capital, the biggest); the others get their country,
    # e.g. "London" and "London, Canada", "Hyderabad" and "Hyderabad, Pakistan".
    out = list(cities.values())
    groups: dict[str, list[City]] = {}
    for c in out:
        groups.setdefault(norm(c.name), []).append(c)
    for group in groups.values():
        group.sort(key=lambda c: (not c.capital, -c.pop))
        for c in group:
            plain = c.name
            if c is not group[0]:
                c.name = f"{plain}, {c.country.name}"
            extra = CITY_ALIASES.get((c.geonames_name, c.country.raw["cca2"]), [])
            c.aliases = list(dict.fromkeys([plain, c.geonames_name, *c.aliases, *extra]))
    return sorted(out, key=lambda c: (-c.pop, c.name))


def biggest_place(countries: list[Country]) -> dict[str, tuple[str, int]]:
    """Each country's most populous place from the full GeoNames list (towns under
    100,000 included), skipping districts that are part of a bigger city."""
    top = json.loads((DATA / "top_places.json").read_text(encoding="utf-8"))
    out: dict[str, tuple[str, int]] = {}
    for country in countries:
        cc2 = country.raw["cca2"]
        for name, pop, _code in top.get(cc2, []):
            if (name, cc2) not in CITY_PARTS:
                out[country.code] = (name, pop)
                break
    return out


def capital_is_biggest(c: City, biggest: dict[str, tuple[str, int]]) -> bool:
    name, pop = biggest.get(c.country.code, ("", 0))
    return norm(name) == norm(c.geonames_name) or c.pop >= pop


# Kuala Lumpur is Malaysia's biggest city; GeoNames overstates Kota Bharu
NOT_SMALLER_THAN_BIGGEST = {"Kuala Lumpur"}


@dataclass
class CityPrompt:
    slug: str
    theme: str
    text: str
    answers: list[City]


def build_city_prompts(countries: list[Country], cities: list[City]) -> list[CityPrompt]:
    caps = [c for c in cities if c.capital]
    real = [c for c in cities if not c.part and c.pop_ok]
    biggest = biggest_place(countries)

    def region(c: City) -> str:
        return c.country.raw["region"]

    def sub(c: City) -> str:
        return c.country.raw.get("subregion", "")

    def plain(c: City) -> str:
        return c.name.split(", ")[0]

    P: list[CityPrompt] = []

    def add(slug: str, theme: str, text: str, answers: list[City]) -> None:
        P.append(CityPrompt(slug, theme, text, answers))

    t = "capital-cities"
    add("capitals-europe", t, "Name a capital city in Europe", [c for c in caps if region(c) == "Europe"])
    add("capitals-africa", t, "Name a capital city in Africa", [c for c in caps if region(c) == "Africa"])
    add("capitals-asia", t, "Name a capital city in Asia", [c for c in caps if region(c) == "Asia"])
    add("capitals-americas", t, "Name a capital city in the Americas", [c for c in caps if region(c) == "Americas"])
    add("capitals-south-america", t, "Name a capital city in South America",
        [c for c in caps if sub(c) == "South America"])
    add("capitals-south-of-equator", t, "Name a capital city south of the equator", [c for c in caps if c.lat < 0])
    for letter in "BMS":
        add(f"capitals-starts-{letter.lower()}", t, f"Name a capital city that starts with {letter}",
            [c for c in caps if any(norm(a).startswith(letter.lower()) for a in [plain(c)])])
    add("capitals-two-words", t, "Name a capital city with two or more words in its name",
        [c for c in caps if " " in plain(c)])
    add("capitals-not-biggest", t, "Name a capital city that isn't its country's biggest city",
        [c for c in caps if not capital_is_biggest(c, biggest) and plain(c) not in NOT_SMALLER_THAN_BIGGEST])
    add("capitals-share-name", t, "Name a capital city that shares its name with its country, like Mexico City",
        [c for c in caps if norm(c.country.name) in norm(plain(c)) or norm(plain(c)) in norm(c.country.name)])

    t = "cities"
    add("cities-india-1m", t, "Name an Indian city with over 1 million people",
        [c for c in real if c.country.code == "IND" and c.pop >= 1_000_000])
    add("cities-usa-1m", t, "Name a US city with over 1 million people",
        [c for c in real if c.country.code == "USA" and c.pop >= 1_000_000])
    add("cities-brazil-1m", t, "Name a Brazilian city with over 1 million people",
        [c for c in real if c.country.code == "BRA" and c.pop >= 1_000_000])
    add("cities-japan-1m", t, "Name a Japanese city with over 1 million people",
        [c for c in real if c.country.code == "JPN" and c.pop >= 1_000_000])
    add("cities-germany-500k", t, "Name a German city with over 500,000 people",
        [c for c in real if c.country.code == "DEU" and c.pop >= 500_000])
    add("cities-africa-1m", t, "Name an African city with over 1 million people",
        [c for c in real if region(c) == "Africa" and c.pop >= 1_000_000])
    add("cities-europe-1m-not-capital", t, "Name a city of over 1 million people in a European country, not a capital",
        [c for c in real if region(c) == "Europe" and c.pop >= 1_000_000 and not c.capital])
    add("cities-australia-100k", t, "Name an Australian city with over 100,000 people",
        [c for c in real if c.country.code == "AUS" and c.pop >= 100_000])
    return P
