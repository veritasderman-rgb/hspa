#!/usr/bin/env python3
"""Ověří, že doslovné citace v ručně sepsaných datech na uvedených adresách pořád stojí.

    python3 ingest/vypocty/citace/over.py [--zapis]

Projde každý záznam s poli `citace` a `url`, stránku nebo PDF stáhne a citaci v textu najde. Data nemění.
Záznam s `"doslova": false` je shrnutí vlastními slovy, web ho ukazuje bez uvozovek a skript ho přeskočí.
Porovnává se bez mezer, uvozovek a interpunkce. Vynechaná místa (… nebo [...]) dělí citaci na části, hledá se každá.
Co skript nepřečte (obrázek, tabulka ve sloupcích), ověřila redakce očima a zapsala do rucne.json i s citací;
když se citace změní, ověření neplatí. Potřebuje program pdftotext.
"""
import concurrent.futures as cf
import datetime
import hashlib
import html
import io
import json
import re
import subprocess
import sys
import unicodedata
import zipfile
from pathlib import Path

TADY = Path(__file__).resolve().parent
ROOT = TADY.parents[2]
CACHE = ROOT / "ingest" / "cache" / "citace"
VZ = ROOT / "ingest" / "manual" / "pojistovny" / "vz-text"
RUCNE = json.loads((TADY / "rucne.json").read_text("utf-8"))
SOUBORY = ["pojistovny-smluvni-programy", "pojistovny-dostupnost", "pojistovny-instituce", "pojistovny-fond-pravidla", "pojistovny-prispevky", "pojistovny-fond-bilance", "ltc-scenare"]


def holy(t):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", t.lower()).encode("ascii", "ignore").decode())


def text(url):
    if url.startswith("vz-text/"):  # výroční zpráva převedená na text v repu
        return [holy((VZ / url[8:]).read_text("utf-8"))], "vz"
    url = url.split("#")[0]
    p = CACHE / hashlib.md5(url.encode()).hexdigest()
    if not p.exists():
        r = subprocess.run(["curl", "-sSL", "-m", "60", "-A", "Mozilla/5.0 (compatible; ZdraveCesko-HSPA/1.0)", "-w", "%{http_code}", "-o", str(p), url], capture_output=True, text=True)
        if r.stdout != "200":
            p.unlink(missing_ok=True)
            return None, r.stdout or "bez odpovědi"
    b = p.read_bytes()
    if b[:4] == b"%PDF":
        casti = [subprocess.run(["pdftotext", *a, str(p), "-"], capture_output=True).stdout.decode("utf-8", "replace") for a in ([], ["-layout"], ["-raw"])]
        return [holy(c) for c in casti], "pdf"
    if b[:2] == b"PK":
        return [holy(re.sub(r"<[^>]+>", " ", zipfile.ZipFile(io.BytesIO(b)).read("word/document.xml").decode()))], "docx"
    t = b.decode("utf-8", "replace")
    if "charset=windows-1250" in t[:3000].lower():
        t = b.decode("cp1250", "replace")
    cisty = html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"<(script|style)[\s\S]*?</\1>", " ", t)))
    return [holy(cisty), holy(html.unescape(t).replace("\\u003c", "<"))], "html"


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    zaz = []

    def projdi(s, o, cesta):
        if isinstance(o, dict):
            if isinstance(o.get("citace"), str) and isinstance(o.get("url"), str):
                zaz.append((s, cesta, o["citace"], o["url"], o.get("doslova", True)))
            elif isinstance(o.get("citace"), str) and str(o.get("soubor") or "").endswith(".txt"):
                zaz.append((s, cesta, o["citace"], f"vz-text/{o['soubor']}", o.get("doslova", True)))
            for k, v in o.items():
                if isinstance(v, str) and (k.startswith("quote") or k.endswith("_quote")):
                    zaz.append((s, f"{cesta}.{k}", v, zdroj, o.get("doslova", True)))
                projdi(s, v, f"{cesta}.{k}" if cesta else k)
        elif isinstance(o, list):
            for n, v in enumerate(o):
                projdi(s, v, f"{cesta}[{(v.get('id') or v.get('kod') or n) if isinstance(v, dict) else n}]")

    for s in SOUBORY:
        d = json.loads((ROOT / "data" / f"{s}.json").read_text("utf-8"))
        zdroj = d["source"]["url"] if s == "ltc-scenare" else ""  # citace studie mají jeden společný zdroj
        projdi(s, d, "")
    adresy = sorted({z[3].split("#")[0] for z in zaz})
    with cf.ThreadPoolExecutor(6) as e:
        t = dict(zip(adresy, e.map(text, adresy)))
    vys = []
    for s, c, q, u, doslova in zaz:
        if not doslova:
            vys.append((s, c, u, "parafráze", ""))
            continue
        if RUCNE.get(s, {}).get(c, {}).get("citace") == q:
            vys.append((s, c, u, "očima", ""))
            continue
        tt, stav = t[u.split("#")[0]]
        if tt is None:
            vys.append((s, c, u, "nedostupné", stav))
            continue
        casti = [holy(x) for x in re.split(r"…|\[\.\.\.\]|\.\.\.", q) if len(holy(x)) > 5]
        chybi = [x for x in casti if not any(x in y for y in tt)]
        if chybi and stav == "pdf" and not any(len(y) > 500 for y in tt):
            vys.append((s, c, u, "sken bez textu", ""))
        else:
            vys.append((s, c, u, "nenalezeno" if chybi else "ověřeno", q[:110] if chybi else ""))
    r = ["# Protokol: citace v ručně sepsaných datech", "", f"Generuje `python3 ingest/vypocty/citace/over.py --zapis`, naposledy {datetime.date.today().isoformat()}.", "", "| Soubor | Citací | Ověřeno | Ověřeno očima | Shrnutí vlastními slovy | Nenalezeno | Nedostupné nebo sken |", "|---|---|---|---|---|---|---|"]
    for s in SOUBORY:
        x = [v[3] for v in vys if v[0] == s]
        r.append(f"| {s}.json | {len(x)} | {x.count('ověřeno')} | {x.count('očima')} | {x.count('parafráze')} | {x.count('nenalezeno')} | {x.count('nedostupné') + x.count('sken bez textu')} |")
    r += ["", "## K ruční kontrole", ""] + [f"- {v[0]} `{v[1]}`: {v[3]} {v[4]} ({v[2]})" for v in vys if v[3] not in ("ověřeno", "očima", "parafráze")]
    print("\n".join(r[4:]))
    if "--zapis" in sys.argv:
        (TADY / "protokol.md").write_text("\n".join(r) + "\n", "utf-8")


if __name__ == "__main__":
    main()
