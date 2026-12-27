# Jak hodnotit centralizaci operací

Závazné pro každý text, video, glosu, indikátor i komentář k centrům vysoce
specializované péče (slinivka a játra, jícen, plíce, konečník, gynekologické a urologické
nádory). Vzniklo 27. 12. 2026 ze zpětné vazby odborníka k článku o čekání na operaci
slinivky. Čísla níže jsou ověřená k tomuto datu; před použitím ověř, zda nevyšla novější.

## Pravidlo 1: první otázka je, kolik nemocných se k operaci dostane

U země jako celku je hlavním ukazatelem **prooperovanost** (*resection rate*): podíl
nemocných s danou diagnózou, kterým byl nádor odstraněn operací. Úmrtnost po operaci
popisuje jen ty, kdo se na sál dostali. Země, která operuje málo pečlivě vybraných
pacientů, může mít výbornou pooperační úmrtnost a špatné výsledky u nemocných celkem.

Pořadí, ve kterém se na centralizaci ptej:

| Pořadí | Ukazatel | Co říká | Kdy ho lze číst |
|---|---|---|---|
| 1 | Prooperovanost v celé populaci, i podle stadia a kraje | kolik lidí dostalo šanci na vyléčení | po uzavření ročníku v onkologickém registru |
| 2 | Podíl operací v centrech, počet operací na centrum | zda se péče opravdu přesunula | po měsících |
| 3 | Čekání na operaci, podíl případů projednaných v týmu | jak funguje cesta pacienta | po měsících |
| 4 | Úmrtnost do 90 dní, komplikace, radikalita (R0) | bezpečnost a kvalita operace | nejdřív po roce, spíš po několika letech sloučených dat |
| 5 | Přežití všech nemocných s diagnózou | konečný výsledek | po letech |

Pooperační úmrtnost zůstává důležitá jako pojistka bezpečnosti a při srovnání pracovišť.
Vyšší prooperovanost je úspěch jen tehdy, když s ní neroste úmrtnost a počet neradikálních
operací. Vždy proto uváděj obojí.

## Pravidlo 2: úmrtnost ani přežití nehodnoť po měsících

- **Devadesátidenní úmrtnost** lze spočítat jen u pacientů, od jejichž operace uběhlo
  90 dní. K 18. 12. 2026 to po startu 1. 9. 2026 splňovali jen operovaní do 19. 9.
- **Malá čísla.** Při 858 operacích slinivky za rok 2024 (PUK, všechny diagnózy) připadá na 3,5 měsíce asi
  250 operací a při úmrtnosti 5,13 % asi 13 úmrtí. Náhodná nejistota je zhruba ±3 procentní
  body, takže změna o jeden či dva body se nepozná.
- Nepiš „nikdo to nezměřil“ jako výtku, dokud to měřit nejde. Napiš, **kdy** to půjde
  a **kdo** to má zveřejnit. Výtka patří tam, kde chybí výchozí hodnoty nebo metodika.
