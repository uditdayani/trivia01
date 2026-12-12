"""Fetches the Wikidata lists behind मेरा भारत (Mera Bharat) questions and saves
them to pipeline/data/wikidata/<name>.json, so builds never need the network.

    python pipeline/refresh_wikidata.py            # lists not fetched yet
    python pipeline/refresh_wikidata.py --all      # refetch everything
    python pipeline/refresh_wikidata.py films_srk  # just one

Uses Wikidata's regular API (search by statement, then item details in batches
of 50) rather than the SPARQL query service, which is often overloaded. Pauses
between requests and honours "retry after" replies, so a full run can take a
few minutes.

Each saved row: Wikidata id, English label, other English labels (aliases),
how many Wikipedias have an article on it (a rough fame score), and a year
where it helps. Wikidata has gaps, so the build checks each list's size against
the range in mera_bharat_data.WIKIDATA_QUESTIONS before using it.
"""

from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

API = "https://www.wikidata.org/w/api.php"
AGENT = "TriviaSummit-pipeline/1.0 (daily trivia game; data build, low volume)"
OUT = Path(__file__).parent / "data" / "wikidata"
PAUSE = 2.0

# kinds of film item to keep (feature film, animated, 3D, documentary...); TV films are left out
FILM_CLASSES = {"Q11424", "Q202866", "Q229390", "Q93204", "Q24869", "Q130232", "Q157394", "Q2484376"}
HUMAN = "Q5"


def api(**params) -> dict:
    params = {"format": "json", "maxlag": "5", **params}
    url = API + "?" + urllib.parse.urlencode(params)
    for attempt in range(8):
        req = urllib.request.Request(url, headers={"User-Agent": AGENT})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = json.load(r)
            if "error" in data and data["error"].get("code") == "maxlag":
                print("  Wikidata busy: waiting 10s", file=sys.stderr)
                time.sleep(10)
                continue
            time.sleep(PAUSE)
            return data
        except urllib.error.HTTPError as e:
            after = e.headers.get("Retry-After", "") if e.headers else ""
            wait = int(after) + 2 if after.isdigit() else 30
            print(f"  {e.code}: waiting {wait}s", file=sys.stderr)
            time.sleep(wait)
        except Exception as e:  # network hiccup
            print(f"  {e}: waiting 20s", file=sys.stderr)
            time.sleep(20)
    raise SystemExit("Wikidata didn't answer after several tries; run again later")


_qid: dict[str, str] = {}


def qid(label: str, describe: str = "") -> str:
    """The item with exactly this English label (and a description containing
    `describe`, to pick the right one of several)."""
    key = label + "|" + describe
    if key not in _qid:
        hits = api(action="wbsearchentities", search=label, language="en", limit="10")["search"]
        exact = [h for h in hits if h.get("label", "").lower() == label.lower()
                 and describe.lower() in h.get("description", "").lower()]
        if not exact:
            raise SystemExit(f"no Wikidata item labelled {label!r} ({describe})")
        _qid[key] = exact[0]["id"]
    return _qid[key]


def having(*statements: str) -> list[str]:
    """Ids of items with all these statements, e.g. 'P166=Q123'."""
    query = " ".join(f"haswbstatement:{s}" for s in statements)
    ids, offset = [], 0
    while True:
        r = api(action="query", list="search", srsearch=query, srnamespace="0", srlimit="500",
                sroffset=str(offset))
        ids += [h["title"] for h in r["query"]["search"]]
        if "continue" not in r:
            return ids
        offset = r["continue"]["sroffset"]


def details(ids: list[str], keep=None, year_prop: str | None = None) -> list[dict]:
    out = []
    for i in range(0, len(ids), 50):
        r = api(action="wbgetentities", ids="|".join(ids[i:i + 50]), languages="en",
                props="labels|aliases|sitelinks|claims")
        for qid_, e in r.get("entities", {}).items():
            claims = e.get("claims", {})
            classes = {c["mainsnak"].get("datavalue", {}).get("value", {}).get("id")
                       for c in claims.get("P31", [])}
            if keep and not (classes & keep):
                continue
            label = e.get("labels", {}).get("en", {}).get("value")
            if not label:
                continue
            year = None
            if year_prop:
                times = [c["mainsnak"].get("datavalue", {}).get("value", {}).get("time", "")
                         for c in claims.get(year_prop, [])]
                years = [int(t[1:5]) for t in times if t and t[1:5].isdigit()]
                year = min(years) if years else None
            out.append({
                "id": qid_,
                "name": label,
                "aliases": [a["value"] for a in e.get("aliases", {}).get("en", [])],
                "fame": len(e.get("sitelinks", {})),
                "year": year,
            })
    return sorted(out, key=lambda x: (-x["fame"], x["name"]))


def award(label: str, describe: str = "") -> list[str]:
    return having(f"P166={qid(label, describe)}")


def starring(actor: str) -> list[str]:
    return having(f"P161={qid(actor, 'actor')}")


LISTS = {
    "filmfare_best_film": lambda: details(award("Filmfare Award for Best Film"), FILM_CLASSES, "P577"),
    "national_award_best_film": lambda: details(award("National Film Award for Best Feature Film"), FILM_CLASSES, "P577"),
    "films_srk": lambda: details(starring("Shah Rukh Khan"), FILM_CLASSES, "P577"),
    "films_aamir": lambda: details(starring("Aamir Khan"), FILM_CLASSES, "P577"),
    "films_amitabh": lambda: details(starring("Amitabh Bachchan"), FILM_CLASSES, "P577"),
    "films_rajinikanth": lambda: details(starring("Rajinikanth"), FILM_CLASSES, "P577"),
    "national_parks": lambda: details(having(f"P31={qid('national park of India')}")),
    "tiger_reserves": lambda: details(having(f"P31={qid('tiger reserve')}", "P17=Q668")),
    "param_vir_chakra": lambda: details(award("Param Vir Chakra"), {HUMAN}),
    "presidents": lambda: details(having(f"P39={qid('President of India')}"), {HUMAN}),
    "phalke_award": lambda: details(award("Dadasaheb Phalke Award"), {HUMAN}),
    "jnanpith_award": lambda: details(award("Jnanpith Award"), {HUMAN}),
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    wanted = {a for a in sys.argv[1:] if not a.startswith("--")}
    refetch = "--all" in sys.argv
    for name, get in LISTS.items():
        path = OUT / f"{name}.json"
        if wanted and name not in wanted:
            continue
        if path.exists() and not wanted and not refetch:
            continue
        rows = get()
        path.write_text(json.dumps(
            {"fetched": date.today().isoformat(), "source": "Wikidata (CC0)", "items": rows},
            ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{name:26} {len(rows):4}  e.g. {', '.join(r['name'] for r in rows[:4])}", flush=True)


if __name__ == "__main__":
    main()
