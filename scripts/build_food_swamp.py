"""Generate retailer snapshot; run from repository root."""
import csv, io, sys, urllib.request, zipfile
from pathlib import Path
URL = "https://www2.census.gov/programs-surveys/cbp/datasets/2023/cbp23co.zip"
CODES = {"722513":"fast","445110":"grocery","445120":"conv","447110":"gas"}
raw = Path(sys.argv[1]).read_bytes() if len(sys.argv)>1 else urllib.request.urlopen(URL, timeout=120).read()
counts = {}
with zipfile.ZipFile(io.BytesIO(raw)) as z:
    name = next(n for n in z.namelist() if Path(n).name.lower().startswith("cbp23co") and n.lower().endswith((".txt",".csv")))
    with z.open(name) as stream:
        for row in csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig")):
            r = {k.lower():v for k,v in row.items()}
            code = CODES.get(r["naics"].strip())
            if not code: continue
            county = r["fipscty"].strip().zfill(3)
            if county in ("000","999"): continue
            fips = r["fipstate"].strip().zfill(2)+county
            try: value = int(r["estab"])
            except (ValueError, TypeError): continue
            if value < 0: continue
            record = counts.setdefault(fips,{})
            if code in record: raise ValueError(f"Duplicate {fips} {code}")
            record[code] = value
out = Path("data/food-swamp-2023.csv")
with out.open("w",newline="") as f:
    w = csv.writer(f); w.writerow(["fips","fast","convenience","grocery"])
    for fips,r in sorted(counts.items()):
        if not all(k in r for k in CODES.values()) or r["grocery"] <= 0: continue
        w.writerow([fips,r["fast"],r["conv"]+r["gas"],r["grocery"]])
with out.open() as f: print(f"Wrote {sum(1 for _ in f)-1} complete county records to {out}")
