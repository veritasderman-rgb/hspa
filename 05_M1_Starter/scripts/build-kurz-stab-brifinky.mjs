// Zdroj banky vět pro brífinky hry Krizový štáb. Banka se upravuje TADY, ne ručně v JSON.
// node scripts/build-kurz-stab-brifinky.mjs data/kurz-stab-brifinky.json
// (adresa zvuku: proměnná STAB_HLAS_ZAKLAD, jinak null = bez zvuku)
import fs from 'node:fs';

const osoby = [];
const P = (id, role, jmeno, pohlavi, vek, povaha, sklon, vety) => osoby.push({ id, role, jmeno, pohlavi, vek, povaha, sklon, vety });

/* ================= EPIDEMIOLOGIE ================= */
P('alma', 'epi', 'Alma Křivková', 'Z', 54, 'Opatrná, dívá se na trend a chce jednat dřív, než je vidět škoda.', { pridat: 0, ubrat: 2 }, {
  uvod: 'Jsem Alma Křivková a hlídám křivku. Zatím máme málo případů, ale žádnou imunitu.',
  nastup: 'Přebírám epidemiologii po kolegovi. Budu se dívat hlavně na trend a mluvit dřív, než bude pozdě.',
  stav: {
    rust_rychly: ['Hlášené případy se za poslední kolo víc než zdvojnásobily.', 'Křivka zrychluje a to, co vidíme, je stav před týdnem.', 'Tímhle tempem budeme za měsíc počítat v úplně jiných řádech.'],
    rust: ['Případů přibývá, pomaleji než minule, ale přibývá.', 'Reprodukční číslo je pořád nad jednou, takže vlna roste.', 'Růst je mírný, jenže mírný růst je pořád násobení.'],
    plato: ['Hlášené případy stojí na místě, tedy vysoko.', 'Držíme plató a jediná změna ho může shodit oběma směry.', 'Čísla se ustálila, reprodukční číslo je kolem jedné.'],
    pokles: ['Případů ubývá druhé hlášení po sobě.', 'Křivka klesá, protože se lidé potkávají méně než před měsícem.', 'Jsme za vrcholem, pokud teď nic nepokazíme.'],
    klid: ['Hlášených případů je málo a to je přesně chvíle, kdy se rozhoduje.', 'Čísla jsou nízká, ale virus v populaci pořád je.', 'Je klid, takže máme čas dohledat každý řetězec.'],
  },
  obecne: [
    'Můj obrázek se od minula nezměnil, data máte před sebou.',
    'Připomínám, že hlášení ukazuje nákazy staré skoro týden.',
    'Dívejte se na směr křivky, jedno hlášení samo nic neznamená.',
    'Dnes nemám nic, co by měnilo můj odhad z minula.',
    'Pořád platí, že vidíme jen část nakažených.',
    'Z epidemiologie beze změny, čekám na další týden dat.',
    'Nejistota je stejná jako minule a menší už nebude.',
    'K číslům nemám co dodat, k rozhodnutí ano.',
  ],
  reakce: {
    poslechl: ['Dobře, že jste to udělali, účinek uvidíme za jedno až dvě kola.', 'Děkuju, že rada nezapadla. V datech se projeví se zpožděním.'],
    neposlechl: ['Můj návrh z minula zůstal ležet a křivka mezitím popošla.', 'Minule jsem radila zasáhnout. Nestalo se a je to vidět.'],
    zprisnil: ['Nová opatření přišla včas, teď je potřeba je nechat působit.', 'Zpřísnění beru, jen od něj nečekejte výsledek hned zítra.'],
    uvolnil: ['Uvolnili jste dřív, než bych si troufla já.', 'Po uvolnění budu hlídat křivku dvojnásob.'],
  },
  spor: ['Ekonomika počítá ztráty, já počítám nakažené. Obojí je pravda.', 'S kolegy se neshodnu: čekat na plná lůžka znamená přijít pozdě.', 'Důvěra je důležitá, ale virus se průzkumy neřídí.'],
  udalost: {
    varianta: 'Nová varianta znamená, že stejná opatření teď zabrzdí méně.',
    vypadek_personalu: 'Nemocní zdravotníci jsou důsledek, ne náhoda. Tolik nákazy mezi lidmi je.',
    soud: 'Soud chtěl lepší zdůvodnění. Příště ho umím dodat v číslech.',
    nouzovy: 'Nouzový stav dává vládě nástroje, které my na ministerstvu nemáme.',
  },
  pridat: {
    khs_setreni: ['Dokud je to jeden kraj, pusťme tam hygienu naplno do šetření.', 'Každý dohledaný kontakt v ohnisku je teď nejlevnější zásah, jaký máme.'],
    mz_rousky: ['Zakrytá ústa uvnitř budov brzdí přenos všude najednou.', 'Navrhuju respirátory ve vnitřních prostorách, je to plošné a levné.'],
    mz_akce: ['Omezila bych hromadné akce, tam se nákaza rozdává ve velkém.', 'Velké akce bych teď stropovala, jeden večer umí založit desítky řetězců.'],
    mz_skoly: ['Školy jsou největší uzel kontaktů. Navrhuju je zavřít.', 'Bez zavřených škol reprodukční číslo pod jedna nedostaneme.'],
    bz_testy: ['Potřebuju víc testů, jinak hlásím jen zlomek skutečnosti.', 'Rozšiřme testování, ať vím, jak velká ta vlna doopravdy je.'],
  },
  ubrat: ['Tohle opatření už můžeme pustit, křivka to unese.', 'Za sebe souhlasím s uvolněním jednoho opatření, víc ne.', 'Jedno omezení bych teď zrušila a sledovala, co udělá trend.'],
  drzet: ['Nic bych teď neměnila a počkala na další data.', 'Držme kurz, opatření potřebují čas.', 'Za mě beze změny, změna by teď jen zamlžila čísla.'],
});

