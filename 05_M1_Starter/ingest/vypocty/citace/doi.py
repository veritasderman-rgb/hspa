#!/usr/bin/env python3
"""Zkontroluje DOI v článcích a metodických kartách: existuje a vede na studii, o které text mluví?

    python3 ingest/vypocty/citace/doi.py [--zapis]

Existenci bere z doi.org, název, autory a časopis z Crossrefu (po třiceti v jednom dotazu). K ruční kontrole vypíše
DOI, u kterých okolní text neobsahuje ani autora, ani aspoň polovinu delších slov názvu. Čeština v okolí je častý
planý poplach, proto se výpis čte očima a posouzené dvojice DOI a soubor se zapisují do doi-posouzeno.json. Data nemění.
"""
import datetime
import html
import json
import re
import subprocess
import sys
import time
import unicodedata
import urllib.parse
from collections import defaultdict
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]


def holy(s):
    return re.sub(r"[^a-z0-9 ]", " ", unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode())


def curl(*a):
    return subprocess.run(["curl", "-s", "-m", "60", *a], capture_output=True, text=True).stdout


def main():
    kde = defaultdict(list)
    for f in [*ROOT.glob("clanek-*.html"), *(ROOT / "indicators").glob("*.json")]:
        t = re.sub(r"<!--[\s\S]*?-->", "", f.read_text("utf-8"))
        for m in re.finditer(r"https?://(?:dx\.)?doi\.org/([^\"#\s<\\]+)", t):
            zac = max(t.rfind("<li", 0, m.start()), t.rfind("<p", 0, m.start()), m.start() - 900)
            kon = t.find("</li>", m.end())
            kon = kon if 0 < kon < m.end() + 500 else m.end() + 200
            doi = urllib.parse.unquote(html.unescape(m[1])).strip().rstrip(".,;)" if f.suffix == ".json" else "").lower()
            kde[doi].append((f.name, html.unescape(re.sub(r"<[^>]+>", " ", t[zac:kon]))))
    klice, meta = sorted(kde), {}
    for i in range(0, len(klice), 30):
        filtr = "filter=" + ",".join("doi:" + k.replace(",", "%2C") for k in klice[i : i + 30])
        for _ in range(4):
            r = curl("-G", "https://api.crossref.org/works", "--data-urlencode", filtr, "-d", "rows=60", "-d", "select=DOI,title,author,container-title,issued", "-d", "mailto=redakce@skorezdravotnictvi.cz")
            if r.startswith("{") and '"items"' in r:
                break
            time.sleep(5)
        else:
            sys.exit("Crossref neodpovídá")
        for m in json.loads(r)["message"]["items"]:
            meta[m["DOI"].lower()] = ((m.get("title") or [""])[0], [a.get("family") or "" for a in m.get("author", [])][:3])
        time.sleep(1)
    neexistuje, neznama, podezrele = [], [], []
    posouzeno = json.loads((TADY / "doi-posouzeno.json").read_text("utf-8"))["doi"] if (TADY / "doi-posouzeno.json").exists() else []
    for k in klice:
        if k not in meta:
            h = curl(f"https://doi.org/api/handles/{urllib.parse.quote(k)}")
            (neznama if '"responseCode":1,' in h else neexistuje).append(k)
            continue
        nazev, autori = meta[k]
        slova = [x for x in holy(re.sub("<[^>]+>", "", nazev)).split() if len(x) > 4]
        for f, okoli in kde[k]:
            o = holy(okoli)
            podil = sum(x in o for x in slova) / max(1, len(slova))
            if podil < 0.5 and not any(holy(a).split() and holy(a).split()[-1] in o for a in autori) and f"{k} {f}" not in posouzeno:
                podezrele.append((k, f, nazev))
    r = ["# Protokol: DOI v článcích a metodických kartách", "", f"Generuje `python3 ingest/vypocty/citace/doi.py --zapis`, naposledy {datetime.date.today().isoformat()}.", "", f"Různých DOI {len(klice)}, v Crossrefu {len(meta)}, jinde registrovaných {len(neznama)}, neexistujících {len(neexistuje)}, posouzených očima {len(posouzeno)}, k ruční kontrole {len({x[0] for x in podezrele})}.", "", "## Neexistující", ""]
    r += [f"- {k} ({', '.join(sorted({f for f, _ in kde[k]}))})" for k in neexistuje] + ["", "## K ruční kontrole", ""] + [f"- {k} ({f}): {n}" for k, f, n in podezrele]
    print("\n".join(r[4:]))
    if "--zapis" in sys.argv:
        (TADY / "doi.md").write_text("\n".join(r) + "\n", "utf-8")


if __name__ == "__main__":
    main()
