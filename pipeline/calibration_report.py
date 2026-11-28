"""Compare planned tiers with what players actually answered, and apply the fixes you approve.

Points never change for a day that's being played. This works between uses of
a question: once it has enough plays (100 correct answers, set in the
calibration_min_plays() SQL function), each answer's planned tier is compared
with how often it was really given.

  given by 20% or more  -> Wycheproof     5% to 10% -> Mont Blanc
  10% to 20%            -> Fuji           2% to 5%  -> Kilimanjaro
                                          under 2%  -> Aconcagua
Everest is never suggested from numbers: it's a deliberate pick.

Step 1, report (reads your live database, changes nothing):
    python pipeline/calibration_report.py
  Needs SUPABASE_URL and SUPABASE_SECRET_KEY, the same values as .env.local.
  Writes pipeline/out/calibration_review.md (to read) and
  pipeline/out/calibration_review.csv (to decide). In the CSV, changes of two
  or more tiers are pre-marked "yes" in the apply column; one-step changes and
  common Everest picks are left blank for you to judge. Edit the column freely.

Step 2, apply (edits pipeline/data/<pack>_tiers.json for rows marked yes):
    python pipeline/calibration_report.py --apply
  Then rebuild and reload as usual:
    python pipeline/build_geography.py   and/or   python pipeline/build_cricket.py
  and run the regenerated supabase/data/<pack>.sql in Supabase. Questions in
  play today are left alone by the reload and listed at the end; reload again
  later to update them.

Add --all to step 1 to include questions without enough plays yet (for a look,
not for applying).
"""

from __future__ import annotations

import csv
import json
import os
import sys
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).parent
DATA = ROOT / "data"
OUT = ROOT / "out"
CSV_PATH = OUT / "calibration_review.csv"
MD_PATH = OUT / "calibration_review.md"

TIERS = ["Wycheproof", "Fuji", "Mont Blanc", "Kilimanjaro", "Aconcagua", "Everest"]
FLAGGED = ("more common than planned", "rarer than planned", "Everest pick is common", "one step off")


def env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        # fall back to the app's .env.local so the same file serves both
        local = ROOT.parent / ".env.local"
        if local.exists():
            for line in local.read_text(encoding="utf-8").splitlines():
                key, _, val = line.partition("=")
                if key.strip() == name:
                    value = val.strip().strip('"').strip("'")
    if not value and name == "SUPABASE_SECRET_KEY":
        return env("SUPABASE_SERVICE_ROLE_KEY") if os.environ.get("SUPABASE_SERVICE_ROLE_KEY") else ""
    return value