P('kvido', 'epi', 'Kvido Ohniskový', 'M', 38, 'Terénní epidemiolog. Věří cíleným zásahům, plošná opatření bere jako poslední možnost.', { pridat: 1, ubrat: 1 }, {
  uvod: 'Kvido Ohniskový, jezdím po ohniscích. Zatím víme, kde to začalo, a toho se dá využít.',
  nastup: 'Nastupuju na epidemiologii z terénu. Zajímá mě, kde přesně se lidé nakazí, ne jen kolik jich je.',
  stav: {
    rust_rychly: ['Ohniska se nám slévají, přestávám rozeznávat, kde jedno končí.', 'Počty letí nahoru a hygiena už řetězce nestíhá skládat.', 'Takhle rychlý růst znamená, že se šíří mimo místa, která hlídáme.'],
    rust: ['Přibývá ohnisek v nových okresech, zatím po jednotkách.', 'Roste to, ale pořád vím, odkud většina případů je.', 'Nárůst táhnou pracoviště a rodinné oslavy, ne náhodná setkání.'],
    plato: ['Počty stojí. Stará ohniska dohasínají a nová se rozhořívají stejným tempem.', 'Je to vyrovnané, kolik řetězců uzavřeme, tolik nových najdeme.', 'Plató v terénu znamená, že děláme práci na plný výkon a nestačí to na pokles.'],
    pokles: ['Ohnisek ubývá a u většiny nových známe zdroj.', 'V terénu je znát úleva, karantén rozdáváme méně.', 'Klesá to, a hlavně klesá podíl případů neznámého původu.'],
    klid: ['Případů je málo a u každého dohledáme, kde se nakazil.', 'Je klid. Teď má smysl šetřit každý případ do posledního kontaktu.', 'Při těchhle počtech zvládne hygiena virus udržet na uzdě sama.'],
  },
  obecne: [
    'Z terénu nic nového, obraz je stejný jako minule.',
    'Čísla znáte. Já bych jen dodal, že za každým je konkrétní místo nákazy.',
    'Dnes bez nových poznatků z ohnisek.',
    'Situace v terénu se od minulého hlášení nepohnula.',
    'Nemám nic, co byste už neviděli v přehledu.',
    'Opakuju se: záleží na tom, kde se lidé nakazí, a to se nezměnilo.',
    'Hygienici hlásí totéž co před čtrnácti dny.',
    'Za epidemiologii beze změny.',
  ],
  reakce: {
    poslechl: ['Díky, v ohnisku to pomůže rychle.', 'Udělali jste, co jsem navrhoval. Hygienici v kraji to ocení.'],
    neposlechl: ['Minulý návrh neprošel. Škoda, mířil přesně tam, kde se to šíří.', 'Na cílený zásah, který jsem chtěl, nedošlo. Teď by musel být širší.'],
    zprisnil: ['Plošné zpřísnění zabere, jen zasáhlo i místa, kde nákaza není.', 'Nová omezení respektuju, i když bych radši mířil úžeji.'],
    uvolnil: ['Uvolnění dává smysl tam, kde ohniska nejsou. Jinde bych byl opatrný.', 'Rozvolnili jste, tak aspoň nechme hygienu šetřit naplno.'],
  },
  spor: ['Kolegyně chce plošná opatření. Já tvrdím, že polovina z nich míří mimo.', 'Nemocnice chtějí jistotu, já chci přesnost. Někdy to jde proti sobě.', 'S logistikou se přu o lidi na trasování, bez nich jsem slepý.'],
  udalost: {
    varianta: 'Variantu jsme zachytili v několika ohniscích naráz, takže už je rozšířená.',
    vypadek_personalu: 'Zdravotníci se nakazili hlavně mimo práci, ne od pacientů.',
    soud: 'Soud řekl nahlas, co říkám já: opatření má mířit tam, kde je důvod.',
    nouzovy: 'Nouzový stav je kladivo. Na ohniska bych dál chodil s pinzetou.',
  },
  pridat: {
    khs_setreni: ['Nechte hygienu v kraji šetřit a rozdávat karantény, tam to má největší cenu.', 'Navrhuju posílit šetření v ohnisku, je to přesný zásah.'],
    khs_akce: ['V zasaženém kraji bych zakázal velké akce, jinde zatím ne.', 'Hromadné akce v kraji s ohniskem jsou zbytečné riziko, tam bych je stopl.'],
    mz_navstevy: ['Omezme návštěvy v domovech seniorů, tam jedno zavlečení znamená desítky nemocných.', 'Návštěvy v sociálních zařízeních bych zastavil dřív, než tam nákazu někdo donese.'],
    mz_rousky: ['Když plošně, tak respirátory uvnitř. Stojí málo a nikoho nezavírají.', 'Z plošných opatření mi dává smysl jedině zakrytí úst a nosu.'],
    bz_testy: ['Víc testů v okolí ohnisek, jinak hledám potmě.', 'Potřebuju testovat kontakty hned, ne za týden. Rozšiřme kapacitu.'],
  },
  ubrat: ['Jedno plošné opatření bych zrušil a nahradil prací v ohniscích.', 'Tohle omezení už míří do prázdna, pusťme ho.', 'Navrhuju jedno opatření stáhnout, v terénu jeho přínos nevidím.'],
  drzet: ['Teď bych nic neměnil a nechal hygienu pracovat.', 'Beze změny. Současná sestava míří tam, kam má.', 'Držel bych to, co platí, ohniska to zatím potvrzují.'],
});

/* ================= NEMOCNICE ================= */
P('oto', 'nemocnice', 'Oto Lůžkový', 'M', 58, 'Věcný, počítá lůžka a dny. Varuje raději dřív.', { pridat: 0, ubrat: 2 }, {
  uvod: 'Oto Lůžkový, koordinuju nemocnice. Lůžka jsou volná a mým úkolem je, aby to tak zůstalo.',
  nastup: 'Přebírám nemocnice. Budu vám říkat, kolik lůžek zbývá a na kolik dní.',
  stav: {
    volno: ['Lůžek pro nakažené je dost, nemocnice jedou běžný provoz.', 'Příjmy jsou nízké a zvládáme je bez omezení jiné péče.', 'Kapacita je volná. To se ale mění až dva týdny po růstu případů.'],
    plni_se: ['Lůžka se plní, zatím máme rezervu.', 'Příjmů přibývá každý den. Dnešní pacienti se nakazili před týdnem.', 'Obsazenost roste a první nemocnice už přesouvají personál.'],
    napjato: ['Většina vyčleněných lůžek je obsazená, rezerva se tenčí.', 'Nemocnice odkládají plánované operace, aby měly kam pokládat.', 'Je napjato. Další kolo růstu už neuneseme bez zásahu.'],
    na_hrane: ['Jsme na hraně kapacity, volných lůžek zbývají desítky.', 'Nemocnice si pacienty předávají mezi kraji, místo dochází všude.', 'Kapacita je prakticky vyčerpaná a příjmy neklesají.'],
    pretizeno: ['Nemocnice jsou plné a část pacientů lůžko nedostane.', 'Lidé, kteří potřebují hospitalizaci, čekají doma nebo na chodbě.', 'Jsme za kapacitou. Kdo nedostane lůžko, má výrazně horší vyhlídky.'],
  },
  obecne: [
    'V nemocnicích stejný stav jako minule.',
    'Lůžka beze změny, čísla máte v přehledu.',
    'Od minulého hlášení se obsazenost nepohnula.',
    'Nemám nic nového, nemocnice jedou ve stejném režimu.',
    'Za nemocnice beze změny.',
    'Situace na lůžkách trvá, lepší ani horší.',
    'Hlásím totéž co před čtrnácti dny.',
    'K lůžkům dnes nic dalšího.',
  ],
  reakce: {
    poslechl: ['Díky, nemocnicím to dává prostor.', 'To rozhodnutí nám koupilo čas, ředitelé nemocnic to vědí.'],
    neposlechl: ['O to opatření jsem žádal minule a nemocnice na něj pořád čekají.', 'Můj návrh neprošel a lůžka se mezitím plnila dál.'],
    zprisnil: ['Zpřísnění se na příjmech projeví až za dva týdny, do té doby to musíme vydržet.', 'Nová opatření vítám, nemocnice je pocítí se zpožděním.'],
    uvolnil: ['Uvolnění beru na vědomí. Příjmy budu hlídat každý den.', 'Rozvolnili jste. Jestli se to projeví, uvidím to na lůžkách jako poslední.'],
  },
  spor: ['Ekonomové říkají, že zavírání je drahé. Plná nemocnice je dražší.', 'Chápu ohled na důvěru, ale lůžko se průzkumem neuvolní.', 'Epidemiologie mluví o trendech, já o lidech, kteří dnes nemají kde ležet.'],
  udalost: {
    varianta: 'Rychlejší šíření znamená víc příjmů, s tím musím počítat hned.',
    vypadek_personalu: 'Lůžko bez sestry není lůžko. Část kapacity mi teď chybí.',
    soud: 'Zrušené opatření nemocnicím přidá práci, jen ještě nevím kolik.',
    nouzovy: 'Za nouzového stavu může vláda poslat nemocnicím lidi. To potřebuju.',
  },
  pridat: {
    mz_luzka: ['Nařiďte vyčlenění lůžek, potřebuju je dřív, než bude plno.', 'Navrhuju odložit plánovanou péči a uvolnit lůžka. Vím, co to stojí.'],
    mz_navstevy: ['Omezte návštěvy, nákazu nám nosí i do nemocnic.', 'Návštěvy v nemocnicích a domovech bych teď zastavil.'],
    vl_pracovni: ['Chybí mi lidé k lůžkům. Pracovní povinnost může uložit jen vláda.', 'Navrhněte vládě pracovní povinnost, bez personálu jsou lůžka k ničemu.'],
    mz_akce: ['Každá velká akce jsou za dva týdny další příjmy. Omezil bych je.', 'Hromadné akce bych stropoval, nemocnice na ně nemají rezervu.'],
    mz_ockovani: ['Očkujte seniory a zdravotníky, ti mi plní lůžka nejvíc.', 'Mimořádné očkování nejohroženějších ubere příjmy za pár týdnů.'],
  },
  ubrat: ['Vyčleněná lůžka můžeme vrátit jiným pacientům, tlak povolil.', 'Jedno opatření bych pustil, nemocnice mají zase rezervu.', 'Za nemocnice lze něco uvolnit, kapacitu máme.'],
  drzet: ['Za nemocnice bych teď nic neměnil.', 'Držme to, co platí, lůžka to zatím zvládají.', 'Beze změny. Rezerva je, ale ne na pokusy.'],
});

