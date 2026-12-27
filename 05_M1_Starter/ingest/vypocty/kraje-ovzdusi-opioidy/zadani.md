# Zadání: prachové částice a opioidy za kraje

**Otázka.** Jaký vzduch dýchají lidé v jednotlivých krajích a kolik opioidních léků proti bolesti berou, když to spočítáme z veřejných dat?

| Ukazatel | Definice | Období |
|---|---|---|
| `pm25_expozice` | pětiletý průměr PM2,5 ve čtvercích 1 km (ČHMÚ) vážený počtem lidí, kteří ve čtverci bydlí (sčítání 2021) | 2021–2025 |
| `spotreba_opioidu_kraje` | definované denní dávky léků ATC N02A na 1 000 obyvatel a den, hrazené léky, kraj bydliště | 2025 |

## Pasti

1. Čtverce sčítání a čtverce ČHMÚ leží v různých souřadnicových systémech. Rozhoduje střed čtverce sčítání. U 10 840 lidí na hranici státu leží mimo síť a bere se nejbližší čtverec.
2. Hranice krajů je zjednodušená, počty obyvatel krajů proto nesedí přesně (do 3 %). Na průměr to nemá vliv, sousední čtverce se liší o desetiny.
3. Opioidy: Česko obsahuje i lidi bez uvedeného kraje (CZ099). ÚZIS nemá léky, které si pacient zaplatil sám, proto vychází o desetinu méně než dodávky podle SÚKL.
4. Dřívější mapa opioidů tvrdila, že nejvíc bere Praha. Podle dat bere nejméně ze všech krajů.

## Co za kraje spočítat nejde (stav 27. 12. 2026)

- **Dárci orgánů.** KST zveřejňuje dárce jen podle sedmi transplantačních center, jejichž spádové oblasti nejsou kraje.
- **Pracovníci dlouhodobé péče.** Registr poskytovatelů sociálních služeb (MPSV) má personál jen jako přílohy PDF u jednotlivých služeb.
- **Výdaje krajů na prevenci.** Státní pokladna má paragraf 3541 (prevence závislostí), šest krajů na něm za rok 2025 neúčtuje nic, zřejmě proto, že stejné programy vede jinde, například mezi sociálními službami. Srovnání by měřilo účtování, ne prevenci.
- **Polypragmazie.** Otevřená data ÚZIS počítají pacienty za každý lék zvlášť, počet léků na jednoho člověka z nich nejde zjistit.
