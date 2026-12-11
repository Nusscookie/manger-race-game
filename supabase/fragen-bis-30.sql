-- Einmalig ausführen, wenn die Tabelle klassenwertung schon vor der Umstellung auf 30 Fragen
-- angelegt wurde: Vorher waren nur Spiele mit höchstens 12 Fragen erlaubt.
-- Supabase → SQL Editor → New query → einfügen → Run. Es werden keine Einträge gelöscht.
alter table public.klassenwertung drop constraint if exists klassenwertung_fragen_check;
alter table public.klassenwertung add constraint klassenwertung_fragen_check check (fragen between 1 and 50);
