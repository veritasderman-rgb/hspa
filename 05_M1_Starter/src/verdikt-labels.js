// Popisky verdiktů Ověřovny sdílené mezi Barometrem (src/barometr.js) a
// Zdravotnictvím dnes (src/hlasy.js). Samostatný drobný modul bez vedlejších
// efektů: barometr.js při načtení spouští init stránky, takže ho hlasy.js
// importovat nemůže. Klíče = kanonický enum verdiktů (docs/metodika-barometr.md).

export const VERDIKT_TEXTY = {
  sedi_s_daty: 'Sedí s daty',
  nesedi: 'Nesedí s daty',
  zavadejici_kontext: 'Zavádějící kontext',
  neoveritelne: 'Neověřitelné',
};