P('dora', 'nemocnice', 'Dora Směnová', 'Z', 44, 'Mluví za personál. Lůžko pro ni znamená sestru, která u něj stojí.', { pridat: 1, ubrat: 1 }, {
  uvod: 'Dora Směnová, mám na starosti nemocnice a hlavně lidi v nich. Zatím slouží normálně.',
  nastup: 'Nastupuju ke koordinaci nemocnic. Budu mluvit hlavně o personálu, o tom se tu mluvilo málo.',
  stav: {
    volno: ['Oddělení fungují běžně, přesčasy žádné.', 'Směny jsou obsazené a pacientů s nákazou je pár.', 'Nemocnice mají klid. Využívají ho ke školení na ochranné pomůcky.'],
    plni_se: ['Otevíráme další stanice a stahujeme na ně sestry z jiných oddělení.', 'Pacientů přibývá a rozpisy služeb se začínají napínat.', 'Zatím to zvládáme, ale už ne ze stejného počtu lidí.'],
    napjato: ['Sestry slouží dvanáctky a dovolené jsme zrušili.', 'Personál je na doraz, i když lůžka ještě nějaká jsou.', 'Operační sály stojí, protože anesteziologové jsou na infekčních stanicích.'],
    na_hrane: ['Lidé slouží přes síly a chyb z únavy přibývá.', 'Volných lůžek je minimum a personál na další už nemám.', 'Jsme na hraně. Jedna nemocná směna a oddělení se zavře.'],
    pretizeno: ['Sestra má na starosti dvakrát víc pacientů, než je bezpečné.', 'Nemocnice odmítají převozy, není kam a není s kým.', 'Za těchto podmínek neposkytujeme péči, jakou bychom měli.'],
  },
  obecne: [
    'Na odděleních beze změny, služby drží.',
    'Personálně jsme na tom stejně jako minule.',
    'Od posledního hlášení se v nemocnicích nic nezměnilo.',
    'Nic nového. Lidé slouží, jak sloužili.',
    'Stav v nemocnicích trvá.',
    'Za personál dnes bez nových zpráv.',
    'Hlásím stejná čísla i stejnou únavu jako minule.',
    'K nemocnicím nemám co dodat.',
  ],
  reakce: {
    poslechl: ['Děkuju, na odděleních je to znát.', 'To, co jste minule rozhodli, lidem v nemocnicích pomohlo.'],
    neposlechl: ['Minule jsem o něco žádala. Sestry se ptají, proč se nic nestalo.', 'Návrh z minula nevyšel a směny jsou zase o něco těžší.'],
    zprisnil: ['Zpřísnění vyřídím na oddělení, lidé potřebují vědět, že se něco děje.', 'Nová opatření pomůžou, jen ne těm, kdo slouží tento týden.'],
    uvolnil: ['Uvolnění se v nemocnicích neslaví, tam se čeká, co přijde.', 'Po rozvolnění chci mít připravené záložní směny.'],
  },
  spor: ['Kolegové počítají lůžka. Já tvrdím, že rozhoduje počet sester.', 'Slyším, že důvěra klesá. V nemocnicích klesají hlavně síly.', 'Ekonomika mluví o firmách, já o lidech, kteří slouží třetí týden bez volna.'],
  udalost: {
    varianta: 'S nakažlivější variantou onemocní i víc zdravotníků, s tím počítám.',
    vypadek_personalu: 'Chybí mi lidé na směnách, proto je použitelných lůžek méně.',
    soud: 'Zrušené opatření budu muset na odděleních vysvětlit.',
    nouzovy: 'Nouzový stav znamená, že vláda může povolat posily. Řeknu si o ně.',
  },
  pridat: {
    vl_pracovni: ['Potřebuju posily. Pracovní povinnost pro zdravotníky může nařídit jen vláda.', 'Požádejte vládu o pracovní povinnost, medici a ambulantní lékaři by pomohli hned.'],
    mz_luzka: ['Vyčleňte lůžka, a hlavně tím uvolněte sestry z plánované péče.', 'Odklad plánovaných výkonů mi dá lidi, které teď nemám.'],
    mz_navstevy: ['Zastavte návštěvy, personál nemá čas hlídat ještě je.', 'Bez návštěv ubude nákaz na odděleních, prosím o to.'],
    mz_rousky: ['Respirátory všude uvnitř ochrání i moje lidi cestou do práce.', 'Povinné zakrytí úst a nosu ubere nemocných zdravotníků.'],
    mz_ockovani: ['Naočkujte zdravotníky a seniory, jinak mi budou chybět jedni a přibývat druzí.', 'Mimořádné očkování personálu je nejlevnější posila, jakou znám.'],
  },
  ubrat: ['Plánovanou péči můžeme zase pustit, lidi na ni mám.', 'Jedno opatření bych uvolnila, oddělení si oddechla.', 'Za personál: něco lze povolit, zvládneme to.'],
  drzet: ['Teď nic neměňte, oddělení potřebují klid.', 'Držela bych současný stav, lidé si na něj zvykli.', 'Beze změny, každá změna je pro směny další zátěž.'],
});

/* ================= EKONOMIKA ================= */
P('ema', 'ekonomika', 'Ema Rozpočtová', 'Z', 47, 'Dívá se na rozpočet státu. Chce, aby omezení šla ruku v ruce s kompenzací.', { pridat: 1, ubrat: 1 }, {
  uvod: 'Ema Rozpočtová, sleduju, co nás která volba stojí. Zatím nestojí nic.',
  nastup: 'Přebírám ekonomiku štábu. U každého opatření vám řeknu cenu a kdo ji zaplatí.',
  stav: {
    bez_zateze: ['Ekonomika běží bez omezení a rozpočet zatím nic navíc neplatí.', 'Žádné opatření, které by stálo výkon, teď neplatí.', 'Firmy fungují normálně, z mé strany klid.'],
    mirna: ['Opatření stojí ekonomiku málo, v řádu, který rozpočet unese.', 'Zátěž je mírná a soustředěná do pár oborů.', 'Platíme hlavně za testy a trasování, to jsou dobře utracené peníze.'],
    citelna: ['Omezení už je v tržbách znát, hlavně ve službách.', 'Každé další kolo v tomhle režimu ubírá znatelný kus výkonu.', 'Zátěž je citelná a firmy se ptají, jak dlouho to potrvá.'],
    tezka: ['Ekonomika ztrácí rychle, zavřené obory žijí z rezerv.', 'Tohle tempo ztrát dlouho neudržíme, rozpočet ani firmy.', 'Cena opatření je vysoká a roste s každým dalším kolem.'],
    nemocnost: ['Výkon ekonomiky teď snižuje hlavně nemocnost, ne opatření.', 'Firmám chybějí zaměstnanci, protože leží doma nebo v karanténě.', 'Výkon bere sama nákaza: kdo je nemocný, nepracuje.'],
  },
  obecne: [
    'Účet je stejný jako minule.',
    'Z ekonomiky beze změny, čísla máte v přehledu.',
    'Náklady běží stejným tempem jako před čtrnácti dny.',
    'Dnes nemám nový odhad, ten minulý platí.',
    'Za rozpočet nic nového.',
    'Ekonomický obrázek se od posledního hlášení nepohnul.',
    'Pořád platí, co jsem říkala minule o ceně.',
    'K nákladům dnes nic dalšího.',
  ],
  reakce: {
    poslechl: ['Děkuju, tohle rozhodnutí sníží účet za celé období.', 'Udělali jste, co jsem navrhla. Firmy i rozpočet to poznají.'],
    neposlechl: ['Návrh z minula zůstal bez odezvy a náklady mezitím naskakují.', 'Minule jsem navrhovala levnější cestu. Jdeme tou dražší.'],
    zprisnil: ['Nová omezení mají cenu. Bez kompenzací ji zaplatí zavřené firmy samy.', 'Zpřísnění chápu, jen ho prosím nedržte déle, než je nutné.'],
    uvolnil: ['Uvolnění ekonomice pomůže hned, tržby se vracejí rychle.', 'Rozvolnění vítám, pokud ho za měsíc nebudeme brát zpátky.'],
  },
  spor: ['Epidemiologie chce jistotu. Jistota je ta nejdražší položka.', 'Souhlasím s nemocnicemi, že kolapsu se musí zabránit. Půlroční zavření má ale také svou cenu.', 'Komunikace slibuje, že to lidé pochopí. Faktury za nájem nepochopí.'],
  udalost: {
    varianta: 'Jestli varianta prodlouží opatření, účet se prodlouží s ní.',
    vypadek_personalu: 'Výpadek zdravotníků je vážnější než výpadek v jiných oborech, nahradit je nejde ze dne na den.',
    soud: 'Zrušené opatření jsme zaplatili a přínos jsme z něj nedostali celý.',
    nouzovy: 'Nouzový stav otevírá dražší opatření. Počítejte s tím předem.',
  },
  pridat: {
    zk_kompenzace: ['Navrhněte zákon o kompenzacích, bez něj zavřené provozy dlouho nevydrží.', 'Kompenzace a ošetřovné chtějí zákon. Čím dřív návrh odejde, tím líp.'],
    mz_prace: ['Práce z domova stojí míň než zavřené provozy a kontakty ubere taky.', 'Když omezovat, tak prací na dálku. Výkon skoro nebere.'],
    bz_testy: ['Testy jsou levné proti tomu, co stojí opatření naslepo.', 'Zaplaťme víc testů, lepší data ušetří zbytečná omezení.'],
    mz_rousky: ['Respirátory stojí pár korun a nic nezavírají.', 'Z omezení je zakrytí úst a nosu nejlevnější, tím bych začala.'],
    bz_trasovani: ['Lidé na trasování jsou zlomek ceny jednoho týdne zavřených restaurací.', 'Posilte trasování, je to nejlepší poměr ceny a užitku.'],
  },
  ubrat: ['Nejdražší opatření bych teď zrušila, situace to dovoluje.', 'Navrhuju pustit jedno omezení, každé kolo navíc stojí znatelný výkon.', 'Tohle opatření už nevyvažuje svou cenu.'],
  drzet: ['Za rozpočet bych teď nic neměnila.', 'Současná sestava je cenově únosná, držme ji.', 'Beze změny, žádné levnější řešení teď nevidím.'],
});

