"""Builds the मेरा भारत (Mera Bharat) pack: Indian general knowledge.

Facts come from mera_bharat_data.py (hand-curated official lists) and, for
cities, from GeoNames via cities.py, as for Geography. Tiers come from
data/mera-bharat_tiers.json. Writes supabase/data/mera_bharat.sql and a review
file in pipeline/out.

    python pipeline/build_mera_bharat.py
"""

from __future__ import annotations

import csv
import re
from pathlib import Path

import mera_bharat_data as D
import json
from build_geography import difficulty, load as load_countries, norm, q, strip_accents
from cities import load_cities
from familiarity import familiarity
from tiers import assign_tiers, load_ratings

PACK = "mera-bharat"
PACK_NAME = "मेरा भारत"
MIN_ANSWERS = 10
ROOT = Path(__file__).parent.parent
SQL_OUT = ROOT / "supabase" / "data" / "mera_bharat.sql"
MD_OUT = Path(__file__).parent / "out" / "mera_bharat_prompts.md"


class Entity:
    def __init__(self, kind: str, name: str, aliases: list[str], pop: float, slug: str,
                 initials: str | None = None, surname: str | None = None):
        self.kind, self.name, self.aliases, self.pop, self.slug = kind, name, aliases, pop, slug
        self.initials, self.surname = initials, surname


def slugify(kind: str, name: str) -> str:
    return f"{kind}-" + re.sub(r"[^a-z0-9]+", "-", norm(name)).strip("-")


def fam(name: str, aliases: list[str]) -> float:
    names = [a for a in aliases if a.isascii() and len(a) > 3] or [name]
    return max(0.1, round(familiarity(name, names), 3))


def person_parts(name: str) -> tuple[str | None, str | None]:
    """'A. P. J. Abdul Kalam' -> ('apja', 'kalam')."""
    if name in D.SURNAME and D.SURNAME[name] is None:
        return None, None
    toks = [t for t in norm(name.replace(".", " ")).split() if t]
    if len(toks) < 2:
        return None, None
    surname = D.SURNAME.get(name) or toks[-1]
    first = toks[: len(toks) - len(surname.split())]
    return "".join(t[0] for t in first) or None, surname


def city_name(geonames: str) -> str:
    base = strip_accents(geonames.split(", ")[0])
    return D.CITY_RENAMES.get(base, base)


def city_states(india) -> dict[str, list]:
    """state -> its 100,000+ cities (reliable population, not a suburb), via GeoNames regions."""
    rows = {}
    for line in (Path(__file__).parent / "data" / "cities.json").read_text(encoding="utf-8").splitlines():
        line = line.strip().rstrip(",")
        if line.startswith("{"):
            r = json.loads(line)
            rows[r["id"]] = r["admin"]
    region = lambda c: rows[int(c.slug.split("-")[1])]  # noqa: E731
    code = {region(c): D.STATE_ANCHORS[c.mb_name] for c in india if c.mb_name in D.STATE_ANCHORS}
    missing = set(D.STATE_ANCHORS.values()) - set(code.values())
    if missing:
        raise SystemExit(f"no anchor city found for {missing}")
    out: dict[str, list] = {}
    for c in india:
        state = code.get(region(c))
        if state and c.pop_ok and c.mb_name not in D.SUBURBS:
            out.setdefault(state, []).append(c)
    return out


