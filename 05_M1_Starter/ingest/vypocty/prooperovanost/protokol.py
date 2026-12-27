#!/usr/bin/env python3
"""Deset kol kontroly prooperovanosti. Zapíše protokol.md; skončí chybou, když tvrdá kontrola neprojde.

    python3 ingest/vypocty/prooperovanost/protokol.py     (po vypocet.py --cache)
"""
import csv
import hashlib
import json
import math
import sqlite3
import subprocess
import sys
from collections import Counter

import vypocet as V

DATA = json.loads((V.ROOT / "data" / "prooperovanost.json").read_text("utf-8"))["diagnozy"]
L, CHYBY = [], []
# Vnější srovnání, opsáno 27. 12. 2026 z veřejných stránek
SVOD = {"c25": {2019: 2546, 2020: 2579, 2021: 2413, 2022: 2485, 2023: 2635, 2024: 2551},
        "c34": {2019: 6862, 2020: 6272, 2021: 6215, 2022: 6673, 2023: 6517, 2024: 6571}}
PUK = {"c25": {2023: 865, 2024: 962}, "c34": {2023: 1112, 2024: 1194}}


def kolo(n, nazev):
    L.append(f"\n## {n}. {nazev}\n")


def p(t):
    L.append(t)


def tvrda(ok, t):
    p(f"- {'✓' if ok else '✗ CHYBA:'} {t}")
    if not ok:
        CHYBY.append(t)


def cz(x, d=1):
    return f"{x:.{d}f}".replace(".", ",")


syrova, radky = {}, {}
POTREBNE = None
for dg in V.DIAGNOZY:
    radky[dg] = list(V.nacti(dg))
    with open(V.CACHE / f"otevrena-data-{dg}.csv", encoding="utf-8-sig", newline="") as f:
        h = f.readline(); f.seek(0)
        keep = []
        for r in csv.DictReader(f, delimiter=";" if ";" in h else ","):
            keep.append({k: r[k] for k in ("id", "rok_dg", "kraj_kod", "stadium", "vekova_kategorie_10let_dg", "novotvar_poradi_dg", "je_pl_oper", "je_mdt",
                                           "pl_hp_drg_prvni", "pl_hp_drg_posledni", "umrti", "time_datum_dg_to_umrti", "DCCI")}
                        | {"kody": {r[f"pl_kod_lecby_{i}"].strip() for i in range(1, 21)} - {""}, "nl": {r[f"nl_kod_lecby_{i}"].strip() for i in range(1, 21)} - {""}, "sloupcu": len(r)})
        syrova[dg] = keep

kolo(1, "Vstupní soubory")
for s, dg in zip(V.VSTUP["soubory"], V.DIAGNOZY):
    x = syrova[dg]
    tvrda(hashlib.sha256((V.CACHE / s["soubor"]).read_bytes()).hexdigest() == s["sha256"], f"{dg.upper()}: otisk SHA-256 souhlasí se zadáním")
    tvrda(len(x) == s["radku"] and x[0]["sloupcu"] == s["sloupcu"], f"{dg.upper()}: {len(x)} řádků, {x[0]['sloupcu']} sloupců")
    tvrda(len({r["id"] for r in x}) == len(x), f"{dg.upper()}: žádné opakované id řádku")
    tvrda({int(r["rok_dg"]) for r in x} == set(range(2011, 2025)), f"{dg.upper()}: roky 2011–2024 bez mezery")
    tvrda({r["kraj_kod"] for r in x} == {k for k, _ in V.KRAJE}, f"{dg.upper()}: právě 14 krajů, žádný řádek bez kraje")
    tvrda({r["stadium"] for r in x} <= set("1234XY"), f"{dg.upper()}: stadia jen z číselníku")
    tvrda({r["vekova_kategorie_10let_dg"] for r in x} <= set(V.VEK), f"{dg.upper()}: věkové skupiny jen z číselníku")

kolo(2, "Druhý přepočet v jiném jazyce (Node)")
q = subprocess.run(["node", str(V.TADY / "kontrola.mjs")], capture_output=True, text=True)
tvrda(q.returncode == 0, (q.stdout + q.stderr).strip().lstrip("✓ "))