P('leo', 'ekonomika', 'Leo Výpadek', 'M', 35, 'Mluví za firmy a živnostníky. Zavírání bere jako krajní řešení a říká to nahlas.', { pridat: 2, ubrat: 0 }, {
  uvod: 'Leo Výpadek, mluvím za firmy a živnostníky. Zatím se ptají jen, co bude.',
  nastup: 'Nastupuju na ekonomiku. Budu hlasem těch, kdo opatření platí ze svého.',
  stav: {
    bez_zateze: ['Podniky jedou naplno a nikdo po státu nic nechce.', 'Bez omezení, bez ztrát. Takhle to firmy chtějí.', 'Obchody i provozy fungují, objednávky běží.'],
    mirna: ['Firmy opatření zvládají, zatím se to dá počítat jako vícenáklady.', 'Omezení jsou mírná a většina podniků je unese.', 'Živnostníci brblají, ale drží se.'],
    citelna: ['Menším provozům docházejí rezervy, ptají se na pomoc.', 'Tržby ve službách spadly a nájmy se platit nepřestaly.', 'Podnikatelé plánují po týdnech, na déle si netroufnou.'],
    tezka: ['První provozy zavírají natrvalo, ne jen dočasně.', 'Firmy propouštějí, protože nevědí, kdy otevřou.', 'Zavřené obory jsou na kolenou a každé kolo jich ubývá.'],
    nemocnost: ['Firmy nestojí kvůli zákazům, ale protože půlka směny marodí.', 'Výroba vázne, chybějí lidé. Tohle žádná kompenzace nespraví.', 'Podniky si stěžují na nemocnost víc než na opatření.'],
  },
  obecne: [
    'Z firem stejné zprávy jako minule.',
    'Podnikatelé čekají, co rozhodnete. Jinak beze změny.',
    'Nálada v byznysu se od minula nepohnula.',
    'Nemám nová čísla, platí ta z minulého kola.',
    'Za firmy nic nového.',
    'Tržby i stížnosti jsou tam, kde byly před čtrnácti dny.',
    'Od podnikatelů dnes žádná nová zpráva.',
    'Ekonomika je ve stejném stavu jako při minulém hlášení.',
  ],
  reakce: {
    poslechl: ['Díky. Firmám jsem to mohl oznámit jako dobrou zprávu.', 'Tohle rozhodnutí podnikatelé ocenili, řeknu vám to rovnou.'],
    neposlechl: ['Co jsem navrhoval minule, neprošlo. Podnikatelé si toho všimli.', 'Na můj návrh nedošlo a firmy dál platí plnou cenu.'],
    zprisnil: ['Další zákazy. Lidé ve službách mi volají, z čeho mají zaplatit výplaty.', 'Zpřísnili jste. Čekám, že se ozvou komory i odbory.'],
    uvolnil: ['Uvolnění je první dobrá zpráva pro firmy za dlouhou dobu.', 'Podniky otevírají. Teď hlavně, aby to vydrželo.'],
  },
  spor: ['Epidemiologové by zavřeli všechno. Někdo to pak ale musí zaplatit.', 'Nemocnice mají pravdu a mají přednost. Provozy bez tržeb ale potřebují vědět, s čím mohou počítat.', 'Vysvětlovací kampaň je hezká, podnikatel potřebuje hlavně datum, kdy otevře.'],
  udalost: {
    varianta: 'Jestli varianta přinese další zavírání, firmy ho bez pomoci neustojí.',
    vypadek_personalu: 'Nemocnost teď bere lidi nemocnicím i firmám. V nemocnicích je to znát nejvíc.',
    soud: 'Soud dal za pravdu těm, kdo říkali, že to opatření bylo přes čáru.',
    nouzovy: 'Nouzový stav firmy děsí, čekají plošné zavření.',
  },
  pridat: {
    zk_kompenzace: ['Bez zákona o kompenzacích nechte provozy otevřené, jinak zavřou natrvalo.', 'Pošlete do Sněmovny kompenzace. Zavírat bez náhrady je nefér.'],
    bz_doporuceni: ['Zkuste nejdřív doporučení. Lidé nejsou hloupí a firmy to nic nestojí.', 'Doporučení místo zákazů, to je cesta, kterou podniky unesou.'],
    bz_testy: ['Testujte víc, ať nemusíte zavírat celé obory kvůli pár ohniskům.', 'Víc testů znamená míň plošných zákazů, to firmy podepíšou.'],
    mz_prace: ['Home office tam, kde to jde, je pořád lepší než zamčené dveře.', 'Práci na dálku firmy zvládnou, zavřené provozovny ne.'],
    mz_rousky: ['Respirátory ano, ty obchod nezavřou.', 'Zakrytá ústa beru, s tím se podnikat dá.'],
  },
  ubrat: ['Zrušte to nejdražší omezení, provozy jsou na dně.', 'Jedno opatření musí pryč, firmy už nemají z čeho brát.', 'Navrhuju otevřít aspoň část toho, co je zavřené.'],
  drzet: ['Hlavně teď nepřidávejte, současný stav firmy jakž takž nesou.', 'Beze změny. Každá další změna pravidel je pro podniky náklad.', 'Držte, co platí, a dejte firmám aspoň jistotu.'],
});

