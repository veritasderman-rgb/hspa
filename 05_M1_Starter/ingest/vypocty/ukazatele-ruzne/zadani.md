# Zadání: celostátní ukazatele z OECD, ČSÚ, SÚKL, ÚZIS, NMS a České nefrologické společnosti

**Otázka.** Sedí čísla devatenácti ukazatelů, když je z veřejných souborů spočítá skript, a jsou k dispozici novější roky?

Vzorec každého ukazatele je v poli `vypocet` v `data/ukazatele-ruzne.json` a v kartě ukazatele. Soubor `vstup/hodnoty.csv` drží jen řádky vybrané ze zdrojů, adresy a otisky všech zdrojových souborů jsou ve `vstup.json`.

## Co přepočet změnil

- **Předávkování drogami 2022:** 60 případů místo 53, tedy 9,0 místo 8,0 na milion.
- **Velmi předčasné porody:** řada z otevřených dat místo ročenky, nově do roku 2025 (90,4 %).
- **Úmrtí doma nebo v hospici:** nově rok 2025 (31,1 %).
- **Asistovaná reprodukce:** česká řada 2016–2024 z otevřených dat místo tří bodů, z nichž dva byly přibližné.
- **Dětští psychiatři, peritoneální dialýza, přístroje PET:** doplněné chybějící roky.
- **Psychiatři 2022 a 2023:** 16,5 místo 16,2 a 16,4.

## Pasti

1. **Předávkování.** Řádek „celkem“ do roku 2022 benzodiazepiny neobsahuje, od roku 2023 ano.
2. **Předčasné porody.** Typ zařízení 3 je perinatologické centrum intenzivní péče. Otevřená data mají v centrech o několik dětí víc než ročenka.
3. **Asistovaná reprodukce.** Bez darování vajíček (ED), jejich zamrazení (FROO) a jiných cyklů. ESHRE počítá jinak, za rok 2019 uvádí 3 621, z otevřených dat vychází 3 815.
4. **Domácí péče.** Přepočet na obyvatele se přebírá z ÚZIS, od vlastního se liší do 1 %.
5. **Lůžka intenzivní péče.** Počítá se 365 dnů i v přestupném roce.
6. **Omezená dostupnost léků.** Rok 2026 je stav k 30. 11., ne ke konci roku.
7. **Porodní asistentky.** Rok 2026 je jen první čtvrtletí, druhé má neúplný počet porodů.

## Jak přepočítat

```
python3 ingest/vypocty/ukazatele-ruzne/vstup.py <složka>   # jen při nových datech
python3 ingest/vypocty/ukazatele-ruzne/vypocet.py
python3 ingest/vypocty/ukazatele-ruzne/zapis.py
node ingest/vypocty/ukazatele-ruzne/kontrola.mjs --zapis
```
