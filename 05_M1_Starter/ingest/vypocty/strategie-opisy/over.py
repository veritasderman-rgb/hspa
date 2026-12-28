#!/usr/bin/env python3
"""Ověří, že výchozí a cílové hodnoty ve stránkách plnění strategií stojí v PDF strategie.

    python3 ingest/vypocty/strategie-opisy/over.py [složka s PDF] [--zapis]

Pro každý ukazatel s výchozí nebo cílovou hodnotou hledá v textu dokumentu místo, kde stojí začátek jeho názvu,
a kontroluje, že v okolí jsou všechna čísla hodnoty. Data nemění. Potřebuje program pdftotext.
"""
import datetime
import hashlib
import json
import re
import subprocess
import sys
import unicodedata
import urllib.request
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
ARG = [a for a in sys.argv[1:] if not a.startswith("--")]
C = Path(ARG[0]) if ARG else ROOT / "ingest" / "cache" / "strategie"
SADY = ["zdravi2035-plneni", "plneni-onko-2030", "plneni-kv-2035", "plneni-zdravi-2030"]
OKOLI = 1500


RUCNE = json.loads((TADY / "rucne.json").read_text("utf-8"))


def holy(t):
    return re.sub(r"[^a-z0-9]+", " ", unicodedata.normalize("NFKD", t.lower()).encode("ascii", "ignore").decode()).strip()


def cisla(t):
    return [c.replace(" ", "").replace("\u00a0", "").replace(",", ".") for c in re.findall(r"\d{1,3}(?:[ \u00a0]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?", str(t))]


def main():
    vys = []
    for s in SADY:
        d = json.loads((ROOT / "data" / f"{s}.json").read_text("utf-8"))
        p = C / s
        if not p.exists():
            C.mkdir(parents=True, exist_ok=True)
            p.write_bytes(urllib.request.urlopen(urllib.request.Request(d["document"]["url"], headers={"User-Agent": "Mozilla/5.0 (compatible; ZdraveCesko-HSPA/1.0)"}), timeout=120).read())
        texty = [re.sub(r"\s+", " ", subprocess.run(["pdftotext", *a, str(p), "-"], capture_output=True).stdout.decode("utf-8", "replace")) for a in (["-layout"], ["-raw"], [])]
        polozky = []

        def projdi(o):
            if isinstance(o, dict):
                if isinstance(o.get("mapping"), dict) and "name" in o:
                    polozky.append(o)
                for v in o.values():
                    projdi(v)
            elif isinstance(o, list):
                for v in o:
                    projdi(v)

        projdi(d)
        ok, chybi, bez, rucne = 0, [], 0, 0
        for o in polozky:
            hodn = [(k, o[k]["value"]) for k in ("baseline", "target", "target_2035") if isinstance(o.get(k), dict) and o[k].get("value") is not None and cisla(o[k]["value"])]
            if not hodn:
                bez += 1
                continue
            slova = holy(re.sub(r"^[\d.]+ ", "", o["name"])).split()
            nej = None
            for t in texty:
                h = holy(t)
                for n in (6, 4, 3):
                    for m in re.finditer(re.escape(" ".join(slova[:n])), h):
                        okoli = set(re.findall(r"\d+", h[max(0, m.start() - OKOLI) : m.end() + OKOLI]))
                        mimo = [f"{k} {c}" for k, v in hodn for c in cisla(v) if not all(x in okoli or x.lstrip("0") in okoli for x in rozloz(c, okoli))]
                        if nej is None or len(mimo) < len(nej):
                            nej = mimo
                    if nej == []:
                        break
                if nej == []:
                    break
            if nej == []:
                ok += 1
            elif o["name"] in RUCNE.get(s, {}):
                rucne += 1
            else:
                chybi.append((o["name"], "název v textu nenalezen" if nej is None else ", ".join(nej)))
        vys.append((s, len(polozky), ok, rucne, bez, chybi, hashlib.sha256(p.read_bytes()).hexdigest()))
        print(s, "ukazatelů", len(polozky), "ověřeno", ok, "očima", rucne, "bez čísla", bez, "k ruční kontrole", len(chybi))
        for n, c in chybi:
            print("   ", n[:90], "|", c)
    if "--zapis" in sys.argv:
        r = ["# Protokol: hodnoty strategií proti jejich PDF", "", f"Generuje `python3 ingest/vypocty/strategie-opisy/over.py --zapis`, naposledy {datetime.date.today().isoformat()}.", "", "| Soubor | Ukazatelů | Ověřeno skriptem | Ověřeno očima | Bez číselné hodnoty | K ruční kontrole | Otisk PDF |", "|---|---|---|---|---|---|---|"]
        r += [f"| {s}.json | {a} | {b} | {r_} | {c} | {len(x)} | `{o[:12]}` |" for s, a, b, r_, c, x, o in vys]
        r += ["", "## K ruční kontrole", "", "Ověření očima je zapsané v `rucne.json`.", ""] + [f"- {s}: {n} ({c})" for s, _, _, _, _, x, _ in vys for n, c in x]
        (TADY / "protokol.md").write_text("\n".join(r) + "\n", "utf-8")


def rozloz(c, okoli):
    """Číslo 17 990 nebo 62,7 je v očištěném textu rozdělené mezerou."""
    casti = [x for x in c.split(".") if x]
    if len(casti[0]) > 3 and casti[0] not in okoli:
        s = f"{int(casti[0]):,}".split(",")
        casti = s + casti[1:]
    return casti


if __name__ == "__main__":
    main()