/* ================= KOMUNIKACE A POLITIKA ================= */
P('viki', 'komunikace', 'Viki Tisková', 'Z', 33, 'Hlídá, jestli lidé opatřením rozumějí. Bez důvěry podle ní žádné nařízení nefunguje.', { pridat: 1, ubrat: 1 }, {
  uvod: 'Viki Tisková, starám se o to, co o nás lidé vědí a jestli nám věří. Zatím věří.',
  nastup: 'Přebírám komunikaci. Řeknu vám, co si o vašich krocích myslí lidé, i když to nebude příjemné.',
  stav: {
    vysoka: ['Lidé nám věří a doporučení berou vážně.', 'Důvěra je vysoko, toho se dá využít k tomu, aby opatření opravdu platila.', 'Ohlasy jsou dobré, lidé oceňují, že mluvíme otevřeně.'],
    drzi: ['Důvěra drží, většina lidí opatření dodržuje.', 'Lidé jsou trpěliví, ale začínají se ptát na konec.', 'Zatím nás veřejnost podporuje, bez nadšení.'],
    klesa: ['Důvěra klesá a s ní ochota opatření dodržovat.', 'Přibývá lidí, kteří pravidla obcházejí a nestydí se za to.', 'V průzkumech ztrácíme, hlavně u mladších.'],
    nizka: ['Věří nám menšina. Nařízení platí na papíře víc než ve skutečnosti.', 'Lidé nás přestávají poslouchat, tiskovky sleduje zlomek toho co dřív.', 'Důvěra je nízko. Cokoli nařídíte, dodrží jen část lidí.'],
    kolaps: ['Důvěra se zhroutila. Opatření bez ní skoro neúčinkují.', 'Lidé nám nevěří ani čísla, natož zákazy.', 'Mluvíme do prázdna, veřejnost se rozhoduje bez nás.'],
  },
  obecne: [
    'Nálada veřejnosti je stejná jako minule.',
    'Z průzkumů nic nového.',
    'Ohlasy se od posledního hlášení nezměnily.',
    'Důvěra beze změny, číslo máte v přehledu.',
    'Za komunikaci dnes nic dalšího.',
    'Lidé reagují stejně jako před čtrnácti dny.',
    'V médiích stejná témata jako minule.',
    'Nemám novou zprávu, nálada drží.',
  ],
  reakce: {
    poslechl: ['Díky, tohle se lidem vysvětluje dobře.', 'Minulé rozhodnutí veřejnost přijala líp, než jsem čekala.'],
    neposlechl: ['Minule jsem radila něco jiného. Ohlas tomu odpovídá.', 'Můj návrh neprošel a já teď vysvětluju, proč jsme mlčeli.'],
    zprisnil: ['Zpřísnění umím vysvětlit, když k němu dostanu čísla a datum konce.', 'Nová omezení lidé přijmou, pokud uvidí proč. Dejte mi k tomu podklady.'],
    uvolnil: ['Uvolnění je dobrá zpráva. Řeknu ji tak, aby nezněla jako konec epidemie.', 'Rozvolnění lidé chtěli. Teď hlavně nebudit dojem, že je hotovo.'],
  },
  spor: ['Epidemiologie má pravdu v číslech. Jenže opatření, které nikdo nedodrží, je jen papír.', 'Nemocnice chtějí zpřísnit hned. Bez vysvětlení tím důvěru jen utratíme.', 'Ekonomika mluví o penězích. Lidé chtějí hlavně vědět, na čem jsou.'],
  udalost: {
    varianta: 'Variantu musíme lidem oznámit sami a hned, než to udělá někdo jiný.',
    vypadek_personalu: 'Zpráva o nemocných zdravotnících lidi vyděsí. Řekněme ji věcně.',
    soud: 'Rozsudek čte veřejnost jednoduše: nařídili jsme něco, co jsme neměli.',
    nouzovy: 'Nouzový stav zní hrozivě. Vysvětlím, co znamená a že má konec.',
  },
  pridat: {
    bz_kampan: ['Zveřejňujte data každý den a mluvte k lidem, důvěru jinak nezískáme.', 'Navrhuju otevřená data a pravidelné tiskovky. Stojí málo a drží důvěru.'],
    bz_doporuceni: ['Začněme doporučením, dokud nám lidé věří, bude fungovat.', 'Doporučení lidem ukáže, že jim věříme. To se vrací.'],
    zk_kompenzace: ['Když po lidech něco chceme, nabídněme kompenzace. Jinak to berou jako trest.', 'Zákon o kompenzacích je i zpráva pro veřejnost: stát v tom lidi nenechá.'],
    mz_navstevy: ['Ochranu seniorů lidé pochopí bez vysvětlování, začněme tím.', 'Omezení návštěv v domovech má podporu veřejnosti, to obhájím snadno.'],
    mz_rousky: ['Respirátory lidé znají, tohle opatření se komunikuje nejsnáz.', 'Zakrytí úst a nosu veřejnost přijme, pokud řekneme, kdy skončí.'],
  },
  ubrat: ['Jedno opatření bych zrušila, lidé potřebují vidět, že umíme i uvolnit.', 'Navrhuju něco pustit. Důvěra se tím vrací rychleji než kampaní.', 'To nejméně srozumitelné opatření by mělo skončit.'],
  drzet: ['Teď bych nic neměnila, lidé potřebují pár týdnů stejná pravidla.', 'Držme kurz, časté změny matou víc než přísnost.', 'Beze změny. Stálost je teď nejlepší zpráva.'],
});

P('max', 'komunikace', 'Max Mandátní', 'M', 60, 'Politický poradce. Počítá hlasy ve Sněmovně a ví, co obstojí u soudu.', { pridat: 2, ubrat: 0 }, {
  uvod: 'Max Mandátní. Hlídám, co projde vládou, Sněmovnou a soudem. Zatím nic z toho nepotřebujeme.',
  nastup: 'Nastupuju jako politický poradce. Budu vám říkat, co si můžete dovolit, ne co by se hodilo.',
  stav: {
    vysoka: ['Politicky máte volné ruce, opozice mlčí a vláda vás podrží.', 'S touhle podporou veřejnosti projde ve Sněmovně skoro cokoli.', 'Důvěra je vysoko. Pamatujte, že se utrácí snadno.'],
    drzi: ['Podpora drží. Vláda za vámi stojí, opozice zatím jen zkouší půdu.', 'Ve Sněmovně byste dnes většinu našli, ne s velkou rezervou.', 'Politicky je klid, i když poslanci už slyší stížnosti z regionů.'],
    klesa: ['Podpora slábne a koaliční poslanci začínají mluvit každý jinak.', 'Opozice cítí příležitost. Další souhlas Sněmovny nebude samozřejmý.', 'Důvěra klesá. Vláda vás drží, ale ptá se na plán.'],
    nizka: ['S touhle důvěrou vám Sněmovna prodloužení nouzového stavu neschválí.', 'Vláda se od opatření začíná distancovat, cítí náladu.', 'Politická podpora je slabá, počítejte jen s tím, co nařídíte sami.'],
    kolaps: ['Politicky jste sami. Nikdo nechce být spojován s dalším opatřením.', 'Bez důvěry veřejnosti nemáte ve Sněmovně ani ve vládě o co se opřít.', 'Poslanci chtějí vaši hlavu, ne váš plán.'],
  },
  obecne: [
    'Politicky se od minula nic nepohnulo.',
    'Ve Sněmovně stejné rozložení sil jako před čtrnácti dny.',
    'Vláda má stejný postoj jako minule.',
    'Od politiků dnes žádný nový signál.',
    'Za politiku beze změny.',
    'Opozice opakuje, co říkala minule, nic nového.',
    'Podpora je tam, kde byla. Číslo vidíte sami.',
    'Nemám novou zprávu z vlády ani ze Sněmovny.',
  ],
  reakce: {
    poslechl: ['Rozumné. Tohle rozhodnutí vám ve vládě nikdo nevyčte.', 'Udělali jste, co jsem radil, a politicky to vyšlo.'],
    neposlechl: ['Minule jsem vás před tím varoval. Teď to budeme žehlit.', 'Mou radu jste pominuli. Ve Sněmovně se na to budou ptát.'],
    zprisnil: ['Zpřísnění je vaše právo. Mějte k němu odůvodnění, které obstojí u soudu.', 'Nová opatření projdou, dokud jsou vidět plná lůžka. Potom ne.'],
    uvolnil: ['Uvolnění vám koupilo klid od opozice na pár týdnů.', 'Rozvolnili jste. Politicky dobře, jen ať to nevypadá jako ústup.'],
  },
  spor: ['Epidemiologie navrhuje věci, které soud při prázdných lůžkách smete.', 'Kolega z ekonomiky chce kompenzace. Zákon ale přijímá Parlament, ne my.', 'Nemocnice žádají vojáky a pracovní povinnost. To je věc vlády, ne ministerstva.'],
  udalost: {
    varianta: 'Varianta je politicky užitečná jen jako vysvětlení, ne jako výmluva.',
    vypadek_personalu: 'Nemocní zdravotníci jsou argument, kterému poslanci rozumějí.',
    soud: 'Soud nám připomněl nezbytně nutný rozsah. Příště pište odůvodnění pořádně.',
    nouzovy: 'Nouzový stav máte na třicet dní. Prodloužení už bude chtít Sněmovnu.',
  },
  pridat: {
    bz_kampan: ['Mluvte k lidem každý den. Důvěru budete potřebovat, až půjdete do Sněmovny.', 'Otevřená data vás chrání. Kdo všechno zveřejnil, toho je těžké obvinit.'],
    zk_kompenzace: ['Pošlete do Parlamentu kompenzace hned. Trvá to a později na ně nebude nálada.', 'Zákon o kompenzacích vám koupí trpělivost poslanců i voličů.'],
    mz_navstevy: ['Ochrana seniorů je opatření, proti kterému nikdo nehlasuje.', 'Omezení návštěv obstojí politicky i u soudu, tím bych začal.'],
    bz_doporuceni: ['Doporučení nikdo nenapadne u soudu. Začněte jím.', 'Kde stačí doporučit, nenařizujte. Ušetříte si spor i důvěru.'],
    mz_luzka: ['Vyčlenění lůžek vám nikdo nevyčte, až budou potřeba.', 'Nařiďte nemocnicím rezervu lůžek, politicky je to nejlevnější pojistka.'],
  },
  ubrat: ['Jedno přísné opatření stáhněte sami, než to udělá soud.', 'Navrhuju něco zrušit. Při těchhle číslech to neobhájíte.', 'Uvolněte, dokud to vypadá jako vaše rozhodnutí.'],
  drzet: ['Politicky bych teď nedělal nic.', 'Držte kurz, každá změna je munice pro opozici.', 'Beze změny. Současná sestava se dá obhájit.'],
});

