#!/usr/bin/env python3
"""Vstup sady kraje-ovzdusi-opioidy. Nic nestahuje, potřebuje složku se třemi soubory (adresy v ZDROJE).

    python3 ingest/vypocty/kraje-ovzdusi-opioidy/vstup.py [složka]

Opioidy: soubor ÚZIS má 137 MB a z prostředí agenta je nedostupný. Na počítači vydavatele se zmenšil příkazem
    zcat <soubor>.csv.gz | awk -F, '{gsub(/"/,"")} $5 ~ /^N02A/{k=$1","substr($4,1,5)","substr($5,1,5); d[k]+=$(NF-1); b[k]+=$(NF-2)}
      END{for(k in d) printf "%s,%.4f,%.4f\\n",k,d[k],b[k]}' | sort > 1746-opioidy-agregace.csv
(rok, kraj bydliště, skupina ATC, definované denní dávky, balení).

Ovzduší: ke každému obydlenému čtverci 1 km ze sčítání se přiřadí hodnota čtverce ČHMÚ, ve kterém leží jeho střed,
a kraj. Potřebuje shapely, pyproj a pyshp. Průměry počítá až vypocet.py.
"""
import csv
import datetime
import hashlib
import io
import json
import re
import sys
import tempfile
import zipfile
from collections import Counter
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
SLOZKA = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "ingest" / "cache" / "kraje-ovzdusi-opioidy"
VEN = TADY / "vstup"
OVZDUSI, SCITANI, OPIOIDY = "sit1000_5lprum_21_25_CR_UTM.zip", "ESTAT_Census_2021_country.csv.zip", "1746-opioidy-agregace.csv"
ZDROJE = [
    {"soubor": OVZDUSI, "nazev": "ČHMÚ, pětileté průměry 2021–2025 v síti 1 km", "url": f"https://opendata.chmi.cz/air_quality/products/5year_avg/{OVZDUSI}"},
    {"soubor": SCITANI, "nazev": "Eurostat (GISCO), sčítání 2021 v síti 1 km, soubor za Česko uvnitř archivu V3", "url": "https://gisco-services.ec.europa.eu/census/2021/Eurostat_Census-GRID_2021_V3.zip"},
    {"soubor": OPIOIDY, "nazev": "ÚZIS, hrazené léčivé přípravky podle ATC a okresu bydliště (NR-04-03), výběr N02A", "url": "https://datanzis.uzis.gov.cz/data/NR-04-NRHZS/NR-04-03/Otevrena-data-NR-04-03-hromadne-vyrabene-lecive-pripravky.csv.gz",
     "sha256_puvodniho_souboru": "b362bff4b1d23dc7d4c48d5fa46dc4c6cdd396c9245ef8e4db5a04f7c31b192f"},
]


def ovzdusi():
    import numpy as np
    import shapefile
    from pyproj import Transformer
    from shapely import STRtree, points
    from shapely.geometry import shape

    e, n, lide = [], [], []
    with zipfile.ZipFile(SLOZKA / SCITANI) as z, z.open("CENSUS_GRID_N_CZ_2021.csv") as f:
        for r in csv.DictReader(io.TextIOWrapper(f, "utf-8-sig")):
            if r["STAT"] == "T" and float(r["OBS_VALUE"]) > 0:
                m = re.search(r"N(\d+)E(\d+)", r["SPATIAL"])
                n.append(int(m[1]) + 500)
                e.append(int(m[2]) + 500)
                lide.append(int(float(r["OBS_VALUE"])))
    e, n = np.array(e, float), np.array(n, float)
    zem = points(*Transformer.from_crs(3035, 4326, always_xy=True).transform(e, n))
    utm = points(*Transformer.from_crs(3035, 32633, always_xy=True).transform(e, n))
    kraje = json.loads((ROOT / "data" / "cz-regions.geojson").read_text("utf-8"))["features"]
    kraj = STRtree([shape(k["geometry"]) for k in kraje]).nearest(zem)
    with tempfile.TemporaryDirectory() as t:
        zipfile.ZipFile(SLOZKA / OVZDUSI).extractall(t)
        s = shapefile.Reader(str(next(Path(t).rglob("*_rp.shp"))), encoding="utf-8")
        sl = [p[0] for p in s.fields[1:]].index("PM25_rp_5l")
        ctverce, pm = [], []
        for x in s.iterShapeRecords():
            ctverce.append(shape(x.shape.__geo_interface__))
            pm.append(round(x.record[sl], 1))
    nej = STRtree(ctverce).nearest(utm)
    mimo = sum(p for p, i, b in zip(lide, nej, utm) if ctverce[i].distance(b) > 0)
    print("lidí ve čtverci se středem mimo síť ČHMÚ (bere se nejbližší):", mimo, "z", sum(lide))
    c = Counter()
    for p, k, i in zip(lide, kraj, nej):
        c[kraje[k]["properties"]["code"], pm[i]] += p
    return [(k, v, p) for (k, v), p in c.items()]


def otisk(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def main():
    VEN.mkdir(exist_ok=True)
    opi = [x for x in csv.reader(open(SLOZKA / OPIOIDY, encoding="utf-8")) if x[0] >= "2023"]
    for jm, hlava, data in (("pm25.csv", ["uzemi", "pm25_2021_2025", "obyvatel_2021"], ovzdusi()), ("opioidy.csv", ["rok", "uzemi", "atc", "ddd", "baleni"], opi)):
        with open(VEN / jm, "w", encoding="utf-8", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(hlava)
            w.writerows(sorted(data))
    (TADY / "vstup.json").write_text(json.dumps({
        "stazeno": "2026-12-27", "zpracovano": datetime.date.today().isoformat(),
        "puvodni_soubory": [{**x, "sha256": otisk(SLOZKA / x["soubor"])} for x in ZDROJE],
        "vyber": [{"soubor": f"vstup/{j}", "sha256": otisk(VEN / j)} for j in ("pm25.csv", "opioidy.csv")],
        "sdileny_vstup": "../kraje-csu/vstup/obyvatele.csv",
    }, ensure_ascii=False, indent=1) + "\n", "utf-8")


if __name__ == "__main__":
    main()
