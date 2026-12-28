# Registr incidentů

> Co se dostalo ke čtenáři a nemělo (GOVERNANCE.md § 9). Záznam do 24 hodin pro S1
> a S2, píše ho editor nebo porada, nikdy autorka incidentu. S3 (kosmetika) sem
> nepatří — opraví se v další rutině bez záznamu.
>
> Závažnost: **S1** poškození osoby nebo zdravotní riziko · **S2** publikovaný věcný
> omyl (číslo, tvrzení, zdroj, poškozená stránka) · **S3** drobnost.
>
> Nejnovější nahoře. Číslování `INC-RRRR-NNN`.

## Šablona

```markdown
## INC-RRRR-NNN · S? · RRRR-MM-DD · {krátký název}
- **Co se stalo**: jedna věta, co viděl čtenář.
- **Kde**: soubor / URL · **Od kdy do kdy**: publikováno … → opraveno … (doba expozice)
- **Dopad**: kolik stránek/čtenářů (z GA4, pokud je), zda šlo o osobu nebo zdravotní informaci.
- **Příčina**: proč to prošlo (která kontrola chyběla nebo selhala).
- **Oprava**: PR #… · revert / oprava / doplnění zdroje.
- **Prevence**: test / validátor / pravidlo, které to příště zachytí (PR #…), nebo „bez změny pravidel — proč".
- **Zjistil**: editor / čtenář / vnější audit / drift-check.
```

---

## INC-2026-006 · S2 · 2026-12-28 · Mamograf „bez doporučení“ podaný jako nárok

- **Co se stalo**: čtenářka článku o mamografu četla, že ženy od 45 let mají nárok na
  screeningový mamograf „bez doporučení od praktického lékaře nebo gynekologa“. Do
  30. 6. 2026 byla standardem žádanka; od 1. 7. 2026 centrum ženu bez ní přijmout smí,
  ale nemusí.