- Pokles úmrtnosti před 1. 9. 2026 nepřipisuj centralizaci dokončené až tímto dnem. U slinivky
  podle PUK [klesla ve všech typech nemocnic](https://puk.kancelarzp.cz/2026/01/05/potvrzeni-i-prekvapeni-po-aktualizaci-chirurgie/),
  nejen v centrech.
- PUK sám uvádí u [resekcí jater](https://puk.kancelarzp.cz/mortalita-po-resekci-jater/), že centra
  půjde korektně hodnotit až na datech za rok 2026.

## Pravidlo 3: u prooperovanosti vždy uveď jmenovatele

Definice nejsou jednotné (Strand 2012). U každého čísla napiš zemi, rok, diagnózu a z koho
se počítá: všichni nemocní, jen nemalobuněčné nádory, jen stadia I–II, jen nemetastatičtí.
Různé jmenovatele nestav vedle sebe jako rozdíl zemí. Nejčastější past jsou plíce:

| Údaj | Hodnota | Jmenovatel | Zdroj |
|---|---|---|---|
| Česko | asi 15 % | „pacienti s karcinomem plic“, rok neuveden | MZ ČR, TZ 25. 8. 2026 |
| Česko | 16,3 % (2024), 16,1 % (2023), 15,9 % (2019) | všechny nádory plic C34 | výpočet HSPA Monitor z dat ÚZIS |
| Dánsko | 25 % | tatáž tisková zpráva, rok neuveden | MZ ČR, TZ 25. 8. 2026 |
| Dánsko | 28,2 % (2024), 30,0 % (2023), 28,9 % (2022), 30,4 % (2021) | jen nemalobuněčný karcinom | Dansk Lunge Cancer Register, zpráva 2024, tab. 3.4.1 |

„Dánsko 30 %, my 15 %“ proto **nepiš**: třicítka je bez malobuněčných nádorů, u patnáctky
to nevíme. Srovnávej 15 % s 25 %, protože obě čísla pocházejí z jednoho zdroje. Dánský
registr uveď samostatně i s jmenovatelem. Dánský cíl je nejméně 26 % (NSCLC).

**České hodnoty počítáme sami** z otevřených dat ÚZIS, podle roku diagnózy a ze všech dospělých
s diagnózou: slinivka 17,2 % (2024), plíce 16,3 % (2024), plíce bez malobuněčných nádorů 18,6 %,
jen s určeným jiným typem 24,1 %. Dánským 28,2 % je nejblíž rozpětí 18,6 až 24,1 %. Zadání, skript
a pasti: `05_M1_Starter/ingest/vypocty/prooperovanost/`; řady po letech, krajích a věku:
`data/prooperovanost.csv`. Čísla nikdy nedopočítávej ručně, vezmi je z tabulky. Neodhaduj je
dělením počtu operací z PUK počtem nových případů: operace zahrnují i jiné diagnózy.

Podle jmen nemocnic zveřejňuje PUK [počty operací 2023–2025](https://puk.kancelarzp.cz/podklady-pro-centralizaci-chirurgie/),
výsledky (úmrtnost) jen bez jmen.

## Opora v literatuře

- **Gooiker et al. 2014**, Br J Surg, [10.1002/bjs.9468](https://doi.org/10.1002/bjs.9468),
  PMID 24844590. Nizozemsko, hlava slinivky, 11 160 nemocných: prooperovanost 10,7 %
  (2000–2004) → 15,3 % (2005–2009). Přežití po operaci se mezi obdobími významně nelišilo
  (P = 0,135), ve velkých centrech ale bylo lepší (HR 0,70).
- **Huang et al. 2019**, Gut, [10.1136/gutjnl-2017-314828](https://doi.org/10.1136/gutjnl-2017-314828),
  PMID 29158237. Slinivka 2012–2014: 13,2 % (Estonsko) až 21,2 % (Slovinsko) všech
  nemocných; stadia I–II od 34,8 % (Norsko) do 68,7 % (Dánsko). Česko ve studii není.
- **Møller et al. 2016**, Eur J Cancer, [10.1016/j.ejca.2016.05.021](https://doi.org/10.1016/j.ejca.2016.05.021),
  PMID 27328450. Anglie, plíce: velká pracoviště vybírala pacienty méně přísně a jejich
  spádová populace měla vyšší prooperovanost.
- **Stenger et al. 2022**, ANZ J Surg, [10.1111/ans.17302](https://doi.org/10.1111/ans.17302),
  PMID 34676962. **Protipříklad:** Victoria operuje plíce ve více než 20 nemocnicích,
  Dánsko ve čtyřech; prooperovanost 26,3 % a 28 %, přežití bez rozdílu. Počet center sám
  výsledek nevysvětluje.
- **Strand 2012**, J Thorac Oncol, [10.1097/JTO.0b013e31825bdaf8](https://doi.org/10.1097/JTO.0b013e31825bdaf8),
  PMID 22706606. Prooperovanost nemá jednotnou definici, srovnání zemí vyžaduje opatrnost.

Jde o observační data. Piš „po centralizaci stoupla“, ne „centralizace zvýšila“, pokud
necituješ závěr autorů.

## Otázky pro ministerstvo a ÚZIS

1. Jaká je prooperovanost u každé ze šesti skupin nádorů, podle stadia a kraje bydliště?
2. Jaké jsou výchozí hodnoty za roky před 1. 9. 2026 a podle jaké definice se počítají?
3. Kdy vyjde první srovnání po změně a bude vedle prooperovanosti i 90denní úmrtnost?
4. Kolik nemocných bylo označeno za neoperovatelné, aniž je posoudilo centrum?

## Kontrola před odevzdáním

- [ ] Zmiňuje text prooperovanost, nebo říká, že údaj chybí?
- [ ] Má každé číslo prooperovanosti zemi, rok a jmenovatele?
- [ ] Nehodnotí text úmrtnost nebo přežití dřív, než to jde změřit?
- [ ] Neplyne z kratšího čekání nebo podílu v centrech, že se pacienti lépe léčí?