/* ================= LOGISTIKA A ARMÁDA ================= */
P('bruno', 'logistika', 'Bruno Skladový', 'M', 50, 'Strohý. Hlásí kapacity: kolik lidí trasuje, kolik testů je a co kde chybí.', { pridat: 1, ubrat: 2 }, {
  uvod: 'Bruno Skladový, logistika. Trasování, testy, zásoby. Všeho je zatím dost.',
  nastup: 'Přebírám logistiku. Hlásím stručně: co máme, co chybí, kdy to bude.',
  stav: {
    v_pohode: ['Trasování stíhá každý případ do druhého dne.', 'Kapacita testů i trasování má rezervu.', 'Hygiena dohledává kontakty bez zpoždění.'],
    na_kapacite: ['Trasování jede na plný výkon, rezerva žádná.', 'Hygienici stíhají, ale už jen s přesčasy.', 'Jsme na stropu toho, kolik případů denně umíme došetřit.'],
    nestiha: ['Trasování nestíhá, část kontaktů se nedovolá vůbec.', 'Případů je víc, než kolik hygiena zvládne obvolat.', 'Dohledáváme jen zlomek kontaktů a se zpožděním.'],
    zahlcena: ['Trasování je zahlcené, v tomhle objemu nemá smysl.', 'Hygienici volají lidem, kteří už dávno nakazili další.', 'Kapacita trasování je mnohonásobně překročená.'],
    testy: ['Testy nestačí. Skutečných případů je víc, než hlásíme.', 'Odběrová místa mají fronty a laboratoře jedou na strop.', 'Narazili jsme na strop testování, hlášená čísla proto nerostou.'],
  },
  obecne: [
    'Logistika beze změny.',
    'Kapacity stejné jako minule.',
    'Stav zásob i lidí se od posledního hlášení nezměnil.',
    'Nic nového, všechno běží ve stejném režimu.',
    'Hlásím stejný stav jako před čtrnácti dny.',
    'Za logistiku dnes bez dalších zpráv.',
    'Trasování i testy jedou jako minule.',
    'Beze změny, čísla máte v přehledu.',
  ],
  reakce: {
    poslechl: ['Rozkaz splněn, kapacita je navýšená.', 'Díky. Co jste schválili, už běží.'],
    neposlechl: ['Minulý požadavek nebyl schválen. Kapacita je proto tam, kde byla.', 'O posily jsem žádal minule. Nedostal jsem je, výsledek vidíte.'],
    zprisnil: ['Nová opatření zajistíme, pokyny jdou do krajů ještě dnes.', 'Zpřísnění beru na vědomí, logistiku to nezatíží.'],
    uvolnil: ['Uvolnění znamená víc kontaktů k dohledání. Počítám s tím.', 'Po rozvolnění čekám větší nápor na testy.'],
  },
  spor: ['Epidemiologie chce trasovat všechno. S tímhle počtem lidí to nejde.', 'Nemocnice žádají převozy, já mám sanitek stejně jako minule.', 'Komunikace slibuje testy pro každého. Tolik jich nemám.'],
  udalost: {
    varianta: 'Varianta znamená víc případů na stejný počet trasovačů.',
    vypadek_personalu: 'Výpadek zdravotníků pocítím taky, odběrová místa obsluhují titíž lidé.',
    soud: 'Zrušené opatření stahujeme z krajů, zabere to pár dní.',
    nouzovy: 'Za nouzového stavu může vláda nasadit vojáky. Mám pro ně práci.',
  },
  pridat: {
    bz_trasovani: ['Žádám posílení trasování, jinak kontakty nedohledáme.', 'Převeďte lidi na trasování. Bez nich je šetření jen na papíře.'],
    bz_testy: ['Žádám navýšení testů, laboratoře na to mají kapacitu.', 'Otevřeme další odběrová místa, současná nestačí.'],
    vl_vojaci: ['Vojáci by zdvojnásobili trasování. Nasadit je může jen vláda.', 'Požádejte vládu o vojáky na trasování a převozy.'],
    khs_setreni: ['Soustřeďme hygieniky do zasaženého kraje, tam mají největší účinek.', 'Navrhuju vyslat do ohniska posily na šetření.'],
    mz_luzka: ['Vyčleněná lůžka zjednoduší převozy, teď hledáme místo po celé zemi.', 'S vyčleněnými lůžky budu vědět, kam pacienty vozit.'],
  },
  ubrat: ['Jedno opatření lze stáhnout, kapacity na jeho hlídání potřebuju jinde.', 'Navrhuju zrušit jedno omezení, situace to dovoluje.', 'Tohle už nepotřebujeme, uvolní to lidi na jinou práci.'],
  drzet: ['Beze změny, kapacity odpovídají situaci.', 'Nic neměnit. Systém je nastavený a běží.', 'Držet současný stav.'],
});

P('ria', 'logistika', 'Ria Zásobová', 'Z', 41, 'Plánuje dopředu. Místo hlášení stavu říká, co bude chybět za dva týdny.', { pridat: 0, ubrat: 1 }, {
  uvod: 'Ria Zásobová, logistika. Plánuju na dva týdny dopředu a zatím mi všechno vychází.',
  nastup: 'Nastupuju na logistiku. Nebudu hlásit, co je dnes, ale co nám bude chybět příště.',
  stav: {
    v_pohode: ['Na příští dva týdny máme lidí i testů dost.', 'Trasování má rezervu a můžu ji přesunout tam, kde bude potřeba.', 'Kapacity stačí i na dvojnásobek dnešních případů.'],
    na_kapacite: ['Dnes stíháme, ale při dalším růstu už ne.', 'Rezerva v trasování je pryč, příští kolo budeme vybírat, koho obvolat.', 'Jedeme na plnou kapacitu a nemám odkud přidat.'],
    nestiha: ['Trasování nestíhá a za dva týdny to bude horší.', 'Volám jen nejrizikovější kontakty, na ostatní nezbývá čas.', 'Už teď dohledáme jen část kontaktů a ten podíl klesá.'],
    zahlcena: ['Trasování přestalo mít vliv, případů je mnohokrát víc než lidí u telefonů.', 'S touhle náloží hygiena jen eviduje, nezastavuje.', 'Kapacitu jsme překročili tolikrát, že se o ni nedá opřít.'],
    testy: ['Testů je málo. Co nevyšetříme, to v hlášení není.', 'Laboratoře jsou plné, výsledky se zpožďují a čísla zaostávají za skutečností.', 'Při tolika pozitivních testech víme, že většinu nákaz nevidíme.'],
  },
  obecne: [
    'Plán na příští dva týdny se nemění.',
    'Kapacity i výhled jsou stejné jako minule.',
    'Od posledního hlášení nemám důvod plán upravovat.',
    'Zásoby a lidé beze změny.',
    'Výhled platí ten z minulého kola.',
    'Za logistiku nic, co by měnilo plán.',
    'Počítám se stejnými čísly jako před čtrnácti dny.',
    'Dnes bez nové zprávy.',
  ],
  reakce: {
    poslechl: ['Díky, s tím se mi plán na další kolo skládá mnohem líp.', 'Schválili jste, co jsem potřebovala. Za dva týdny to bude znát.'],
    neposlechl: ['Minule jsem žádala o kapacitu předem. Teď ji budeme shánět pozdě.', 'Můj návrh neprošel, tak plánuju s tím, co mám, a to nestačí.'],
    zprisnil: ['Zpřísnění mi dává čas, případů k dohledání by mělo ubýt.', 'S novými opatřeními počítám, kapacitu pod ně připravím.'],
    uvolnil: ['Po uvolnění navyšuju odhad, kolik testů budeme potřebovat.', 'Rozvolnění znamená víc práce pro trasování. Připravím na to lidi.'],
  },
  spor: ['Všichni mluví o dnešku. Já říkám, že kapacitu je potřeba objednat dva týdny předem.', 'Ekonomika šetří na trasování. Je to nejlevnější věc, kterou tu máme.', 'Epidemiologie chce data. Bez testů jí je nedodám.'],
  udalost: {
    varianta: 'Kvůli variantě přepočítávám plán, kapacity budou stačit kratší dobu.',
    vypadek_personalu: 'Výpadek lidí v nemocnicích jsem v plánu neměla. Přesouvám, co jde.',
    soud: 'Po rozsudku přepisuju pokyny pro kraje.',
    nouzovy: 'S nouzovým stavem můžu počítat s vojáky. To mění plán k lepšímu.',
  },
  pridat: {
    bz_trasovani: ['Posilme trasování teď, dokud to má smysl. Za měsíc už mít nebude.', 'Lidi na trasování potřebuju předem, zaškolení trvá.'],
    bz_testy: ['Objednejme testovací kapacitu dopředu, poptávka poroste.', 'Navrhuju rozšířit testování dřív, než se udělají fronty.'],
    vl_vojaci: ['S vojáky bych trasování udržela i při dvojnásobku případů. Rozhoduje o nich vláda.', 'Navrhněte vládě nasazení vojáků, mám pro ně připravený rozpis.'],
    khs_setreni: ['Pošleme posily na šetření do zasaženého kraje, dokud je jen jeden.', 'V ohnisku se každý trasovač vyplatí nejvíc, soustřeďme je tam.'],
    mz_luzka: ['Vyčlenění lůžek chci s předstihem, nemocnice na přestavbu potřebují dny.', 'Nařiďte rezervu lůžek dopředu, narychlo se to dělá špatně.'],
  },
  ubrat: ['Jedno opatření můžeme pustit, plán s tím počítá.', 'Navrhuju něco uvolnit, kapacity na to máme připravené.', 'Tohle omezení bych zrušila, na příští dva týdny ho nepotřebujeme.'],
  drzet: ['Plán drží, neměnila bych nic.', 'Beze změny, na příští dva týdny jsme pokrytí.', 'Držme současnou sestavu, vychází to.'],
});


