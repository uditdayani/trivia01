"""Download the world city list and save a trimmed copy in pipeline/data/cities.json.

Source
- GeoNames (geonames.org), CC BY 4.0, via the all-the-cities npm package
  (MIT), which packs GeoNames' cities-with-1000 list into a small binary file.

Kept: every city of 100,000+ people, plus every national capital whatever its
size (GeoNames feature codes PPLC, and PPLG for seats of government such as
La Paz). Also saves each country's five largest places from the full list in
top_places.json, so "biggest city" checks see towns under 100,000 too. Populations are GeoNames' figures, usually within city limits, so
they are smaller than metro-area figures people often quote.

Run:  python pipeline/refresh_cities.py
Only needed when you want newer data; the trimmed file is committed.
"""

from __future__ import annotations

import io
import json
import tarfile
import urllib.request
from pathlib import Path

VERSION = "3.1.0"
URL = f"https://registry.npmjs.org/all-the-cities/-/all-the-cities-{VERSION}.tgz"
OUT = Path(__file__).parent / "data" / "cities.json"
TOP = Path(__file__).parent / "data" / "top_places.json"
MIN_POP = 100_000


def varint(buf: bytes, i: int) -> tuple[int, int]:
    shift = result = 0
    while True:
        b = buf[i]
        i += 1
        result |= (b & 0x7F) << shift
        if not b & 0x80:
            return result, i
        shift += 7


def zigzag(n: int) -> int:
    return (n >> 1) ^ -(n & 1)


def decode(buf: bytes) -> list[dict]:
    """Read the package's protobuf stream: length-delimited city messages."""
    cities, i, last_lat, last_lon = [], 0, 0, 0
    while i < len(buf):
        size, i = varint(buf, i)
        end = i + size
        c = {"id": 0, "name": "", "country": "", "code": "", "admin": "", "pop": 0, "lat": 0.0, "lon": 0.0}
        while i < end:
            key, i = varint(buf, i)
            tag, wire = key >> 3, key & 7
            if wire == 2:
                n, i = varint(buf, i)
                text = buf[i:i + n].decode("utf-8")
                i += n
                field = {2: "name", 3: "country", 7: "code", 8: "admin"}.get(tag)
                if field:
                    c[field] = text
            else:
                v, i = varint(buf, i)
                if tag == 1:
                    c["id"] = zigzag(v)
                elif tag == 9:
                    c["pop"] = v
                elif tag == 10:
                    last_lon += zigzag(v)
                    c["lon"] = last_lon / 1e5
                elif tag == 11:
                    last_lat += zigzag(v)
                    c["lat"] = last_lat / 1e5
        cities.append(c)
    return cities


def main() -> None:
    with urllib.request.urlopen(URL, timeout=120) as r:
        tgz = r.read()
    with tarfile.open(fileobj=io.BytesIO(tgz)) as tar:
        member = tar.extractfile("package/cities.pbf")
        assert member is not None
        buf = member.read()
    cities = decode(buf)
    keep = [c for c in cities if c["pop"] >= MIN_POP or c["code"] in ("PPLC", "PPLG")]
    keep.sort(key=lambda c: (-c["pop"], c["id"]))
    OUT.write_text(
        "[\n" + ",\n".join(json.dumps(c, ensure_ascii=False) for c in keep) + "\n]\n",
        encoding="utf-8",
    )
    top: dict[str, list] = {}
    for c in sorted(cities, key=lambda c: -c["pop"]):
        if len(top.setdefault(c["country"], [])) < 5:
            top[c["country"]].append([c["name"], c["pop"], c["code"]])
    TOP.write_text(json.dumps(top, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"read {len(cities)} places, kept {len(keep)} in {OUT.relative_to(Path.cwd()) if OUT.is_relative_to(Path.cwd()) else OUT}")


if __name__ == "__main__":
    main()
