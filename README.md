# Der Weg zur Krippe

Ein kurzes Multiplayer-Weihnachtsquiz für die Morgenbesinnung am Peter-Breuer-Gymnasium
(Adventskalender der SMV, Türchen 16 · 16. Dezember 2026).

Die Lehrkraft öffnet am Smartboard einen Spielraum. Die Schülerinnen und Schüler treten per QR-Code
mit dem Handy bei, beantworten Fragen zur biblischen Weihnachtsgeschichte und zu Weihnachten in
aller Welt und ziehen mit jeder richtigen Antwort auf einem Spielbrett von Nazareth Richtung Krippe
in Bethlehem.

- **Kein Login, keine Namen, keine personenbezogenen Daten.** Jede Figur bekommt automatisch einen
  Namen wie „Hirte 7“ oder „Engel 12“.
- **Eine Runde dauert meist 7–10 Minuten:** Sobald jemand die Krippe erreicht, ist Schluss –
  spätestens nach 25 Fragen, also nach etwa 12 Minuten (siehe [Spielregeln](#8-spielregeln)).
- **Läuft im Browser** – am Smartboard und auf (auch älteren) Handys, über WLAN oder mobile Daten.
- **Kostenlos:** Die Seite liegt bei Netlify, Echtzeit und Schulrangliste laufen über einen kleinen
  eigenen Server bei Cloudflare (beides im Gratis-Tarif).

---

## Inhalt

1. [Zum Ausprobieren auf dem eigenen Rechner](#1-zum-ausprobieren-auf-dem-eigenen-rechner)
2. [Cloudflare einrichten (Echtzeit + Schulrangliste)](#2-cloudflare-einrichten)
3. [Code zu GitHub hochladen](#3-code-zu-github-hochladen)
4. [Auf Netlify veröffentlichen](#4-auf-netlify-veröffentlichen)
5. [Vor dem 16. Dezember: Checkliste](#5-vor-dem-16-dezember-checkliste)
6. [Wie viele Klassen können gleichzeitig spielen?](#6-wie-viele-klassen-können-gleichzeitig-spielen)
7. [Fragen bearbeiten](#7-fragen-bearbeiten)
8. [Spielregeln](#8-spielregeln)
9. [Datenschutz](#9-datenschutz)
10. [Technik-Überblick](#10-technik-überblick)

---

## 1. Zum Ausprobieren auf dem eigenen Rechner

Du brauchst [Node.js](https://nodejs.org) (Version 20 oder neuer).

```bash
npm install
npm run dev
```

Dann im Browser `http://localhost:5173` öffnen.

Ohne eingetragene Server-Adresse läuft das Spiel im *lokalen Testmodus*: Host und Spieler „reden“
nur zwischen Tabs im selben Browser. Das reicht zum Ausprobieren:

1. Tab 1: `http://localhost:5173/host?bots=30` → „Raum erstellen“ (30 simulierte Spieler treten bei).
2. Tab 2: `http://localhost:5173/join/CODE` (CODE durch den angezeigten Raumcode ersetzen) – das ist
   deine eigene Figur.
3. In Tab 1 „Spiel starten“.

Mehrere Test-Spieler im selben Browser teilen sich eine Figur – für weitere Spieler ein privates
Fenster oder einen anderen Browser nehmen (oder gleich `?bots=30`).

`?bots=30` funktioniert auch später auf der echten Seite – so kannst du das Spiel ohne Klasse testen.
Spiele nur mit Bots werden nie in die Schulrangliste eingetragen.

Tests der Spiellogik: `npm test`

**Lokal mit dem echten Server testen (optional):** In `.env.local` die Zeile
`VITE_CLOUDFLARE_URL=https://krippe-raum.….workers.dev` eintragen (Vorlage: `.env.example`) und
`npm run dev` neu starten. Oder den Server selbst lokal starten: im Ordner `worker` `npm run dev`
(läuft auf `http://127.0.0.1:8787`) und `VITE_CLOUDFLARE_URL=ws://127.0.0.1:8787` eintragen.
`.env.local` wird **nicht** zu GitHub hochgeladen.

---

## 2. Cloudflare einrichten

Der Ordner `worker/` enthält einen kleinen Server für Cloudflare. Er übernimmt

- die **Echtzeit-Verbindung** zwischen Smartboard und Handys – jeder Spielraum bekommt seinen
  eigenen Mini-Server („Durable Object“), deshalb gibt es keine Obergrenze an Klassen, und
- die **Schulrangliste** (gespeichert in einer kleinen Datenbank im selben Server).

### 2.1 Konto anlegen

Auf [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) kostenlos registrieren und die
E-Mail bestätigen. Der kostenlose Tarif („Free“) reicht.

### 2.2 Server hochladen (im Terminal)

Im Projektordner nacheinander ausführen:

```bash
cd worker
npm install
npx wrangler login
npx wrangler deploy
```

- `wrangler login` öffnet den Browser: bei Cloudflare anmelden und **Allow** klicken.
- Beim ersten `deploy` fragt Cloudflare eventuell nach einem Namen für deine
  `workers.dev`-Subdomain (z. B. `smv-pbg`). Bricht es dabei ab: im Cloudflare-Dashboard unter
  **Workers & Pages** die Subdomain anlegen und `npx wrangler deploy` noch einmal ausführen.
- Am Ende steht eine Adresse wie `https://krippe-raum.smv-pbg.workers.dev`. **Die brauchst du für Netlify.**
- Test: Adresse im Browser öffnen → dort steht „Der Weg zur Krippe – Raum-Server läuft.“

Der Server ändert sich selten. Aber: Wenn sich etwas im Ordner `worker/` ändert, muss
`npx wrangler deploy` noch einmal ausgeführt werden – ein `git push` allein reicht dafür nicht.

### 2.3 Passwort für die Rangliste festlegen

Damit die SMV Testergebnisse wieder löschen kann, braucht der Server ein Passwort. Im Ordner `worker`:

```bash
npx wrangler secret put RANGLISTE_PASSWORT
```

Das Terminal fragt nach dem Passwort – eintippen (es wird nicht angezeigt), Enter. Das Passwort wird
nur bei Cloudflare gespeichert, nicht im Code. Ohne Passwort funktioniert die Rangliste trotzdem,
nur Löschen ist dann abgeschaltet. Ändern: denselben Befehl noch einmal ausführen.

### 2.4 Rangliste verwalten

Auf der echten Seite unter **`…/rangliste/verwalten`** (Link ganz unten auf der Ranglisten-Seite)
mit dem Passwort anmelden. Dort kann man einzelne Klassen oder die ganze Rangliste löschen.
Nach zehn falschen Passwörtern ist die Anmeldung für eine Stunde gesperrt.

Tipp: Zum Testen am besten „Freies Spiel“ wählen – dann landet gar nichts in der Rangliste.

### 2.5 Was der kostenlose Tarif hergibt

- **Keine Grenze für gleichzeitige Verbindungen** – jeder Raum hat seinen eigenen Mini-Server.
- **100.000 Anfragen pro Tag.** Eine Verbindung öffnen zählt als 1 Anfrage, ankommende Nachrichten
  zählen nur zu 1/20, ausgehende gar nicht.
- **13.000 GB-s Rechenzeit pro Tag** – reicht geschätzt für 150–200 Spiele pro Tag.
- Die Kontingente werden jede Nacht um 1 Uhr (deutsche Winterzeit) zurückgesetzt.
- Kein „Einschlafen“: Anders als manche Gratis-Datenbanken pausiert Cloudflare nichts, wenn eine
  Woche lang niemand spielt.

Schutz vor Unfug: höchstens 80 Verbindungen pro Raum, eine Bremse gegen Nachrichten-Spam, nur der
Browser, der einen Raum erstellt hat, darf ihn als Spielleitung steuern, und höchstens 500
Ranglisten-Einträge pro Tag.

---

## 3. Code zu GitHub hochladen

1. Auf [github.com](https://github.com) ein neues, leeres Repository anlegen, z. B. `manger-race-game`
   (ohne README, ohne .gitignore – die gibt es schon).
2. Im Projektordner im Terminal:

```bash
git remote add origin https://github.com/DEIN-NAME/manger-race-game.git
```

```bash
git push -u origin main
```

---

## 4. Auf Netlify veröffentlichen

1. Auf [netlify.com](https://www.netlify.com) mit dem GitHub-Konto anmelden.
2. **Add new site → Import an existing project → GitHub** und das Repository auswählen.
3. Die Build-Einstellungen füllt Netlify automatisch aus der Datei `netlify.toml` aus
   (Build command `npm run build`, Publish directory `dist`). Nichts ändern.
4. Unter **Site configuration → Environment variables → Add a variable** eine Variable eintragen:
   - `VITE_CLOUDFLARE_URL` = die Adresse deines Servers aus 2.2
5. **Deploy** klicken. Nach ca. einer Minute ist die Seite online.
6. Wichtig: Wenn du die Variable **nach** dem ersten Deploy einträgst oder änderst, musst du neu
   bauen lassen: **Deploys → Trigger deploy → Clear cache and deploy site**.
   (Der Wert wird beim Bauen in die Seite eingesetzt.)
7. Schöner Name: **Site configuration → Change site name**, z. B. `krippe-pbg` → die Seite heißt
   dann `https://krippe-pbg.netlify.app`.
8. Das Logo „Powered by Netlify“ unten rechts abschalten: **Project configuration → General →
   Powered by Netlify badge**.

**Erkennen, ob es geklappt hat:** Auf der Seite `…/host` steht unter dem Button
**„Verbindung über Cloudflare“** und **kein** Hinweis „Lokaler Testmodus“. Wenn doch, fehlt die
Variable oder es wurde nicht neu gebaut.

Jeder neue `git push` auf `main` veröffentlicht automatisch eine neue Version der Seite.

---

## 5. Vor dem 16. Dezember: Checkliste

- [ ] Auf `…/host` steht „Verbindung über Cloudflare“.
- [ ] Das Ranglisten-Passwort ist gesetzt (2.3) und die Anmeldung unter `…/rangliste/verwalten` klappt.
- [ ] **Generalprobe am 15.12.:** Auf der echten Seite einen Raum erstellen, mit zwei, drei echten
      Handys (eins im WLAN, eins mit mobilen Daten) beitreten und eine Runde spielen – einmal als
      „Klassenspiel“, damit man sieht, dass der Eintrag in der Rangliste ankommt.
- [ ] Zwei Räume gleichzeitig ausprobieren (zwei Rechner/Browser), um zu sehen, dass sie sich nicht stören.
- [ ] Die Fragen mit `// PRÜFEN` in `src/data/fragen.ts` kontrollieren und die weltlichen Fragen in
      `src/data/fragenWelt.ts` einmal durchlesen.
- [ ] Testeinträge aus der Rangliste löschen (2.4).
- [ ] Link und Anleitung für die Lehrkräfte verschicken (siehe [`LEHRKRAEFTE.md`](LEHRKRAEFTE.md)).

---

## 6. Wie viele Klassen können gleichzeitig spielen?

**Praktisch beliebig viele.** Jeder Raum hat bei Cloudflare seinen eigenen Mini-Server, die Räume
nehmen sich gegenseitig nichts weg. Begrenzt ist nur, wie viel an einem Tag gespielt wird – geschätzt
150–200 Spiele pro Tag im kostenlosen Tarif. Ob jede/r ein eigenes Handy nimmt oder eine Gruppe eins
teilt, ist egal (höchstens 35 Figuren pro Raum). Die Zahlen sind gerechnet, nicht unter Volllast
getestet.

**Lasttest (12.12.2026, echter Server):** 24 Klassen mit je 25 Handys gleichzeitig (624 Verbindungen),
25 Fragen im Schnelltempo – alle Verbindungen standen, keine einzige Nachricht ging verloren, Fragen
kamen im Median nach 29 ms auf den Handys an (99 % unter 0,1 s). Selbst ausprobieren:

```bash
cd worker
node lasttest.mjs https://krippe-raum.….workers.dev --raeume 24 --spieler 25
```

Mit `--rangliste` trägt jeder Testraum ein Ergebnis als Klasse `test-01`, `test-02` … ein (danach unter
`/rangliste/verwalten` wieder löschen), mit `--tempo echt` dauert der Test so lange wie ein echtes Spiel.

Der **Gruppenmodus** (ein Handy pro 3–4 Personen) steht trotzdem als Vorschlag in der Lobby und in
der Anleitung, weil er gut zur Besinnung passt: Man überlegt gemeinsam.

Bricht eine Verbindung ab, verbindet sich das Spiel nach kurzer Zeit selbst neu; am Handy steht dann
„Verbindung weg – verbinde neu …“.

---

## 7. Fragen bearbeiten

Es gibt zwei Fragendateien:

- [`src/data/fragen.ts`](src/data/fragen.ts): 40 Fragen zur biblischen Weihnachtsgeschichte
- [`src/data/fragenWelt.ts`](src/data/fragenWelt.ts): über 80 weltliche Fragen (Weihnachtsmann & Co.,
  Bräuche und Weihnachtsmärkte, Weihnachten weltweit, Lieder, Filme, Bücher, Geschichte). Bei diesen
  Fragen steht in `stelle` statt einer Bibelstelle das Thema, z. B. `'Weihnachten weltweit · Japan'`.

Jede Frage hat:

```ts
{
  frage: 'Welcher Kaiser ordnete die Volkszählung an?',
  antworten: ['Augustus', 'Tiberius', 'Nero', 'Claudius'], // richtige Antwort steht vorne
  richtig: 0,                                              // Index der richtigen Antwort
  stelle: 'Lk 2,1',                                        // Lutherbibel 2017
  erklaerung: 'Ein Satz in eigenen Worten.',
  kategorie: 'Hintergrund',
}
```

- Die richtige Antwort steht in der Datei zur leichteren Kontrolle immer vorne – im Spiel werden
  Fragen **und** Antworten jedes Mal zufällig gemischt.
- Beim Erstellen des Raums wählt man **Gemischt** (Standard: Bibel- und Weltfragen immer
  abwechselnd, also 50:50), **Weihnachtsgeschichte** oder **Weihnachten weltweit**.
- Pro Spiel werden höchstens 25 Fragen gezogen. Das Smartboard merkt sich, welche Fragen zuletzt
  dran waren, und nimmt beim nächsten Spiel bevorzugt andere.
- Neue Fragen einfach in eine der beiden Dateien schreiben – mehr Fragen sind kein Problem.
- Fragen mit dem Kommentar `// PRÜFEN` bitte vor dem Einsatz kontrollieren.
- Nach Änderungen `npm test` ausführen – der Test prüft u. a., dass alle Fragen vollständig sind und
  keine Frage doppelt vorkommt.

---

## 8. Spielregeln

- 35 Felder von Nazareth (Start) über Wüste, Hügel bei Bethlehem, Hirtenfeld und Herberge bis zur
  Krippe (Feld 35).
- 20 Sekunden pro Frage. **Richtig: +2 Felder. Richtig und schnell** (in den ersten ~7 Sekunden):
  **+3 Felder.** Falsch oder keine Antwort: 0. Haben alle geantwortet, geht es sofort weiter.
- Ereignisfelder (wirken nur, wenn man nach einem Zug darauf landet, ohne Kettenreaktion):
  - ★ *Der Stern zeigt den Weg:* 2 Felder vor
  - Engel *Ein Engel erscheint:* 1 Feld vor
  - Haus *Die Herberge ist voll:* 2 Felder zurück
  - Liste *Volkszählung – alle stehen Schlange:* in der nächsten Runde kein Schnelligkeitsbonus
- Sobald jemand die Krippe erreicht, endet das Spiel nach dieser Frage – sonst nach 25 Fragen.
- Sieger ist, wer am weitesten gekommen ist; bei Gleichstand gewinnt die kürzere Gesamtantwortzeit
  (eine fehlende Antwort zählt die vollen 20 Sekunden).
- Wer später kommt, kann noch beitreten und startet in Nazareth.
- Der Host kann Figuren in der Lobby entfernen (× neben der Figur).
- Oben rechts kann die Spielleitung jederzeit **„Spiel abbrechen“**: entweder mit Siegerehrung
  (aktueller Stand) oder den Raum gleich schließen. Abgebrochene Spiele kommen nicht in die
  Schulrangliste.
- Lädt das Smartboard versehentlich neu, kann das Spiel unter `/host` fortgesetzt werden.
  Lädt ein Handy neu, steigt es mit derselben Figur wieder ein.

**Wie lange dauert ein Spiel?** Das Spiel endet, sobald die *erste* Figur ankommt, deshalb hängt die
Dauer davon ab, wie gut die Klasse ist. Simulation mit je 1.000 Spielen (eine Frage dauert mit
Auflösung etwa 30 Sekunden):

| Klasse | 8 Gruppen-Handys | 30 Einzel-Handys |
|---|---|---|
| stark (80 % richtig) | 15 Fragen · ca. 7 Min. | 14 Fragen · ca. 7 Min. |
| mittel (65 % richtig) | 18 Fragen · ca. 8,5 Min. (bis 10) | 16 Fragen · ca. 8 Min. (bis 9) |
| schwach (45 % richtig) | 24–25 Fragen · ca. 12 Min. | 21 Fragen · ca. 11 Min. (bis 12) |

Schwache Klassen stoßen oft an die Grenze von 25 Fragen – dann gewinnt, wer am weitesten gekommen ist.

---

## 9. Datenschutz

- Keine Anmeldung, keine Namen, keine E-Mail-Adressen. Figurennamen werden zufällig vergeben,
  freie Texteingaben gibt es für Schülerinnen und Schüler nicht.
- Im Handy wird nur eine zufällige Kennung gespeichert (localStorage), damit man nach dem Neuladen
  mit derselben Figur weiterspielt.
- Der Spielstand liegt nur im Browser des Smartboards; über den Cloudflare-Server laufen nur kurze
  Nachrichten (Frage, Antwort-Nummer, Spielstand). Davon wird nichts gespeichert.
- In der Schulrangliste werden nur Klassenname, Anteil richtiger Antworten, Anzahl Figuren und
  Fragen gespeichert (höchstens ein Jahr lang). Als Missbrauchsbremse kommt eine gekürzte,
  verschlüsselte (gehashte) Kennung der IP-Adresse des Smartboards dazu, die nach einem Tag gelöscht wird.
- Schriften und QR-Code werden lokal ausgeliefert bzw. im Browser erzeugt – keine Google Fonts,
  kein externer QR-Dienst.

---

## 10. Technik-Überblick

- **Vite + React + TypeScript**, Styling mit **Tailwind CSS 3.4** (Version 3, weil Version 4 auf
  älteren Handys/Smartboard-Browsern nicht läuft).
- **Netlify** hostet nur die statische Seite (`netlify.toml` enthält den Build-Befehl und die
  Weiterleitung, damit Links wie `/join/ABCD` funktionieren).
- **Cloudflare Worker** (Ordner `worker/`) mit zwei Arten von Durable Objects:
  - `Raum` – eins pro Spielraum, WebSockets mit Hibernation. Der Server kennt keine Spielregeln,
    er leitet nur Nachrichten weiter.
  - `Rangliste` – ein einziges, mit SQLite-Speicher für die Schulrangliste.
- Der **Host-Browser ist die Spielleitung**: Er hält den Spielstand, wertet Antworten aus (es zählt
  der Eingang beim Host) und schickt den Stand an alle.

| Datei/Ordner | Inhalt |
|---|---|
| `src/data/fragen.ts`, `src/data/fragenWelt.ts` | Bibelfragen und weltliche Fragen |
| `src/game/` | Spielregeln (reine Logik, mit Tests in `engine.test.ts`) |
| `src/net/` | Echtzeit: Cloudflare-Verbindung, lokaler Testmodus, Nachrichtenformat |
| `src/host/` | Spielleitung (Smartboard): Steuerung, Bots, Ansichten |
| `src/player/`, `src/pages/PlayerPage.tsx` | Handy-Ansicht |
| `src/components/Board.tsx` | das selbst gezeichnete Spielbrett (SVG) |
| `src/lib/klassenwertung.ts`, `src/pages/Rangliste*.tsx` | Schulrangliste und Verwalten-Seite |
| `worker/src/index.ts` | Server: Weiterleitung der Spielnachrichten, Adressen |
| `worker/src/rangliste.ts` | Server: Schulrangliste |
| `worker/wrangler.jsonc` | Cloudflare-Konfiguration |

**Adressen des Servers:**

- `…/raum/ABCD` – WebSocket pro Gerät (Spielleitung mit geheimem Raumschlüssel, Handys mit ihrer
  zufälligen ID). Nachrichten der Handys gehen nur an die Spielleitung, Nachrichten der Spielleitung
  an alle bzw. an ein einzelnes Handy. Räume sind über den Code vollständig voneinander getrennt.
- `GET …/rangliste` – bestes Ergebnis jeder Klasse der letzten 120 Tage
- `POST …/rangliste` – Ergebnis eintragen (wird geprüft)
- `POST …/rangliste/pruefen`, `POST …/rangliste/loeschen` – Verwalten mit Passwort

Ein Spiel der SMV des PBG.