def build_entities():
    ents: dict[tuple[str, str], Entity] = {}

    def add(kind, name, aliases, pop=None, **kw):
        e = Entity(kind, name, aliases, pop if pop is not None else fam(name, aliases), slugify(kind, name), **kw)
        ents[(kind, name)] = e

    for name, al in D.STATES:
        add("state", name, al)
    for name, al in D.RIVERS:
        add("river", name, al)
    for name, al in D.UNESCO_SITES + D.NOT_UNESCO:
        add("place", name, al)
    for name, al in D.LANGUAGES:
        add("language", name, al)
    for name, al in D.PEOPLE:
        ini, sur = person_parts(name)
        add("person", name, al, initials=ini, surname=sur)

    # cities: India's places from GeoNames (100,000+ people), plus small capitals.
    # Names drop GeoNames' accents (Aligarh, not Alīgarh) and use current official
    # names; same-named cities in two states are one answer ("Aurangabad").
    countries = load_countries()
    india = [c for c in load_cities(countries) if c.country.code == "IND" and not c.part]
    city_pop: dict[str, int] = {}
    for c in india:
        c.mb_name = city_name(c.name)
        name = c.mb_name
        if ("city", name) in ents:
            city_pop[name] = max(city_pop.get(name, 0), c.pop if c.pop_ok else 0)
            continue
        old = {c.name.split(", ")[0], strip_accents(c.name.split(", ")[0]), *c.aliases}
        al = sorted({a for a in old if a != name} | set(D.CITY_EXTRA_ALIASES.get(name, [])))
        add("city", name, al, pop=max(0.1, round(familiarity(name, [name]), 3)))
        city_pop[name] = c.pop if c.pop_ok else 0
    for name, al, pop in D.EXTRA_PLACES:
        if ("city", name) not in ents:
            add("city", name, al)
            city_pop[name] = pop
    return ents, city_pop, india


def answer_sets(ents, city_pop, india) -> dict[str, set[str]]:
    names = lambda kind: {n for (k, n) in ents if k == kind}  # noqa: E731
    ratings_geo = load_ratings("geography")
    sets = {
        "states_all": names("state"),
        "coastal": D.COASTAL,
        "capitals": D.STATE_CAPITALS,
        "city_1m": {c.name.split(", ")[0] for c in india if c.pop_ok and c.pop >= 1_000_000},
        "bay": D.BAY_OF_BENGAL,
        "arabian": D.ARABIAN_SEA,
        "ganga": D.GANGA_TRIBUTARIES,
        "unesco": {n for n, _ in D.UNESCO_SITES},
        "scheduled": D.SCHEDULED_LANGUAGES,
        "classical": D.CLASSICAL_LANGUAGES,
        "bharat_ratna": D.BHARAT_RATNA,
        "pms": D.PRIME_MINISTERS,
        "olympics": D.OLYMPIC_INDIVIDUAL,
    }
    # sanity checks on the hand-made lists
    assert len(D.STATES) == 36, "28 states and 8 union territories"
    assert len(D.UNESCO_SITES) == 44, "44 World Heritage Sites as of 2025"
    assert len(D.SCHEDULED_LANGUAGES) == 22
    assert len(D.BHARAT_RATNA) == 53, "53 Bharat Ratna recipients to 2024"
    assert len(D.PRIME_MINISTERS) == 15
    _ = ratings_geo
    return sets


# ---------------------------------------------------------------- automatic tiers
# For long lists, tiers start from fame (how many Wikipedias cover a film or a
# person; how familiar a city's name is): the most famous tenth are what
# everyone says first, the least famous are the long tail. Hand ratings in the
# tiers file override this, and each question names its snow leopards there.
BANDS = [("Wycheproof", 0.10), ("Fuji", 0.25), ("Mont Blanc", 0.45), ("Kilimanjaro", 0.70)]


def auto_ratings(answers: list[str], fame: dict[str, float], hand: dict[str, list[str]],
                 auto_everest: list[str] | None = None) -> dict[str, list[str]]:
    fixed = {n for names in hand.values() for n in names}
    ranked = sorted((a for a in answers if a not in fixed), key=lambda a: (-fame.get(a, 0), a))
    out: dict[str, list[str]] = {t: list(v) for t, v in hand.items()}
    n = len(answers)
    for i, a in enumerate(ranked):
        # position among all answers, counting hand-placed ones as already taken
        share = (i + 1) / max(n, 1)
        tier = next((t for t, cut in BANDS if share <= cut), "Aconcagua")
        out.setdefault(tier, []).append(a)
    if not out.get("Everest") and auto_everest:
        for a in auto_everest:
            for names in out.values():
                if a in names:
                    names.remove(a)
        out["Everest"] = list(auto_everest)
    if not out.get("Wycheproof") and ranked:
        top = ranked[0]
        for names in out.values():
            if top in names:
                names.remove(top)
        out["Wycheproof"] = [top]
    return {t: v for t, v in out.items() if v}


