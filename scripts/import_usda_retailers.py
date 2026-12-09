#!/usr/bin/env python3
"""Extract 2020 county retailer counts from the July 2025 USDA Atlas CSV release."""
import argparse
import csv
import io
import math
import re
import urllib.request
import zipfile
from pathlib import Path

URL = "https://www.ers.usda.gov/media/5570/food-environment-atlas-csv-files.zip?v=10238"
OUTPUT = Path(__file__).resolve().parents[1] / "data" / "usda-retailers-2020.csv"
CODES = {"GROC20": "grocery", "CONVS20": "convenience", "FFR20": "fast"}
STATES = set("01 02 04 05 06 08 09 10 11 12 13 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 44 45 46 47 48 49 50 51 53 54 55 56".split())

def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())

def count(s):
    try:
        v = float(s)
    except (ValueError, TypeError):
        return ""
    if not math.isfinite(v) or v < 0:
        return ""
    if not v.is_integer():
        raise ValueError(f"Noninteger retailer count: {s}")
    return str(int(v))

def extract(raw):
    reader = csv.DictReader(raw)
    fields = {norm(h): h for h in reader.fieldnames or []}
    def col(*names):
        return next((fields[n] for n in names if n in fields), None)
    fips_col = col("fips", "geoid", "fipscode", "countyfips", "countyfipscode")
    code_col = col("variablecode", "variable", "indicatorcode", "indicator", "varcode")
    value_col = col("value", "datavalue", "variablevalue", "estimate")
    wide = all(norm(c) in fields for c in CODES)
    if not fips_col or (not wide and not (code_col and value_col)):
        raise ValueError(f"Unexpected USDA CSV columns: {reader.fieldnames}")
    records = {}
    for row in reader:
        raw_id = (row.get(fips_col) or "").strip()
        if not re.fullmatch(r"\d{1,5}", raw_id):
            continue
        fips = raw_id.zfill(5)
        if fips[:2] not in STATES or fips.endswith(("000", "999")):
            continue
        if wide:
            entries = [(c, row[fields[norm(c)]]) for c in CODES]
        else:
            code = (row.get(code_col) or "").strip().upper()
            if code not in CODES:
                continue
            entries = [(code, row[value_col])]
        r = records.setdefault(fips, {})
        for code, value in entries:
            k = CODES[code]
            v = count(value)
            if k in r and r[k] != v:
                raise ValueError(f"Conflicting values for {fips} {code}")
            r[k] = v
    complete = [fips for fips, r in records.items() if all(r.get(k, "") != "" for k in CODES.values())]
    usable_states = {f[:2] for f in complete if int(records[f]["grocery"]) > 0}
    if not 3000 <= len(records) <= 3300 or len(complete) < 1500 or usable_states != STATES:
        raise ValueError(f"Unexpected coverage: {len(records)} counties, {len(complete)} complete, {len(usable_states)} states. No output written.")
    return records, complete

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", nargs="?", type=Path, help="Optional downloaded 2025 USDA ZIP (or extracted StateAndCountyData.csv)")
    args = parser.parse_args()
    if args.archive and args.archive.suffix.lower() == ".csv":
        with args.archive.open(encoding="utf-8-sig", newline="") as raw:
            records, complete = extract(raw)
    else:
        if args.archive:
            payload = args.archive.read_bytes()
        else:
            print("Downloading official USDA July 2025 Atlas CSV archive...")
            request = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(request, timeout=60) as response:
                payload = response.read()
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            matches = [n for n in archive.namelist() if Path(n).name.lower() == "stateandcountydata.csv"]
            if len(matches) != 1:
                raise ValueError("Expected exactly one StateAndCountyData.csv in the 2025 archive")
            with archive.open(matches[0]) as data:
                with io.TextIOWrapper(data, encoding="utf-8-sig", errors="strict", newline="") as raw:
                    records, complete = extract(raw)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    tmp = OUTPUT.with_suffix(".tmp")
    with tmp.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(["fips", "grocery", "convenience", "fast"])
        for fips, r in sorted(records.items()):
            writer.writerow([fips, *(r.get(k, "") for k in ("grocery", "convenience", "fast"))])
    tmp.replace(OUTPUT)
    print(f"Wrote {OUTPUT}: {len(records)} counties, {len(complete)} complete records, 51 jurisdictions.")

if __name__ == "__main__":
    main()