// Když už platí všechno, co má osoba sama v repertoáru, ale situace je pořád zlá.
const DALSI = {
  alma: ['Co jsem navrhovala, platí. Nestačí to, je čas na další stupeň.', 'Moje návrhy jsou vyčerpané a křivka roste dál. Přidejte další opatření.'],
  kvido: ['Cílené zásahy už nestačí. Nerad to říkám, ale je čas na plošnější krok.', 'V terénu jsme na konci možností, další brzda musí přijít shora.'],
  oto: ['Všechno, co jsem chtěl, platí, a lůžka se plní dál. Potřebuju další brzdu.', 'Nemocnice udělaly, co mohly. Teď musí ubýt nakažených.'],
  dora: ['Personál víc nevydá. Pomůže už jen to, že přestanou přibývat pacienti.', 'Uvnitř nemocnic jsme vyčerpali všechno, další krok musí být venku.'],
  ema: ['Levné nástroje platí všechny. Další krok už bude stát víc.', 'Laciná řešení došla, teď se rozhoduje mezi dražšími.'],
  leo: ['Mírnější cesty jsme zkusili. Jestli nestačí, je další tah na vás.', 'Co šlo udělat bez zavírání, to platí. Dál už radit neumím.'],
  viki: ['Měkké nástroje máme zapnuté. Další opatření už budu muset obhajovat.', 'Co lidé přijmou snadno, platí. Další krok bude chtít vysvětlení.'],
  max: ['Bezpečné kroky jste udělali. Další už ponesou politické riziko.', 'Co obstojí bez debaty, platí. Na víc budete potřebovat podporu.'],
  bruno: ['Kapacity jsou navýšené na maximum. Dál pomůže jen míň případů.', 'Všechno, co logistika umí, běží. Další krok je mimo mě.'],
  ria: ['Rezervy jsem vyčerpala všechny. Plán vyjde jen s další brzdou.', 'Víc kapacity už nenaplánuju, potřebuju míň nakažených.'],
};
for (const o of osoby) o.vety.dalsi = DALSI[o.id];

// Věty pro kolo, kdy se číslo v datovém řádku od minula pohnulo, ale stav zůstal ve stejném koši
// a tři věty koše už zazněly. Neříkají směr ani velikost změny (ty ukazuje datový řádek) a netvrdí,
// že se nic nezměnilo. Bez nich hra sahala po obecné větě „beze změny“ i ve chvíli, kdy důvěra
// klesla o devět bodů.
const POHYB = {
  alma: [
    'Počty se od minula pohnuly, obrázek jako celek zůstává stejný.',
    'Číslo je jiné než minule, hodnotím ho ale stejně jako před čtrnácti dny.',
    'Hlášení se posunulo, na mém hodnocení situace to nic nemění.',
    'Vidíte jiné číslo než před čtrnácti dny, pořád ale ve stejném pásmu.',
    'Posun v datech beru na vědomí, závěr z minula platí dál.',
    'Čísla se hýbou, zatím ne tolik, abych situaci popsala jinak.',
    'Proti minulému hlášení je tam rozdíl, přehled vám ukáže jaký.',
    'Rozdíl proti minulu v přehledu vidíte, do jiné kategorie nás neposouvá.',
  ],
  kvido: [
    'V terénu se počty pohnuly, povaha situace je ale stejná.',
    'Ohniska hlásí jiná čísla než minule, obraz se tím nemění.',
    'Pohyb v číslech vidím, pořád jsme ale ve stejné situaci.',
    'Čísla z okresů se posunula, na mapě ohnisek to nic zásadního nemění.',
    'Je to jiné číslo než minule a stejný příběh.',
    'Rozdíl proti minulému hlášení je v přehledu, můj popis situace platí dál.',
    'Hygiena hlásí posun v počtech, ne změnu situace.',
    'Něco se pohnulo, ale ne tolik, abych musel přepisovat hlášení.',
  ],
  oto: [
    'Obsazenost se od minula pohnula, režim nemocnic zůstává stejný.',
    'Na lůžkách je jiné číslo než minule, pásmo se nezměnilo.',
    'Počet obsazených lůžek se posunul, pořád platí, co jsem hlásil.',
    'Lůžka se hýbou, nemocnice ale jedou ve stejném režimu jako minule.',
    'Rozdíl proti minulu vidíte v přehledu, moje hodnocení lůžek se nemění.',
    'Čísla z nemocnic jsou jiná než před čtrnácti dny, situace stejná.',
    'Posun na lůžkách beru na vědomí, na stupni zátěže nic nemění.',
    'Obsazenost není tam, kde byla minule, hodnotím ji ale stejně.',
  ],
  dora: [
    'Na odděleních se čísla pohnula, služby ale drží ve stejném režimu.',
    'Pacientů je jiný počet než minule, pro personál se tím nic nemění.',
    'Čísla se posunula, zátěž lidí hodnotím stejně jako minule.',
    'Rozdíl proti minulému hlášení tam je, směny ale stavíme stejně.',
    'V nemocnicích se něco pohnulo, pořád jsme ve stejném pásmu.',
    'Je to jiné číslo než před čtrnácti dny a stejná služba.',
    'Posun vidíte v přehledu. Za personál platí, co jsem říkala.',
    'Obsazenost se změnila, moje zpráva o lidech na odděleních ne.',
  ],
  ema: [
    'Účet za poslední kolo je jiný než minule, řádově ale stejný.',
    'Náklady se pohnuly, moje hodnocení zátěže zůstává.',
    'Číslo v přehledu se změnilo, pásmo, ve kterém se pohybujeme, ne.',
    'Ztráta výkonu se posunula, pořád platí můj odhad z minula.',
    'Je tam rozdíl proti minulému kolu, na celkovém obrázku nic nemění.',
    'Ekonomická čísla se hýbou, ne tolik, abych přepisovala odhad.',
    'Náklady nejsou stejné jako minule, zátěž hodnotím stejně.',
    'Posun v účtu vidíte sami, kategorie zůstává.',
  ],
  leo: [
    'Firmy hlásí jiná čísla než minule, nálada je ale stejná.',
    'Ztráty se pohnuly, pro podniky se tím situace nemění.',
    'Číslo je jiné, stížnosti stejné jako před čtrnácti dny.',
    'Posun v nákladech tam je, podnikatelé ho zatím neberou jako změnu.',
    'Výkon se proti minulu posunul, pořád jsme ve stejném pásmu.',
    'V přehledu vidíte rozdíl, od firem slyším totéž co minule.',
    'Čísla se hýbou, na stavu byznysu to zatím nic nemění.',
    'Účet firem je jiný než minule, moje hodnocení ne.',
  ],
  viki: [
    'Důvěra se od minula pohnula, pásmo zůstává stejné.',
    'Číslo důvěry je jiné než minule, nálada veřejnosti se tím nepřeklopila.',
    'V průzkumech je posun, pořád ale platí, co jsem říkala.',
    'Důvěra není tam, kde byla před čtrnácti dny, hodnotím ji ale stejně.',
    'Posun v důvěře vidíte v přehledu, moje hodnocení se nemění.',
    'Čísla z průzkumů se hýbou, obrázek jako celek ne.',
    'Proti minulému hlášení je v důvěře rozdíl, o stupeň jinde ale nejsme.',
    'Důvěra se změnila o kus, ne o stupeň.',
  ],
  max: [
    'Podpora se od minula pohnula, politická situace je ale stejná.',
    'Číslo důvěry je jiné, rozložení sil ve Sněmovně stejné.',
    'V průzkumech je posun, vláda ho zatím nebere jako změnu.',
    'Důvěra se hýbe, na postoji vlády ani opozice to nic nemění.',
    'Rozdíl proti minulu vidíte v přehledu, politicky jsme tam, kde jsme byli.',
    'Čísla se posunula, mandát hodnotím stejně jako minule.',
    'Podpora není stejná jako před čtrnácti dny, pásmo ano.',
    'Posun v důvěře eviduju, moje politické hodnocení trvá.',
  ],
  bruno: [
    'Čísla z trasování se pohnula, režim zůstává stejný.',
    'Kapacity jedou jinak než minule, pořád ale ve stejném pásmu.',
    'Je tam posun proti minulému hlášení, logistika ho zvládá stejně.',
    'Trasování hlásí jiné číslo než minule, moje hodnocení se nemění.',
    'Rozdíl vidíte v přehledu, na provozu nic zásadního nemění.',
    'Čísla se hýbou, stav logistiky hodnotím stejně.',
    'Proti minulu je to jiné číslo a stejná situace.',
    'Posun v kapacitách beru na vědomí, plán směn nechávám.',
  ],
  ria: [
    'Čísla se od minula posunula, plán s tím počítal.',
    'Kapacity vycházejí jinak než před čtrnácti dny, výhled zůstává.',
    'Je tam rozdíl proti minulému hlášení, plán kvůli němu neměním.',
    'Trasování a testy mají jiná čísla, pásmo je stejné.',
    'Posun vidíte v přehledu, do plánu se vejde.',
    'Čísla nejsou stejná jako minule, moje hodnocení ano.',
    'Něco se pohnulo, zásoby a lidi kvůli tomu přesouvat nemusím.',
    'Změnu v číslech eviduju, výhled na dva týdny platí.',
  ],
};
// Které obecné věty (indexy v poli `obecne`) netvrdí, že se nic nezměnilo, a smějí zaznít i po pohybu čísla.
// Pořadí obecných vět se nemění: id věty je vazba na namluvený soubor.
const OBECNE_VZDY = { alma: [1, 2, 4, 7], kvido: [1, 4], oto: [7], dora: [5, 7], ema: [7], leo: [6], viki: [4], max: [3, 7], bruno: [5], ria: [7] };
for (const o of osoby) { o.vety.pohyb = POHYB[o.id]; o.vety.obecne_vzdy = OBECNE_VZDY[o.id]; }