kolo(3, "Třetí přepočet v SQL nad databází")
db = sqlite3.connect(":memory:")
db.execute("create table n(dg,id,rok int,kraj,stadium,vek,mdt int,d1,d2)"); db.execute("create table k(dg,id,kod)"); db.execute("create table resekcni(dg,kod)")
for dg, x in syrova.items():
    db.executemany("insert into n values(?,?,?,?,?,?,?,?,?)", [(dg, r["id"], int(r["rok_dg"]), r["kraj_kod"], r["stadium"], r["vekova_kategorie_10let_dg"], r["je_mdt"] == "1", r["pl_hp_drg_prvni"][:6], r["pl_hp_drg_posledni"][:6]) for r in x])
    db.executemany("insert into k values(?,?,?)", [(dg, r["id"], c) for r in x for c in r["kody"]])
    db.executemany("insert into resekcni values(?,?)", [(dg, c) for c in V.DIAGNOZY[dg]["kody"]])
db.execute("create index i on k(dg,id)")
db.execute("""create table v as select n.*, (exists(select 1 from k join resekcni r on r.dg=k.dg and r.kod=k.kod where k.dg=n.dg and k.id=n.id)
              or (n.dg='c34' and (d1 in('04-I02','04-I03') or d2 in('04-I02','04-I03')))) as res from n""")
for dg, d in DATA.items():
    s = {r[0]: r[1:] for r in db.execute("select rok,count(*),sum(res),sum(mdt) from v where dg=? group by rok", (dg,))}
    tvrda(all(s[r["rok"]] == (r["vsichni"]["nemocnych"], r["vsichni"]["pocet"], r["tym"]["pocet"]) for r in d["roky"]), f"{dg.upper()}: počty nemocných, resekcí a týmů po letech sedí")
    s = {r[0]: r[1:] for r in db.execute("select kraj,count(*),sum(res) from v where dg=? and rok between 2021 and 2024 and stadium in('1','2','3') group by kraj", (dg,))}
    tvrda(all(s[r["kod"]] == (r["nemocnych"], r["pocet"]) for r in d["kraje_resekce"]), f"{dg.upper()}: kraje sedí")
    s = {V.VEK[r[0]]: r[1:] for r in db.execute("select vek,count(*),sum(res) from v where dg=? and rok between 2021 and 2024 and stadium in('1','2') group by vek", (dg,))}
    tvrda(all(s[r["vek"]] == (r["nemocnych"], r["pocet"]) for r in d["vek_resekce"]), f"{dg.upper()}: věkové skupiny sedí")

kolo(4, "Jmenovatel proti veřejné statistice registru (SVOD)")
p("SVOD počítá osoby, naše sada nádory. U plic navíc zahrnuje C33 (průdušnice).\n")
p("| Diagnóza | Rok | Naše sada | SVOD | Rozdíl | Podíl resekcí, náš jmenovatel | Podíl, jmenovatel SVOD |\n|---|---|---|---|---|---|---|")
for dg, d in DATA.items():
    for r in d["roky"]:
        if (s := SVOD[dg].get(r["rok"])):
            v = r["vsichni"]; roz = 100 * (v["nemocnych"] / s - 1)
            p(f"| {dg.upper()} | {r['rok']} | {v['nemocnych']} | {s} | {cz(roz)} % | {cz(v['podil'])} % | {cz(100 * v['pocet'] / s)} % |")
            if abs(roz) > 7: CHYBY.append("jmenovatel mimo toleranci")
p("")
tvrda("jmenovatel mimo toleranci" not in CHYBY, "rozdíl jmenovatele nikde nepřesahuje 7 %")

kolo(5, "Čitatel proti počtům operací, které zveřejňují pojišťovny (PUK)")
p("PUK počítá operace podle roku výkonu a u slinivky pro všechny diagnózy, my podle roku diagnózy jen C25 nebo C34. Náš počet má být nižší nebo podobný, ne vyšší.\n")
p("| Diagnóza | Rok | Naše resekce | PUK | Podíl |\n|---|---|---|---|---|")
for dg in PUK:
    for y, c in PUK[dg].items():
        o = next(r for r in DATA[dg]["roky"] if r["rok"] == y)["vsichni"]["pocet"]
        p(f"| {dg.upper()} | {y} | {o} | {c} | {cz(100 * o / c, 0)} % |")
        if o > c: CHYBY.append("víc resekcí než PUK")
p("")
tvrda("víc resekcí než PUK" not in CHYBY, "nikde nevychází víc resekcí než v PUK")

