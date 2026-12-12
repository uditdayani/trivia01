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
from build_geography import difficulty, load as load_countries, norm, q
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

    # cities: India's places from GeoNames (100,000+ people), plus small capitals
    countries = load_countries()
    india = [c for c in load_cities(countries) if c.country.code == "IND" and not c.part]
    city_pop: dict[str, int] = {}
    for c in india:
        name = c.name.split(", ")[0]  # "Aurangabad, India" style names aren't needed here
        if ("city", name) in ents:
            continue
        add("city", name, [a for a in c.aliases if a != name], pop=max(0.1, round(familiarity(name, [name]), 3)))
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