const role = [
  { id: 'epi', nazev: 'Epidemiologie', kose: ['rust_rychly', 'rust', 'plato', 'pokles', 'klid'] },
  { id: 'nemocnice', nazev: 'Nemocnice', kose: ['volno', 'plni_se', 'napjato', 'na_hrane', 'pretizeno'] },
  { id: 'ekonomika', nazev: 'Ekonomika', kose: ['bez_zateze', 'mirna', 'citelna', 'tezka', 'nemocnost'] },
  { id: 'komunikace', nazev: 'Komunikace a politika', kose: ['vysoka', 'drzi', 'klesa', 'nizka', 'kolaps'] },
  { id: 'logistika', nazev: 'Logistika a armáda', kose: ['v_pohode', 'na_kapacite', 'nestiha', 'zahlcena', 'testy'] },
];

const vymeny = {
  rezignace: { titulek: '{stary} končí', text: '{stary} ze štábu odchází. Čtyřikrát po sobě navrhl totéž a čtyřikrát to zůstalo bez odezvy. Místo přebírá {novy}.', textZ: '{stary} ze štábu odchází. Čtyřikrát po sobě navrhla totéž a čtyřikrát to zůstalo bez odezvy. Místo přebírá {novy}.' },
  odvolani_duvera: { titulek: 'Výměna v komunikaci', text: 'Důvěra veřejnosti spadla tak nízko, že ministr vyměnil poradce pro komunikaci. {stary} končí, nastupuje {novy}.' },
  odvolani_nemocnice: { titulek: 'Výměna u nemocnic', text: 'Nemocnice byly dvě kola po sobě přetížené. Ministr vyměnil koordinaci: {stary} končí, nastupuje {novy}.' },
  rotace: { titulek: 'Změna ve štábu', text: '{stary} odchází řídit krajský tým v zasaženém kraji. Ve štábu jeho místo přebírá {novy}.', textZ: '{stary} odchází řídit krajský tým v zasaženém kraji. Ve štábu její místo přebírá {novy}.' },
};

const pravidla = { rezignacePo: 4, duveraOdvolani: 30, pretizeniOdvolani: 2, rotaceKolo: [5, 7], maxVymen: 3, bezVymenyDoKola: 2 };

const hlas = {
  zaklad: process.env.STAB_HLAS_ZAKLAD || null,
  poznamka: 'Zvuk je volitelný a nikdy se nespouští sám. zaklad = adresa složky se soubory (Vercel Blob); null = hra je bez zvuku. Seznam namluvených vět je v data/kurz-stab-hlas.json.',
  model: 'eleven_multilingual_v2',
  hlasy: {
    alma: { voice_id: 'c0aUWNvWZn3CeJhDnpug', nazev: 'Stáňa czech narrator' },
    kvido: { voice_id: '86X949t0MXIzJxICJiaV', nazev: 'David - The Patient Teacher' },
    oto: { voice_id: 'TNvnj4KTsCkNoeoEHqKB', nazev: 'Bedrich - Warm Czech Baritone' },
    dora: { voice_id: 'mRIjyrAJVCSOEK5tjUFq', nazev: 'Michaela' },
    ema: { voice_id: 'iEDNGgJB5s5IueXbbhCS', nazev: 'Jana' },
    leo: { voice_id: 'wNYzYiprejHCPi4voSeA', nazev: 'Karel – Clear Broadcast Reporter' },
    viki: { voice_id: '7JbZPqJGWUfXXBim0T8U', nazev: 'Katty - Energetic and Trustworthy' },
    max: { voice_id: '4LBcBR6e10X5RU1Ehwbp', nazev: 'Alex' },
    bruno: { voice_id: '60OwPTFOgRXk84kFwY34', nazev: 'Jirka' },
    ria: { voice_id: 'kIlcjzuo6CyT7P5qkQYg', nazev: 'Aneta' },
  },
};
const out = { verze: 1, hlas, poznamka: 'Postavy jsou smyšlené. Jména jsou mluvící a bez titulů, aby si je nikdo nespletl se skutečnými lidmi.', role, pravidla, vymeny, osoby };
const cil = process.argv[2];
fs.writeFileSync(cil, JSON.stringify(out, null, 1) + '\n');
let n = 0, zn = 0; const vse = new Map();
const projdi = (o, cesta) => { if (typeof o === 'string') { n++; zn += o.length; if (vse.has(o)) console.log('DUPLICITA', cesta, vse.get(o)); vse.set(o, cesta); } else if (Array.isArray(o)) o.forEach((x, i) => projdi(x, `${cesta}.${i}`)); else for (const [k, v] of Object.entries(o)) projdi(v, `${cesta}.${k}`); };
for (const p of osoby) { const pred = [n, zn]; projdi(p.vety, p.id); console.log(p.id, n - pred[0], 'vět', zn - pred[1], 'znaků'); }
console.log('celkem', n, 'vět', zn, 'znaků, průměr', (zn / n).toFixed(0));