kolo(6, "Co udělá jiná definice operace (rok diagnózy 2024)")
p("| Diagnóza | Definice | Resekcí | Podíl |\n|---|---|---|---|")
drg = lambda r, b: r["pl_hp_drg_prvni"][:6] in b or r["pl_hp_drg_posledni"][:6] in b
VAR = {"c25": [("použitá: kódy 51321, 51323, 51327", lambda r, K: r["kody"] & K),
               ("+ hospitalizace v DRG 07-I01 (velké resekce slinivky)", lambda r, K: r["kody"] & K or drg(r, ["07-I01"])),
               ("+ DRG 07-I01 a 07-I03 (i menší výkony)", lambda r, K: r["kody"] & K or drg(r, ["07-I01", "07-I03"])),
               ("+ lokální excize 51329", lambda r, K: r["kody"] & (K | {"51329"})),
               ("+ resekce v následné léčbě", lambda r, K: (r["kody"] | r["nl"]) & K),
               ("příznak je_pl_oper (zahrnuje stenty a endoskopii, nepoužívat)", lambda r, K: r["je_pl_oper"] == "1")],
       "c34": [("použitá: kódy a DRG 04-I02, 04-I03", lambda r, K: r["kody"] & K or drg(r, ["04-I02", "04-I03"])),
               ("jen kódy výkonů (chybí robotické resekce)", lambda r, K: r["kody"] & K),
               ("bez klínovitých resekcí", lambda r, K: r["kody"] & (K - {"57251", "90842"}) or drg(r, ["04-I02"])),
               ("+ resekce v následné léčbě", lambda r, K: (r["kody"] | r["nl"]) & K or drg(r, ["04-I02", "04-I03"])),
               ("příznak je_pl_oper (nepoužívat)", lambda r, K: r["je_pl_oper"] == "1")]}
for dg, v in VAR.items():
    x = [r for r in syrova[dg] if r["rok_dg"] == "2024"]; K = set(V.DIAGNOZY[dg]["kody"])
    for i, (nazev, f) in enumerate(v):
        k = sum(bool(f(r, K)) for r in x)
        p(f"| {dg.upper()} | {nazev} | {k} | {cz(100 * k / len(x))} % |")
        if i == 0 and k != DATA[dg]["roky"][-1]["vsichni"]["pocet"]: CHYBY.append("definice v protokolu neodpovídá výpočtu")

kolo(7, "Opakované nádory a neúplné záznamy")
for dg, x in syrova.items():
    a = [(r, s) for r, s in zip(x, radky[dg]) if 2021 <= s["rok"] <= 2024]
    vse = 100 * sum(s["res"] for _, s in a) / len(a)
    prv = [s for r, s in a if r["novotvar_poradi_dg"] == "1"]; zn = [s for _, s in a if s["stadium"] in "1234"]
    pp = lambda v: cz(100 * sum(s["res"] for s in v) / len(v))
    p(f"- {dg.upper()} 2021–2024: všechny nádory {cz(vse)} %, jen první nádor téže diagnózy u člověka {pp(prv)} % ({len(a) - len(prv)} dalších nádorů), jen se známým stadiem {pp(zn)} % ({len(zn)} z {len(a)}).")

kolo(8, "Součty a rozsahy")
for dg, d in DATA.items():
    n = sum(s["nemocnych"] for s in d["stadia"]); k = sum(s["pocet"] for s in d["stadia"])
    tvrda((n, k) == (d["celkem"]["nemocnych"], d["celkem"]["pocet"]), f"{dg.upper()}: součet stadií = celek ({k} z {n})")
    r4 = [r["vsichni"] for r in d["roky"] if r["rok"] >= 2021]
    tvrda((sum(x["nemocnych"] for x in r4), sum(x["pocet"] for x in r4)) == (n, k), f"{dg.upper()}: součet let 2021–2024 = celek")
    st = {s["stadium"]: s for s in d["stadia"]}; kr = d["kraje_resekce"]
    tvrda(sum(x["pocet"] for x in kr) == sum(st[s]["pocet"] for s in "123"), f"{dg.upper()}: součet krajů = stadia I–III")
    tvrda(abs(sum(x["ocekavano"] for x in kr) - sum(x["pocet"] for x in kr)) < 1, f"{dg.upper()}: očekávané počty se sečtou na skutečné")
    def projdi(o):
        if isinstance(o, dict):
            if "podil" in o:
                yield o
            for v in o.values(): yield from projdi(v)
        elif isinstance(o, list):
            for v in o: yield from projdi(v)
    vs = list(projdi(d))
    tvrda(all(0 <= x["od"] <= x["podil"] <= x["do"] <= 100 and abs(x["podil"] - 100 * x["pocet"] / x["nemocnych"]) < 0.0501 and x["nemocnych"] >= 10 for x in vs), f"{dg.upper()}: {len(vs)} podílů leží ve svém intervalu, odpovídá počtům a stojí aspoň na 10 lidech")