- **Kde**: `05_M1_Starter/clanek-mamograf-rakovina-prsu.html` (odstavec o tom, kdo má nárok)
  · **Od kdy do kdy**: datum článku 7. 5. 2026, den vzniku věty nezjištěn → zatím neopraveno
  (issue #1673, lhůta 48 h).
- **Dopad**: jeden publikovaný článek; stejná rada byla i v Týdnu zdraví k rakovině prsu
  (`data/awareness-weeks.json`, už archivovaný). Praktická informace o přístupu k péči:
  žena bez žádanky může být v centru odmítnuta. Věk 45+ a dvouletý interval sedí.
- **Příčina**: zatím neurčena; tvrzení nemá v textu vlastní zdroj.
- **Oprava**: issue #1673 pro autorku (přepsat větu, viditelná poznámka o opravě).
- **Prevence**: bez změny pravidel. Doporučení pro audit K: věk, interval a podmínky nároku
  na screening ověřit proti platnému programu MZ nebo pojišťovně i v textech Týdnů zdraví,
  které se aktivují samy.
- **Zjistil**: editor při revizi PR #1672, kde stejná věta byla v návrhu Týdne zdraví;
  ověřeno na webu VZP 28. 12. 2026.

## INC-2026-005 · S2 · 2026-11-22 · „Většina autorů“ pilotní studie 7-1-7 připsána organizaci Resolve to Save Lives

- **Co se stalo**: čtenář článku o rychlosti hlášení nákaz četl, že většina autorů pilotní
  studie cíle 7-1-7 je z organizace Resolve to Save Lives, která cíl sama navrhla. Podle
  afiliací v PubMed je z ní 6 z 20 autorů; i se třemi autory z Vital Strategies (pod kterou
  iniciativa patřila) je to nejvýš 9 z 20.
- **Kde**: `05_M1_Starter/clanek-mor-sibir-rychlost-informaci-7-1-7.html`, sekce „Kolik je
  ‚včas‘: cíl 7-1-7“, odstavec o limitech studie · **Od kdy do kdy**: publikováno
  18. 11. 2026 → opraveno 3. 12. 2026 (15 dní expozice; lhůta 48 h z issue #1433 nedodržena).
- **Dopad**: jeden publikovaný článek, jedna věta. Bez zdravotního rizika; týká se
  organizace a autorů studie, ne soukromé osoby. Jádro výhrady platí: první i korespondenční
  autor jsou z organizace, která cíl navrhla (Frieden et al., Lancet 2021, PMID 34242563).
  Nadsazený je jen rozsah („většina“). Čísla studie v článku (11 ze 41 událostí atd.) sedí.
- **Příčina**: poznámka v hlavičce článku říká jen „Autoři z Resolve to Save Lives“, do textu
  se dostala jako „většina autorů“ bez přepočtu afiliací. Článek vznikl na zadání a vyšel se
  stavem `review-pending`; kontrola autorských afiliací není součástí auditu K.
- **Oprava**: issue #1433 pro autorku (návrh formulace „Šest z dvaceti autorů, včetně prvního
  a korespondenčního…“, viditelná Oprava). Evidence-audit mezitím přepnul `audit-status` na
  `partial` (PR #1434), text neměnil.
- **Doplněk (3. 12. 2026)**: věta opravena na „Šest z dvaceti autorů, včetně prvního
  a korespondenčního, je z organizace Resolve to Save Lives, která cíl sama navrhla. Další
  tři jsou z organizace Vital Strategies, pod kterou tato iniciativa vznikla.“ Afiliace znovu
  ověřeny v PubMed (PMID 37060911, 3. 12. 2026). Článek dostal pod zdroji viditelnou poznámku
  „Oprava (3. 12. 2026)“. `audit-status` se vrátil z `partial` na `review-pending`, tedy
  na stav před evidence-auditem; záznam v `data/evidence-audit.json` nese opravenou větu
  s verdiktem supported a historii původního nálezu v poznámce.
- **Prevence**: bez změny pravidel. Chybu zachytil evidence-audit čtyři dny po publikaci,
  tedy kontrola, která na to je. Doporučení pro audit K: kvantifikátory o autorech studie
  („většina“, „všichni“) ověřit proti seznamu afiliací v PubMed stejně jako čísla.
- **Zjistil**: evidence-audit `ea-2026-11-22-01` (issue #1433); editor ověřil afiliace
  v PubMed (PMID 37060911) při revizi PR #1434 dne 22. 11. 2026.

## INC-2026-004 · S2 · 2026-11-21 · Poznámka ECDC o datech za rok 2022 připsaná Česku místo Švédsku

- **Co se stalo**: čtenář článku o podílu antibiotik skupiny Access četl, že ECDC u Česka
  za roky 2023 a 2024 přebírá data odevzdaná za rok 2022, takže poslední dva body řady
  „nejsou samostatná měření“. V primárním zdroji se tato věta týká Švédska.
- **Kde**: `05_M1_Starter/clanek-antibiotika-access-aware.html` (meta description,
  og:description, JSON-LD, perex, tělo, poznámka grafu, zdroje) a perex v
  `data/articles.json` · **Od kdy do kdy**: publikováno 27. 8. 2026 → opraveno
  3. 12. 2026 (issue #1428; expozice 98 dní, z toho 12 dní od zjištění, lhůta 48 h
  překročena).
- **Dopad**: jeden publikovaný článek, bez osob a bez zdravotního rizika. Hodnoty
  indikátoru (59,4 % za 2024, EU 60,3 %) jsou správně; chybný je jeden ze tří důvodů,
  proč článek odmítá číst trend. Závěr „směr z českých dat vyčíst nejde“ se tím oslabuje,
  dvě zbylé výhrady (změna sběru dat ČR, přepočet řady podle AWaRe ze září 2025) platí.
- **Příčina**: při přepisu 20. 8. 2026 byla věta z metodické části ESAC-Net AER 2024
  („For Sweden … The latest available data, submitted for 2022 … were used for 2023 and
  2024“) přiřazena Česku, o kterém mluví věty těsně před ní a za ní. Článek vyšel se
  stavem `review-pending`, nezávislé ověření citace proti PDF neproběhlo (PDF tehdy
  vracelo 429, karta indikátoru to v poznámce přiznává).
- **Oprava**: issue #1428, oprava z 3. 12. 2026 (číslo PR doplní editor při merge).
  Tvrzení odstraněno z meta description, og:description, JSON-LD, perexu, těla, poznámky
  grafu, zdrojů i z auditního komentáře článku a z perexu v `data/articles.json`. Opatrnost
  u trendu teď stojí jen na poznámce ECDC o změně sběru dat ČR a na přepočtu řady podle
  AWaRe ze září 2025. Článek dostal viditelnou poznámku „Oprava (3. 12. 2026)“. Znění
  ECDC znovu ověřeno v PDF rev2 dne 3. 12. 2026. Karta
  `indicators/podil_access_antibiotik.json` ani `data/claims.json` tvrzení neobsahovaly.
- **Prevence**: bez změny pravidel. Omyl zachytil audit K u nového článku (PR #1427),
  jen se oprava nepropsala do staršího textu se stejným tvrzením. Doporučení pro
  rutinu: když audit K opraví tvrzení převzaté z korpusu, prohledat korpus na totéž
  tvrzení a nález dát do „K rozhodnutí redakce“.
- **Zjistil**: editor při revizi PR #1427, ověřeno v PDF ECDC (ESAC-Net AER 2024, rev2,
  oddíl Data sources and methods) 21. 11. 2026.

## INC-2026-003 · S2 · 2026-10-26 · Dávka věcných chyb z křížového ověření (issues 1304–1317)

- **Co se stalo**: čtenáři viděli v publikovaných článcích, explainerech a kartách
  indikátorů chybná nebo nedoložená čísla a právní tvrzení: zastaralou preventabilní
  úmrtnost, neexistující přechodné lhůty eŽádanky, nemocničního ombudsmana „zavedeného
  zákonem“, nesprávnou vyhlášku u kapitace a dojezdových norem, výpadky léků „2 200 proti
  580“, švédskou hranici zubní péče, mamografický screening označený jako 50–69, ačkoli
  zahrnoval všechny ženy 45+, a další (celkem 14 issues).
- **Kde**: zhruba 30 souborů `05_M1_Starter/clanek-*.html`, `data/explainers.json`,
  `data/claims.json`, `indicators/*.json`, `jak-funguje.html`, `manifest/` · **Od kdy do kdy**:
  různě od června do října 2026 → opraveno PR #1318.
- **Dopad**: publikované texty bez osob a bez přímého zdravotního rizika; největší dopad má
  změna sdělení u mamografického screeningu (indikátor přešel ze signálu „špatně“ na
  srovnání se stejně definovaným průměrem OECD) a u článku o reformě primární péče, který
  nesl neověřitelné částky kapitace a ztratil status ověřený.
- **Příčina**: čísla převzatá ze sekundárních zdrojů nebo starších seedů bez kontroly
  definice a roku; odkazy na předpisy bez otevření jejich textu; claims s `check: manual`
  nebo bez vazby na indikátor, takže drift-check rozpory nehlásil. Zjištěno křížovým
  ověřením při práci na studii v repu zdravko.
- **Oprava**: PR #1318 (třída C kvůli podstránkám Manifestu a draftům: obsah, explainery,
  karty, claims, extraktor screeningu s věkovým filtrem 50–69). Publikované články
  dostaly viditelnou poznámku „Oprava (26. 10. 2026)“.
- **Prevence**: dotčené claims převedeny na `check: auto` s `indicator_id`, kde to jde;
  u právních tvrzení uvádět paragraf a odkaz na znění předpisu. Stejný problém s věkovou
  kohortou mají screeningy děložního čípku a kolorekta, řeší se samostatně
  (PLAN-VERIFIKACE-INDIKATORU.md, U3).
- **Doplněk (26. 10. 2026)**: screening děložního čípku přepočten na ženy 20–69 (75,3 %
  místo 65,7 %, signál „na pozoru“ → „dobře“, průměr OECD 56,8 %) a kolorektální na
  populaci 50–74 (32,5 % místo 31,1 %, průměr OECD 43,0 %, signál zůstává „špatně“);
  benchmarky bez zdroje nahrazeny programovými daty OECD. Publikované články s Opravou.
- **Zjistil**: vnější křížové ověření (studie zdravko), ověřeno u primárních zdrojů 26. 10. 2026.

## INC-2026-002 · S2 · 2026-07-10 · Tři publikované články se renderovaly prázdné

- **Co se stalo**: tři články (`cmp-iktova-centra`, `cekaci-doby-kycel`, `platba-za-vysledek-vzp`)
  se čtenáři zobrazovaly bez textu.
- **Kde**: `05_M1_Starter/clanek-*.html` · **Od kdy do kdy**: neznámo → 2026-07-10 (zjištěno
  při link-auditu F1).
- **Dopad**: tři publikované články, bez osob a bez zdravotního rizika.
- **Příčina**: neuzavřený HTML komentář `<!-- audit:` v hlavičce souboru pohltil celý
  obsah; žádný test strukturu komentářů nekontroloval.
- **Oprava**: PR #761 (uzavření komentářů).
- **Prevence**: strukturální test HTML (`tests/html-structure.test.js`) a drift testy
  nad artefakty; auditní poznámky patří do uzavřeného komentáře podle `CLAUDE.md`.
- **Zjistil**: vnitřní audit (F1), ne čtenář.

## INC-2026-001 · S2 · 2026-06 · Duplicitní redakční čísla článků

- **Co se stalo**: v korpusu bylo 18 dvojic článků se stejným redakčním číslem.
- **Kde**: `05_M1_Starter/data/articles.json` · **Od kdy do kdy**: postupně od jara 2026
  → oprava se zavedením přidělování čísla až při publikaci.
- **Dopad**: zavádějící číslování pro čtenáře a archiv; bez osob a bez zdravotního rizika.
- **Příčina**: dva PR z jedné noci si vzaly totéž `max+1`; po „vezmi obojí" při konfliktu
  zůstaly duplicity; validátor duplicitu nehlídal.
- **Oprava**: přečíslování + `assignPublicationNumber` v publikačním cronu.
- **Prevence**: `validate:articles` odmítá duplicitní číslo i publikovaný článek bez
  čísla; drafty číslo nenastavují (`CLAUDE.md` → Publikační fronta).
- **Zjistil**: vnitřní audit.
