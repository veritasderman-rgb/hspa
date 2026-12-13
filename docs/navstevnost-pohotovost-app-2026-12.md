# Návštěvnost pohotovost.app – první dny (9. – 13. 12. 2026)

Podklad: Vercel Web Analytics (projekt `pohotovost-app`) a Google Search Console (doménová služba `pohotovost.app`,
účet josef@josefpavlovic.cz), staženo ručně 13. 12. 2026 v rámci srovnání všech Josefových webů. Plán webu je
v `05_M1_Starter/PLAN-POHOTOVOSTI-DOMENA.md`. Search Console je tedy založená. Zbývá v ní ověřit odeslání sitemapy
a rozhodnout o Plausible.

Web běží od 9. 12. 2026, takže jde o výchozí stav, ne o trend.

## Data

### Souhrn

| Zdroj | Ukazatel | Hodnota | Období |
| --- | --- | ---: | --- |
| Vercel | návštěvníci | 64 | 9.–13. 12. |
| Vercel | zobrazení stránek | 94 | 9.–13. 12. |
| Vercel | okamžité opuštění | 83 % | 9.–13. 12. |
| Search Console | kliky | 1 | 9.–11. 12. |
| Search Console | zobrazení ve výsledcích | 188 | 9.–11. 12. |
| Search Console | CTR | 0,5 % | 9.–11. 12. |
| Search Console | průměrná pozice | 11,7 | 9.–11. 12. |
| Search Console | různých dotazů | 43 | 9.–11. 12. |
| Search Console | stránek se zobrazením | 36 | 9.–11. 12. |
| GA4 (property Skóre) | zobrazení s hostitelem www.pohotovost.app | 7 | 13. 6. – 13. 12. |

### Dotazy s nejvíc zobrazeními

| Dotaz | Kliky | Zobrazení | Pozice |
| --- | ---: | ---: | ---: |
| pohotovost kutná hora | 1 | 10 | 11,0 |
| pohotovost přerov | 0 | 8 | 10,1 |
| pohotovost turnov | 0 | 8 | 11,5 |
| pohotovost stříbro | 0 | 6 | 9,2 |
| pohotovost bílovec | 0 | 4 | 6,8 |
| pohotovost mělník | 0 | 4 | 8,8 |
| pohotovost valašské klobouky | 0 | 4 | 9,8 |
| pohotovost česká lípa otevírací doba | 0 | 3 | 8,3 |
| pohotovost vyškov | 0 | 2 | 9,0 |
| zubní pohotovost roudnice nad labem | 0 | 2 | 9,5 |

### Stránky v Googlu

| Stránka | Kliky | Zobrazení | Pozice |
| --- | ---: | ---: | ---: |
| /kutna-hora | 1 | 12 | 11,3 |
| /turnov | 0 | 15 | 10,2 |
| /detska-pohotovost | 0 | 15 | 13,4 |
| /melnik | 0 | 13 | 8,3 |
| /stribro | 0 | 12 | 8,6 |
| /zubni-pohotovost | 0 | 11 | 32,5 |
| /prerov | 0 | 10 | 10,4 |
| /bilovec | 0 | 9 | 5,4 |

### Vercel

| Země | Návštěvníci |
| --- | ---: |
| USA | 35 |
| Česko | 11 |
| Kanada | 3 |
| Velká Británie | 3 |

| Zařízení | Návštěvníci |
| --- | ---: |
| mobil | 33 |
| počítač | 31 |

Úvodní stránka má 48 z 64 návštěvníků. Odkazující weby: google.com 7, bing.com 2, facebook.com 2.

## Co data říkají

1. **Google web přijal rychle.** Za tři dny 43 různých dotazů a 36 stránek se zobrazením. Dotazy přesně odpovídají
   rešerši z plánu: „pohotovost + město“, občas s přívlastkem („otevírací doba“).
2. **Pozice kolem 10–12 = konec první a začátek druhé stránky.** Na nové doméně je to normální start. Stejné dotazy
   měl dřív hlavní web na podobných pozicích (pohotovost Olomouc 12,2, Beroun 9,5, Bruntál 10,5), takže až Google
   zpracuje přesměrování 301, mělo by se to sčítat.
3. **Obecné stránky typu jsou slabší než městské.** /zubni-pohotovost je na 32. pozici, /detska-pohotovost na 13.
   Na obecný dotaz bez města soupeří s velkými weby.
4. **Většina návštěvníků z Vercelu jsou roboti nebo testy.** USA 35, Česko 11. Lidský provoz zatím skoro není.
5. **GA4 pohotovost.app prakticky neměří.** Samostatný web používá jen Vercel Analytics (`data/pohotovosti-site.json`)
   a 7 zobrazení v property Skóre je pozůstatek. To je v pořádku, jen je dobré to vědět při srovnávání.

## Doporučení

Většinu toho, co rozhoduje o úspěchu (titulek = dotaz, popisek s fakty, strukturovaná data, nejbližší pracoviště
u měst bez služby), už web podle plánu dělá. Teď jde hlavně o to, aby Google stránky rychle převzal a aby bylo
co měřit.

### Hned

1. **V Search Console odeslat sitemapu** (Soubory Sitemap → `https://pohotovost.app/sitemap.xml`).
   A v nástroji Kontrola URL požádat o indexaci 5–10 největších měst (Praha, Brno, Ostrava, Plzeň, Olomouc,
   Liberec), protože ta mají největší poptávku.
2. **Zkontrolovat přesměrování z hlavního webu.** V Search Console služby skorezdravotnictvi.cz → Stránky →
   „Stránka s přesměrováním“ by měly přibývat staré adresy `/pohotovost-*`. Pokud se do 2–3 týdnů pozice na
   pohotovost.app neposunou, ověřit, že přesměrování míří na odpovídající městskou stránku, ne na úvod.
3. **Rozhodnout o měření lidí.** Vercel Analytics stačí na počty, ale neukáže, jestli lidé hledají „otevřeno teď“
   nebo telefon. Pokud nemá být GA ani Plausible, přidat do Vercel Analytics vlastní události (klik na telefon,
   klik na navigaci, použití polohy). To jsou hlavní ukazatele užitku webu.

### Obsah

4. **Obecné stránky typu posílit odkazy z městských stránek a z hlavního webu.** /zubni-pohotovost a
   /detska-pohotovost mají soupeřit s velkými weby, pomůže jim interní prolinkování (každá městská stránka odkaz
   „zubní pohotovost v okolí“) a odkaz z článků na skorezdravotnictvi.cz.
5. **Přívlastky z dotazů dostat do mezititulků.** „Otevírací doba“, „telefon“, „dnes“, „o víkendu“, „o svátcích“.
   Ve svátky (24.–26. 12., 31. 12., 1. 1.) bude poptávka nejvyšší, vyplatí se, aby stránky odpovídaly „pohotovost
   [město] Vánoce / Silvestr“.
6. **Vánoční špička jako první test.** Před 20. 12. zkontrolovat, že data o svátečních službách v
   `data/pohotovosti.json` jsou aktuální. Rozpisy střídavých služeb se podle plánu nepečou do statických stránek,
   takže odkaz na vyhledávání musí být na městských stránkách vidět hned nahoře.

### Kdy vyhodnotit

Po Novém roce (5. 1. 2027): kliky a pozice za svátky, počet indexovaných stránek, podíl Česka mezi návštěvníky
ve Vercelu. Druhé vyhodnocení po 6 týdnech (konec ledna).
