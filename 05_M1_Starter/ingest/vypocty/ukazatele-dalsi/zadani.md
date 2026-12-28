# Zadání: devatenáct ukazatelů z otevřených dat, které se dosud opisovaly

**Otázka.** Vyjdou z veřejných souborů stejná čísla, jaká web ukazuje, a jsou k dispozici novější roky?

Vzorec každého ukazatele je v poli `vypocet` v `data/ukazatele-dalsi.json` a v kartě ukazatele.

## Co přepočet změnil

- **Předčasné porody:** řada z otevřených dat o rodičkách (NR-12-16), nově rok 2025 (6,7 %).
- **Očkování hexavakcínou:** doplněný rok 2019.
- Ostatních sedmnáct řad vyšlo beze změny.

## Pasti

1. **Úhrady podle segmentů.** Podsegment 1.7.1 je „z toho“ uvnitř 1.7 a nesčítá se podruhé. Popisek roku „2024_pol“ ve zdroji zní jako pololetí, součet 504,8 mld. Kč ale odpovídá celému roku.
2. **Dojezdy záchranky.** Rok 2025 (90,23 %) zkresluje podezřelý výkaz Zlínského kraje. V datech je, web ukazuje rok 2024.
3. **Program časného záchytu rakoviny plic.** Čitatel je součet od roku 2022, jmenovatel odhad 500 000 osob.
4. **Předčasné porody.** Perinatální zpráva ÚZIS má za rok 2024 o 13 případů méně než otevřená data.

## Jak přepočítat

```
python3 ingest/vypocty/ukazatele-dalsi/vstup.py <složka>   # jen při nových datech
python3 ingest/vypocty/ukazatele-dalsi/vypocet.py
python3 ingest/vypocty/ukazatele-dalsi/zapis.py
node ingest/vypocty/ukazatele-dalsi/kontrola.mjs --zapis
```
