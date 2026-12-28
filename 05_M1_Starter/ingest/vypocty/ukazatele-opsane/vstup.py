#!/usr/bin/env python3
"""Ověří ruční opisy: stáhne zdroj, najde v něm citát a zapíše otisky. Čísla nemění.

    python3 ingest/vypocty/ukazatele-opsane/vstup.py [složka s textem zdrojů]

Opisy se upravují ručně ve vstup/opisy.json. Každý řádek má citát ze zdroje a výraz složený jen z čísel citátu.
Způsob ověření zdroje: „text“ = citát hledá tento skript, „obrazek“ = číslo je v PDF jen jako obrázek a přečetla ho
redakce, „ctenar“ = web skriptu neodpovídá a stránku otevřela redakce v prohlížeči, „nedostupny“ = teď nejde ověřit.
U „obrazek“ a „ctenar“ datum ověření zapisuje redakce ručně do pole `overeno` u zdroje, po každé změně citátu znovu.
Čtení PDF potřebuje program pdftotext. Weby ÚZIS a NZIP odmítají cloudové adresy, stáhněte je z běžného počítače.
"""
import datetime
import hashlib
import html
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

TADY = Path(__file__).resolve().parent
CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else TADY.parents[1] / "cache" / "opisy"
D = json.loads((TADY / "vstup" / "opisy.json").read_text("utf-8"))


def text(id_, url):
    p = CACHE / f"zdroj-{id_}"
    if not p.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        p.write_bytes(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; ZdraveCesko-HSPA/1.0)"}), timeout=120).read())
    b = p.read_bytes()
    if b[:4] == b"%PDF":
        t = subprocess.run(["pdftotext", "-layout", str(p), "-"], capture_output=True, check=True).stdout.decode("utf-8", "replace")
    else:
        t = b.decode("utf-8", "replace")
        if "<" in t[:200]:
            t = html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"<(script|style)[\s\S]*?</\1>", " ", t)))
    return re.sub(r"\s+", " ", t), hashlib.sha256(b).hexdigest()


def otisk_citatu(id_):
    return hashlib.sha256("\n".join(sorted(f"{r['ukazatel']} {r['rok']} {r['vzorec']} {r['citat']}" for r in D["opisy"] if r["zdroj"] == id_)).encode()).hexdigest()[:16]


def main():
    dnes, stare = datetime.date.today().isoformat(), {}
    if (TADY / "vstup.json").exists():
        stare = {z["soubor"]: z for z in json.loads((TADY / "vstup.json").read_text("utf-8"))["zdroje"]}
    zdroje, chyby = [], []
    for id_, z in D["zdroje"].items():
        zaznam = {"soubor": id_, "url": z["url"], "zpusob": z["zpusob"], "citaty": otisk_citatu(id_)}
        puvodni = stare.get(id_, {})
        beze_zmeny = (puvodni.get("url"), puvodni.get("zpusob"), puvodni.get("citaty")) == (z["url"], z["zpusob"], zaznam["citaty"])
        if z["zpusob"] == "text":
            try:
                t, otisk = text(id_, z["url"])
            except Exception as e:  # dřívější ověření platí, jen když se citáty ani adresa nezměnily
                print("nedostupné", id_, e)
                zaznam = puvodni if beze_zmeny else zaznam | {"overeno": None}
            else:
                for c in {c for r in D["opisy"] if r["zdroj"] == id_ for c in r["citat"].split(" | ")}:
                    if c not in t:
                        chyby.append(f"{id_}: ve zdroji není „{c[:80]}“")
                zaznam |= {"overeno": dnes, "sha256": otisk}
        else:
            zaznam["overeno"] = z.get("overeno")
        zdroje.append(zaznam)
    if chyby:
        sys.exit("\n".join(chyby))
    (TADY / "vstup.json").write_text(json.dumps({"stazeno": dnes, "vyber": [{"soubor": "vstup/opisy.json", "sha256": hashlib.sha256((TADY / "vstup" / "opisy.json").read_bytes()).hexdigest()}], "zdroje": zdroje}, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(f"citáty ověřeny u {sum(z['zpusob'] == 'text' for z in zdroje)} zdrojů")


if __name__ == "__main__":
    main()