def fetch(view: str, params: dict[str, str]) -> list[dict]:
    url = env("SUPABASE_URL")
    key = env("SUPABASE_SECRET_KEY")
    if not url or not key:
        sys.exit("Set SUPABASE_URL and SUPABASE_SECRET_KEY (or put them in .env.local).")
    origin = urllib.parse.urlsplit(url)
    base = f"{origin.scheme}://{origin.netloc}"
    query = urllib.parse.urlencode(params)
    req = urllib.request.Request(
        f"{base}/rest/v1/{view}?{query}",
        headers={"apikey": key, "Authorization": f"Bearer {key}", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")[:300]
        if e.code == 404 or "does not exist" in body:
            sys.exit(f"{view} not found. Run supabase/migrations/20261201000000_calibration.sql first.")
        sys.exit(f"Supabase said {e.code}: {body}")


def report(include_all: bool) -> None:
    params = {"select": "*"}
    if not include_all:
        params["enough_data"] = "is.true"
    summary = fetch("calibration_summary", params)
    rows = fetch("tier_calibration", {**params, "order": "pack,question_slug,percent_given.desc"})

    by_q: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        by_q[r["question_slug"]].append(r)

    OUT.mkdir(exist_ok=True)
    flagged: list[dict] = []
    md = ["# Tier calibration review", ""]
    if not summary:
        md.append(
            "No question has enough plays yet (100 correct answers). "
            "Run again later, or add --all to see the early numbers."
        )
    for s in summary:
        q = s["question_slug"]
        md += [
            f"## {s['question']}",
            "",
            f"{s['pack']}, `{q}`. {s['correct_plays']} correct answers over {s['days_used']} "
            f"day{'s' if s['days_used'] != 1 else ''}, last played {s['last_played']}. "
            f"{s['ok']} of {s['answers']} answers on target, {s['one_step_off']} one tier off, "
            f"{s['to_review']} to review. {s['never_given']} never given."
            + (" In play now: a reload will skip it until it's off the schedule." if s["in_play_now"] else ""),
            "",
        ]
        changes = [r for r in by_q[q] if r["verdict"] in FLAGGED]
        if not changes:
            md += ["Every answer is where it should be.", ""]
            continue
        given = [r for r in changes if r["times_given"] > 0]
        silent = [r for r in changes if r["times_given"] == 0]
        if given:
            md += ["| Answer | Planned | Given by | Suggests | Verdict |", "| --- | --- | --- | --- | --- |"]
            for r in given:
                md.append(
                    f"| {r['answer']} | {r['planned']} | {r['percent_given']}% ({r['times_given']}) "
                    f"| {r['suggested']} | {r['verdict']} |"
                )
            md.append("")
        if silent:
            md += [
                f"Never given, so rarer than planned (suggest {silent[0]['suggested']}): "
                + ", ".join(f"{r['answer']} ({r['planned']})" for r in silent) + ".",
                "",
            ]
        flagged += changes

    with CSV_PATH.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["apply", "pack", "question_slug", "answer", "planned", "suggested",
                    "percent_given", "times_given", "correct_plays", "verdict"])
        for r in flagged:
            sure = r["verdict"] in ("more common than planned", "rarer than planned") and r["enough_data"]
            w.writerow(["yes" if sure else "", r["pack"], r["question_slug"], r["answer"], r["planned"],
                        r["suggested"], r["percent_given"], r["times_given"], r["correct_plays"], r["verdict"]])
    MD_PATH.write_text("\n".join(md) + "\n", encoding="utf-8")

    sure = sum(1 for r in flagged if r["verdict"] in ("more common than planned", "rarer than planned"))
    print(f"questions with enough plays: {len(summary)}; answers flagged: {len(flagged)} "
          f"({sure} pre-marked yes)")
    print(f"read:   {MD_PATH.relative_to(ROOT.parent)}")
    print(f"decide: {CSV_PATH.relative_to(ROOT.parent)}  then run with --apply")


def dump_tiers(data: dict) -> str:
    """Write a tiers file in its hand-tidied layout: one question per block, one tier
    per line, and short questions kept on a single line, so diffs stay readable."""
    def j(v) -> str:
        return json.dumps(v, ensure_ascii=False)

    lines = ["{"]
    items = list(data.items())
    for i, (key, value) in enumerate(items):
        comma = "," if i < len(items) - 1 else ""
        if not isinstance(value, dict):
            lines.append(f"  {j(key)}: {j(value)}{comma}")
            continue
        inline = "{" + ", ".join(f"{j(t)}: {j(n)}" for t, n in value.items()) + "}"
        if len(inline) + len(key) + 6 <= 100:
            lines.append(f"  {j(key)}: {inline}{comma}")
        else:
            lines.append(f"  {j(key)}: {{")
            tiers = list(value.items())
            for k, (t, names) in enumerate(tiers):
                lines.append(f"    {j(t)}: {j(names)}" + ("," if k < len(tiers) - 1 else ""))
            lines.append("  }" + comma)
    lines.append("}")
    return "\n".join(lines) + "\n"


def apply() -> None:
    if not CSV_PATH.exists():
        sys.exit("No review file yet. Run the report first.")
    with CSV_PATH.open(encoding="utf-8") as f:
        chosen = [r for r in csv.DictReader(f) if r["apply"].strip().lower() in ("yes", "y", "x")]
    if not chosen:
        sys.exit("No rows marked yes in the apply column. Nothing to change.")

    files: dict[str, dict] = {}
    changed: dict[str, int] = defaultdict(int)
    for r in chosen:
        pack, q, name, to = r["pack"], r["question_slug"], r["answer"], r["suggested"]
        if to not in TIERS:
            sys.exit(f"Row for {name} in {q}: '{to}' isn't a tier name.")
        if r["planned"] == "Everest" and to != "Everest":
            print(f"note: {name} was an Everest pick for {q}; choose a new Everest answer before rebuilding")
        data = files.setdefault(pack, json.loads((DATA / f"{pack}_tiers.json").read_text(encoding="utf-8")))
        question = data.setdefault(q, {})
        for tier in list(question):
            if name in question[tier]:
                question[tier].remove(name)
                if not question[tier]:
                    del question[tier]
        question.setdefault(to, []).append(name)
        changed[pack] += 1

    for pack, data in files.items():
        # keep tiers in climbing order within each question for easy reading
        for q, tiers in data.items():
            if q.startswith("_") or not isinstance(tiers, dict):
                continue
            data[q] = {t: tiers[t] for t in TIERS if t in tiers}
        (DATA / f"{pack}_tiers.json").write_text(dump_tiers(data), encoding="utf-8")
        print(f"{pack}: moved {changed[pack]} answer{'s' if changed[pack] != 1 else ''} "
              f"in pipeline/data/{pack}_tiers.json")
    print("next: run the pack's build script, then its supabase/data/<pack>.sql in Supabase")


if __name__ == "__main__":
    if "--apply" in sys.argv:
        apply()
    else:
        report(include_all="--all" in sys.argv)
