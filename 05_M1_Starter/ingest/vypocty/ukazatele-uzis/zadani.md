# Zadání: celostátní ukazatele z otevřených dat ÚZIS

**Otázka.** Sedí čísla, která web u šestnácti ukazatelů uvádí, když je spočítá skript, a ne člověk nebo AI při psaní karty?

Vzorec každého ukazatele je v poli `vypocet` v `data/ukazatele-uzis.json` a v kartě ukazatele. Počítají se všechny roky, které zdroj má.

## Pasti

1. **Léčená demence.** Sloupec `demence_lecba` už Alzheimerovu nemoc obsahuje. Kdo sečte oba sloupce, dostane 98 místo 60. Jmenovatel jsou lidé 65+ na konci roku.
2. **Čekání na kolonoskopii.** Prostý průměr čtyř čtvrtletí, protože zdroj neuvádí počty pacientů. Rok 2024 vychází přesně 84,25 dne, web uvádí 84,2.
3. **Medikační pochybení.** Počet pacientů se opakuje u každého druhu události. Bere se jen z řádku R33S01. Název jedné kategorie obsahuje čárku.
4. **Porody.** Nástřih hráze se zobrazuje jen do roku 2024, od dubna 2025 se změnil formulář hlášení. Poranění III.–IV. stupně je vyplněné od roku 2016.
5. **Kyčle.** Ročník 2025 se nezobrazuje, děti ještě neměly rok na dokončení tří vyšetření.
6. **Jmenovatelé.** Pokusy o sebevraždu: stav k 1. 1. Kapavka a kolorektální karcinom: průměr roku (Eurostat). Rok očkování proti chřipce je konec sezony.

## Jak přepočítat

```
python3 ingest/vypocty/ukazatele-uzis/vstup.py <složka>   # jen při nových datech
python3 ingest/vypocty/ukazatele-uzis/vypocet.py
python3 ingest/vypocty/ukazatele-uzis/zapis.py
node ingest/vypocty/ukazatele-uzis/kontrola.mjs --zapis
```
