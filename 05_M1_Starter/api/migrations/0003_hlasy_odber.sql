-- 0003_hlasy_odber.sql — odběr tagu ze „Zdravotnictví dnes“ e-mailem.
--
-- Co se ukládá: e-mail, sledovaný tag a tři data. Nic dalšího: žádná IP adresa,
-- žádné jméno, žádná historie odeslaných zpráv. Odhlášení řádek smaže.
-- Nepotvrzené řádky maže rozesílka po 7 dnech.
-- Odkaz k potvrzení a odhlášení se neukládá: je to HMAC z id řádku
-- (api/_hlasy-odber.js, proměnná HLASY_ODBER_SECRET).
--
-- Skript je idempotentní.

create extension if not exists pgcrypto;

create table if not exists hlasy_odber (
  id            uuid primary key default gen_random_uuid(),
  email         text not null,
  tag           text not null,                      -- id tagu z data/hlasy-tagy.json
  vytvoreno_at  timestamptz not null default now(), -- poslední žádost (kvůli opakovanému potvrzovacímu e-mailu)
  potvrzeno_at  timestamptz,                        -- null = čeká na potvrzení z e-mailu
  posledni_den  date,                               -- den poslední rozesílky, která tento odběr prošla
  unique (email, tag)
);

create index if not exists hlasy_odber_potvrzeno_idx on hlasy_odber (potvrzeno_at);

-- Co už rozesílka viděla. Bez osobních údajů: otisk adresy položky a den,
-- kdy ji rozesílka poprvé našla v datech. „Nové“ pro odběr je to, co rozesílka
-- poprvé viděla po jeho poslední rozesílce; nezáleží tedy na datu titulku.
create table if not exists hlasy_odber_videno (
  otisk  text primary key,                          -- sha256 adresy položky
  prvne  date not null default current_date
);