kolo(9, "Je rozdíl mezi kraji větší než náhoda a vydrží v čase?")
for dg in DATA:
    v = [r for r in radky[dg] if 2021 <= r["rok"] <= 2024 and r["stadium"] in "123"]
    # Mantel-Haenszel po krocích: chí-kvadrát očekávaných počtů po standardizaci věk × stadium × přidružené nemoci
    def oe(rs, vr):
        sz = {k: sum(r["res"] for r in x) / len(x) for k, x in V.rozdel(rs, vr).items()}
        return {k: (sum(r["res"] for r in x), sum(sz[vr(r)] for r in x), sum(sz[vr(r)] * (1 - sz[vr(r)]) for r in x)) for k, x in V.rozdel(rs, lambda r: r["kraj"]).items()}
    A = oe(v, lambda r: (r["vek"], r["stadium"])); B = oe(v, lambda r: (r["vek"], r["stadium"], min(r["pridruzene"], 2)))
    chi = sum((o - e) ** 2 / q for o, e, q in A.values())
    x1 = oe([r for r in v if r["rok"] <= 2022], lambda r: (r["vek"], r["stadium"])); x2 = oe([r for r in v if r["rok"] >= 2023], lambda r: (r["vek"], r["stadium"]))
    a = [x1[k][0] / x1[k][1] for k, _ in V.KRAJE]; b = [x2[k][0] / x2[k][1] for k, _ in V.KRAJE]
    ma, mb = sum(a) / 14, sum(b) / 14
    kor = sum((i - ma) * (j - mb) for i, j in zip(a, b)) / math.sqrt(sum((i - ma) ** 2 for i in a) * sum((j - mb) ** 2 for j in b))
    tvrda(chi > 27.7, f"{dg.upper()}: chí-kvadrát rozdílů po očištění o věk a stadium {cz(chi)} při 13 stupních volnosti (hranice pro p < 0,01 je 27,7)")
    p(f"- {dg.upper()}: korelace krajských poměrů mezi lety 2021–2022 a 2023–2024 je {cz(kor, 2)}.")
    p("\n| Kraj | Skutečně | Očekáváno | Poměr | Poměr po přidání přidružených nemocí | 2021–2022 | 2023–2024 |\n|---|---|---|---|---|---|---|")
    for k, n in V.KRAJE:
        p(f"| {n} | {A[k][0]} | {cz(A[k][1])} | {cz(A[k][0] / A[k][1], 2)} | {cz(B[k][0] / B[k][1], 2)} | {cz(x1[k][0] / x1[k][1], 2)} | {cz(x2[k][0] / x2[k][1], 2)} |")
    p("")
    v2 = [r for r in v if r["rok"] >= 2023]
    ok = [r for r in v2 if r["res"]]; neok = [r for r in v2 if not r["res"]]
    p(f"- {dg.upper()}: vykázaný tým u {cz(100 * sum(r['mdt'] for r in ok) / len(ok))} % operovaných a {cz(100 * sum(r['mdt'] for r in neok) / len(neok))} % neoperovaných ve stadiích I–III (2023–2024).")

kolo(10, "Úmrtí po operaci")
for dg, d in DATA.items():
    op = [r for r in radky[dg] if r["den"] is not None]
    spatne = sum(r["umrti"] is not None and r["umrti"] < r["den"] for r in op)
    tvrda(spatne / len(op) < 0.002, f"{dg.upper()}: operaci zapsanou až po úmrtí má {spatne} z {len(op)} operovaných (chyba propojení registrů, z výpočtu úmrtí vynecháno)")
    op = [r for r in op if not (r["umrti"] is not None and r["umrti"] < r["den"])]
    for y in range(2018, 2025):
        v = [r for r in op if r["rok"] == y]; m = sum(r["umrti"] is not None and r["umrti"] - r["den"] <= 90 for r in v)
        p(f"  - {dg.upper()} {y}: {m} z {len(v)} zemřelo do 90 dnů ({cz(100 * m / len(v))} %), nejpozdější úmrtí v datech {int(max((r['umrti'] for r in v if r['umrti'] is not None), default=0))} dní od diagnózy")
p("\nRok 2024 se nezveřejňuje: sledování úmrtí u posledních diagnóz nemusí být úplné.")

hlava = f"# Protokol kontroly: prooperovanost\n\nVygenerováno skriptem `protokol.py`, needituj ručně. Vstup stažen {V.VSTUP['stazeno']}.\n\n**Výsledek: {'✗ ' + str(len(CHYBY)) + ' chyb' if CHYBY else '✓ všechny tvrdé kontroly prošly'}**\n"
(V.TADY / "protokol.md").write_text(hlava + "\n".join(L) + "\n", "utf-8")
print(hlava); [print("✗", c) for c in CHYBY]
sys.exit(bool(CHYBY))