def surprisingly_big(cities: list, fame: dict[str, float]) -> list[str]:
    """Big cities with unfamiliar names: correct, but few would think of them."""
    by_pop = sorted(cities, key=lambda c: -c.pop)
    big = by_pop[: max(3, len(by_pop) * 2 // 5)]
    median_fame = sorted(fame.values())[len(fame) // 2]
    picks = [c.mb_name for c in big if fame.get(c.mb_name, 0) < median_fame]
    return picks[:2] or [by_pop[len(by_pop) // 3].mb_name]


def wikidata(name: str) -> list[dict] | None:
    path = Path(__file__).parent / "data" / "wikidata" / f"{name}.json"
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))["items"]


def wd_popularity(sitelinks: int) -> float:
    import math
    return round(max(0.1, math.log10(1 + sitelinks) * 2), 3)


def main() -> None:
    ents, city_pop, india = build_entities()
    sets = answer_sets(ents, city_pop, india)
    ratings = load_ratings(PACK)

    kept, dropped = [], []
    for slug, theme, kind, text, key in D.QUESTIONS:
        answers = sorted(sets[key])
        missing = [a for a in answers if (kind, a) not in ents]
        if missing:
            raise SystemExit(f"{slug}: no {kind} called {missing}")
        if len(answers) < MIN_ANSWERS:
            dropped.append((slug, len(answers)))
            continue
        if slug not in ratings:
            raise SystemExit(f"{slug}: no tiers in data/{PACK}_tiers.json")
        tiers = assign_tiers(ratings[slug], answers, slug)
        kept.append((slug, theme, kind, text, answers, tiers))

    # ---- generated questions: cities by state, and Wikidata lists
    by_alias: dict[tuple[str, str], Entity] = {}
    for e in ents.values():
        for a in [e.name, *e.aliases]:
            by_alias.setdefault((e.kind, norm(a)), e)
    by_qid: dict[str, Entity] = {}

    def wd_entity(kind: str, item: dict) -> Entity:
        """The entity for a Wikidata item: an existing one with the same name, or a new one."""
        if item["id"] in by_qid:
            return by_qid[item["id"]]
        e = None
        if kind != "film":  # people and places with the same name are the same one
            e = by_alias.get((kind, norm(item["name"])))
        if e is None:
            name = item["name"]
            if (kind, name) in ents:  # a different film with the same title
                name = f"{name} ({item['year']})" if item.get("year") else f"{name} ({item['id']})"
            aliases = [a for a in item["aliases"] if 2 < len(a) <= 60]
            # plain-letter and short forms: "Brahmastra" for "Brahmāstra Part One: Shiva"
            short = re.split(r":| Part (?:One|Two|1|2)\b", item["name"])[0].strip()
            aliases += [strip_accents(item["name"]), short, strip_accents(short)] if len(short) >= 4 else [strip_accents(item["name"])]
            if name != item["name"]:
                aliases.append(item["name"])
            ini, sur = person_parts(name) if kind == "person" else (None, None)
            e = Entity(kind, name, aliases, wd_popularity(item["fame"]), f"{kind}-{item['id'].lower()}",
                       initials=ini, surname=sur)
            ents[(kind, name)] = e
            for a in [e.name, *e.aliases]:
                by_alias.setdefault((kind, norm(a)), e)
        else:
            e.aliases = sorted(set(e.aliases) | {a for a in item["aliases"] if 2 < len(a) <= 60} - {e.name})
        by_qid[item["id"]] = e
        return e

    generated = []  # (slug, theme, kind, text, answers, fame, auto_everest)
    states = city_states(india)
    for state in D.STATE_CITY_QUESTIONS:
        cs = states.get(state, [])
        names = sorted({c.mb_name for c in cs})
        # bigger cities are the ones people name first
        fame: dict[str, float] = {}
        for c in cs:
            fame[c.mb_name] = max(fame.get(c.mb_name, 0), c.pop)
        slug = "mb-cities-" + re.sub(r"[^a-z]+", "-", state.lower()).strip("-")
        generated.append((slug, "state-cities", "city", f"Name a city in {state} with 100,000+ people",
                          names, fame, surprisingly_big(cs, fame)))
    skipped = []
    for slug, theme, kind, text, file, (lo, hi) in D.WIKIDATA_QUESTIONS:
        items = wikidata(file)
        if items is None:
            skipped.append(f"{slug}: not fetched yet")
            continue
        if not lo <= len(items) <= hi:
            skipped.append(f"{slug}: {len(items)} items, expected {lo}-{hi}")
            continue
        if kind == "film":
            items = [dict(it, name=D.FILM_TITLES.get(it["name"], it["name"]),
                          aliases=it["aliases"] + ([it["name"]] if it["name"] in D.FILM_TITLES else []))
                     for it in items
                     if it["name"] not in D.FILM_EXCLUDE and (it["year"] or 0) <= D.FILM_LAST_YEAR
                     and it["year"] is not None]
        fame, names = {}, []
        for it in items:
            e = wd_entity(kind, it)
            names.append(e.name)
            fame[e.name] = max(fame.get(e.name, 0), it["fame"])
        generated.append((slug, theme, kind, text, sorted(set(names)), fame, None))

    for slug, theme, kind, text, answers, fame, auto_ev in generated:
        if len(answers) < MIN_ANSWERS:
            dropped.append((slug, len(answers)))
            continue
        rating = auto_ratings(answers, fame, ratings.get(slug, {}), auto_ev)
        tiers = assign_tiers(rating, answers, slug)
        kept.append((slug, theme, kind, text, answers, tiers))
    for s in skipped:
        print("skipped", s)

    E = list(ents.values())
    L: list[str] = []
    L.append("-- Generated by pipeline/build_mera_bharat.py. Do not edit by hand.")
    L.append("-- Facts: hand-curated official lists in pipeline/mera_bharat_data.py.")
    L.append("-- City data: GeoNames (geonames.org), CC BY 4.0, via all-the-cities.")
    L.append("begin;")
    L.append(f"insert into packs (slug, name) values ({q(PACK)}, {q(PACK_NAME)}) "
             "on conflict (slug) do update set name = excluded.name;")
    L.append("")
    L.append("insert into entities (pack_id, slug, canonical_name, popularity, kind, initials, surname)")
    L.append("select p.id, v.slug, v.name, v.pop, v.kind, v.ini, v.sur from packs p, (values")
    L.append(",\n".join(
        f"  ({q(e.slug)}, {q(e.name)}, {e.pop}, {q(e.kind)}, "
        f"{q(e.initials) if e.initials else 'null'}, {q(e.surname) if e.surname else 'null'})"
        for e in E))
    L.append(f") as v(slug, name, pop, kind, ini, sur) where p.slug = {q(PACK)}")
    L.append("on conflict (pack_id, slug) do update set canonical_name = excluded.canonical_name,")
    L.append("  popularity = excluded.popularity, kind = excluded.kind,")
    L.append("  initials = excluded.initials, surname = excluded.surname;")
    L.append("")
    L.append("delete from entity_aliases where entity_id in (")
    L.append(f"  select e.id from entities e join packs p on p.id = e.pack_id where p.slug = {q(PACK)});")
    L.append("insert into entity_aliases (entity_id, alias_normalized)")
    L.append("select distinct e.id, normalize_answer(v.alias) from (values")
    L.append(",\n".join(f"  ({q(e.slug)}, {q(a)})" for e in E for a in [e.name, *e.aliases]))
    L.append(f") as v(slug, alias) join entities e on e.slug = v.slug join packs p on p.id = e.pack_id and p.slug = {q(PACK)}")
    L.append("where normalize_answer(v.alias) <> '' on conflict do nothing;")
    L.append("")
    L.append("insert into prompts (pack_id, slug, theme, text, difficulty, time_limit_s, answer_kind)")
    L.append("select p.id, v.slug, v.theme, v.text, v.difficulty, 30, v.kind from packs p, (values")
    L.append(",\n".join(f"  ({q(s)}, {q(t)}, {q(x)}, {difficulty(len(a))}, {q(k)})"
                        for s, t, k, x, a, _ in kept))
    L.append(f") as v(slug, theme, text, difficulty, kind) where p.slug = {q(PACK)}")
    L.append("on conflict (slug) do update set theme = excluded.theme, text = excluded.text,")
    L.append("  difficulty = excluded.difficulty, answer_kind = excluded.answer_kind;")
    L.append("-- questions no longer built are retired: kept for past results, never scheduled again")
    L.append(f"update prompts set retired = (slug not in ({', '.join(q(s) for s, *_ in kept)}))")
    L.append(f"where pack_id = (select id from packs where slug = {q(PACK)});")
    L.append("")
    L.append("create temp table _new_answers (prompt_slug text, entity_slug text, w real, tier text, points smallint) on commit drop;")
    L.append("insert into _new_answers values")
    rows = []
    for s, _, k, _, answers, tiers in kept:
        for a in answers:
            e = ents[(k, a)]
            rows.append(f"  ({q(s)}, {q(e.slug)}, {e.pop}, {q(tiers[a][0])}, {tiers[a][1]})")
    L.append(",\n".join(rows) + ";")
    L.append("insert into answers (prompt_id, entity_id, seed_weight, tier, points)")
    L.append("select pr.id, e.id, n.w, n.tier, n.points from _new_answers n")
    L.append("join prompts pr on pr.slug = n.prompt_slug")
    L.append(f"join entities e on e.slug = n.entity_slug join packs p on p.id = e.pack_id and p.slug = {q(PACK)}")
    L.append("-- questions someone could be playing right now keep today's answers and points")
    L.append("where not prompt_in_play(pr.id)")
    L.append("on conflict (prompt_id, entity_id) do update")
    L.append("  set seed_weight = excluded.seed_weight, tier = excluded.tier, points = excluded.points;")
    L.append("-- remove answers that no longer qualify (unless a player already gave them)")
    L.append("delete from answers a using prompts pr, entities e")
    L.append("where a.prompt_id = pr.id and a.entity_id = e.id")
    L.append(f"  and pr.pack_id = (select id from packs where slug = {q(PACK)})")
    L.append("  and not exists (select 1 from _new_answers n where n.prompt_slug = pr.slug and n.entity_slug = e.slug)")
    L.append("  and not exists (select 1 from submissions s where s.answer_id = a.id)")
    L.append("  and not prompt_in_play(pr.id);")
    L.append("commit;")
    L.append("-- plan today too, if nobody has a puzzle yet (the pack's first day)")
    L.append(f"select schedule_puzzles({q(PACK)}, current_date, 1) as today_planned;")
    L.append("-- re-plan the days after today so new questions join the rotation")
    L.append(f"select reschedule_future({q(PACK)}) as days_replanned;")
    SQL_OUT.write_text("\n".join(L) + "\n", encoding="utf-8")

    # review files
    M = ["# मेरा भारत (Mera Bharat) prompts (generated)", "",
         f"{len(E)} answers known, {len(kept)} questions kept.", "",
         "| Theme | Prompt | Answers | Yak (20) | Snow leopard (100) |", "| --- | --- | --- | --- | --- |"]
    for s, t, k, x, a, tiers in kept:
        obvious = [n for n in a if tiers[n][0] == "Wycheproof"]
        rare = [n for n in a if tiers[n][0] == "Everest"]
        M.append(f"| {t} | {x} | {len(a)} | {', '.join(obvious)} | {', '.join(rare)} |")
    if dropped:
        M += ["", "## Dropped", ""] + [f"- {s} ({n} answers)" for s, n in dropped]
    M += ["", "## Full answer lists", ""]
    for s, t, k, x, a, tiers in kept:
        ranked = sorted(a, key=lambda n: (tiers[n][1], n))
        M.append(f"**{x}** ({len(a)}): " + ", ".join(f"{n} ({tiers[n][1]})" for n in ranked))
        M.append("")
    MD_OUT.parent.mkdir(parents=True, exist_ok=True)
    MD_OUT.write_text("\n".join(M), encoding="utf-8")
    with (MD_OUT.parent / "mera_bharat_tiers_review.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["question", "answer", "tier", "points"])
        for s, t, k, x, a, tiers in kept:
            for n in sorted(a, key=lambda n: (tiers[n][1], n)):
                w.writerow([x, n, tiers[n][0], tiers[n][1]])

    by_kind = {}
    for e in E:
        by_kind[e.kind] = by_kind.get(e.kind, 0) + 1
    print(f"entities={len(E)} {by_kind} questions={len(kept)} dropped={dropped}")


if __name__ == "__main__":
    main()
