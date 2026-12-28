#!/usr/bin/env python3
"""Zkontroluje, že odkazy na zdroje v ručně sepsaných datech pořád vedou na stránku.

    python3 ingest/vypocty/citace/odkazy.py [--zapis]

Každou adresu jednou stáhne a zapíše stav odpovědi. Mrtvý odkaz je jen 404 a 410. Odmítnutí (401, 403, 405, 429)
a výpadek spojení můžou patřit prostředí, ze kterého kontrola běží, protokol je proto uvádí zvlášť. Data nemění.
"""
import concurrent.futures as cf
import datetime
import json
import subprocess
import sys
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlparse

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
SOUBORY = ["barometr", "evidence-audit", "kauzy", "kurz", "legislativa", "personal-checks", "pojistovny-aplikace", "pojistovny-indikatory", "pojistovny-opendata", "pojistovny-prevence", "poplatky", "prevention", "zpravy-mzd-zdroje", "zdravi2035-plneni", "plneni-amr", "plneni-dusevni-zdravi", "plneni-kv-2035", "plneni-onko-2030", "plneni-socialni-sluzby", "plneni-socialni-sluzby-2016-2025", "plneni-zdravi-2030"]


def adresy(o):
    if isinstance(o, dict):
        for v in o.values():
            yield from adresy(v)
    elif isinstance(o, list):
        for v in o:
            yield from adresy(v)
    elif isinstance(o, str) and o.startswith(("http://", "https://")) and " " not in o:
        yield o.split("#")[0]


def stav(u):
    r = subprocess.run(["curl", "-sSL", "-m", "40", "-r", "0-2000", "-A", "Mozilla/5.0 (compatible; ZdraveCesko-HSPA/1.0)", "-o", "/dev/null", "-w", "%{http_code}", u], capture_output=True, text=True)
    return r.stdout.strip() or "000"


def main():
    kde = defaultdict(set)
    for s in SOUBORY:
        for u in adresy(json.loads((ROOT / "data" / f"{s}.json").read_text("utf-8"))):
            kde[u].add(s)
    # adresy jednoho webu jdou po sobě, různé weby souběžně
    weby = defaultdict(list)
    for u in sorted(kde):
        weby[urlparse(u).netloc].append(u)
    with cf.ThreadPoolExecutor(24) as e:
        vys = {u: k for dil in e.map(lambda us: [(u, stav(u)) for u in us], weby.values()) for u, k in dil}
    trida = lambda k: "žije" if k[:1] == "2" or k == "416" else "mrtvý" if k in ("404", "410") else "nejde ověřit"
    r = ["# Protokol: odkazy na zdroje", "", f"Generuje `python3 ingest/vypocty/citace/odkazy.py --zapis`, naposledy {datetime.date.today().isoformat()}.", "", "| Soubor | Adres | Žije | Mrtvý | Nejde ověřit |", "|---|---|---|---|---|"]
    for s in SOUBORY:
        x = [trida(vys[u]) for u in kde if s in kde[u]]
        r.append(f"| {s}.json | {len(x)} | {x.count('žije')} | {x.count('mrtvý')} | {x.count('nejde ověřit')} |")
    r += ["", "## Mrtvé odkazy", ""] + [f"- {k} {u} ({', '.join(sorted(kde[u]))})" for u, k in sorted(vys.items()) if trida(k) == "mrtvý"]
    neovereno = defaultdict(lambda: [0, set()])
    for u, k in vys.items():
        if trida(k) == "nejde ověřit":
            neovereno[urlparse(u).netloc][0] += 1
            neovereno[urlparse(u).netloc][1].add(k)
    r += ["", "## Nejde ověřit z tohoto prostředí", ""] + [f"- {w}: {n} ({', '.join(sorted(k))})" for w, (n, k) in sorted(neovereno.items(), key=lambda x: -x[1][0])]
    print("\n".join(r[4:]))
    if "--zapis" in sys.argv:
        (TADY / "odkazy.md").write_text("\n".join(r) + "\n", "utf-8")


if __name__ == "__main__":
    main()
