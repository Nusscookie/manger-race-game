#!/usr/bin/env node
/**
 * Lasttest für den Raum-Server: viele Klassen spielen gleichzeitig.
 *
 * Jeder Raum bekommt eine Spielleitung und N Handys, die echte Nachrichten in Originalgröße
 * schicken (Beitritt, Frage, Antwort, Bestätigung, Auflösung, Ende). Gemessen wird, wie lange
 * Nachrichten brauchen und ob etwas verloren geht.
 *
 *   node lasttest.mjs https://krippe-raum.….workers.dev [--raeume 24] [--spieler 25] [--fragen 25]
 *                    [--tempo schnell|echt] [--rangliste]
 *
 * --tempo schnell (Standard): Fragen im Sekundentakt – mehr Last pro Sekunde als im echten Spiel.
 * --tempo echt: Antwortzeiten und Auflösung wie im echten Spiel (eine Runde ≈ 10 Minuten).
 * --rangliste: am Ende trägt jeder Raum ein Ergebnis als Klasse „test-01“, „test-02“ … ein
 *              (danach unter /rangliste/verwalten wieder löschen!).
 */
const args = process.argv.slice(2);
const opt = (name, std) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : std;
};
const BASIS = (args.find((a) => /^https?:|^wss?:/.test(a)) ?? '').replace(/\/+$/, '');
if (!BASIS) {
  console.error('Bitte die Server-Adresse angeben, z. B. node lasttest.mjs https://krippe-raum.deinname.workers.dev');
  process.exit(1);
}
const WS = BASIS.replace(/^http/, 'ws');
const RAEUME = Number(opt('raeume', 24));
const SPIELER = Number(opt('spieler', 25));
const FRAGEN = Number(opt('fragen', 25));
const ECHT = opt('tempo', 'schnell') === 'echt';
const RANGLISTE = args.includes('--rangliste');

const T = ECHT
  ? { antwortMin: 2000, antwortMax: 19000, frageMs: 20000, aufloesungMs: 10000 }
  : { antwortMin: 200, antwortMax: 2500, frageMs: 3000, aufloesungMs: 1000 };

const BUCHST = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const zufall = (n) => Array.from({ length: n }, () => BUCHST[Math.floor(Math.random() * BUCHST.length)]).join('');
const hex = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Messwerte ──
const m = {
  verbunden: 0,
  verbindungFehler: 0,
  verbindungMs: [],
  frageMs: [],
  aufloesungMs: [],
  antwortRttMs: [],
  willkommenMs: [],
  fehlendeFragen: 0,
  fehlendeAufloesungen: 0,
  fehlendeBestaetigungen: 0,
  fehlendeEnden: 0,
  unerwartetZu: {},
  ranglisteOk: 0,
  ranglisteFehler: 0,
  ranglisteMs: [],
};
let offen = 0;
let maxOffen = 0;
let ende = false;

function verbinden(url) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const ws = new WebSocket(url);
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('Zeitüberschreitung'));
    }, 15000);
    ws.addEventListener('open', () => {
      clearTimeout(timer);
      m.verbunden++;
      m.verbindungMs.push(Date.now() - start);
      offen++;
      maxOffen = Math.max(maxOffen, offen);
      ws.addEventListener('close', (e) => {
        offen--;
        if (!ende) m.unerwartetZu[e.code] = (m.unerwartetZu[e.code] ?? 0) + 1;
      });
      // wie im Spiel: alle 20 Sekunden ein Ping
      const ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 20000);
      ws.addEventListener('close', () => clearInterval(ping));
      resolve(ws);
    });
    ws.addEventListener('error', () => {
      clearTimeout(timer);
      reject(new Error('Verbindungsfehler'));
    });
  });
}

const FRAGE_TEXT = 'Wo wurde „Stille Nacht, heilige Nacht“ 1818 zum ersten Mal gesungen?';
const ANTWORTEN = ['In Oberndorf bei Salzburg', 'In München', 'In Leipzig', 'In Wien'];
const ERKLAERUNG =
  'An Heiligabend 1818 sangen Hilfspfarrer Joseph Mohr und Lehrer Franz Xaver Gruber das Lied zum ersten Mal in der Kirche St. Nikola.';

async function raum(nr) {
  const code = zufall(4);
  const host = await verbinden(`${WS}/raum/${code}?rolle=host&schluessel=${hex(32)}`);
  const anHost = [];
  host.addEventListener('message', (e) => {
    if (e.data === 'pong') return;
    anHost.push(JSON.parse(e.data));
    verarbeiten();
  });
  const hostSenden = (o) => host.readyState === 1 && host.send(JSON.stringify(o));

  // Host-Logik: auf Beitritte und Antworten reagieren
  const beigetreten = new Set();
  let runde = -1;
  const antworten = new Map();
  function verarbeiten() {
    while (anHost.length) {
      const msg = anHost.shift();
      if (msg.t === 'hallo') {
        beigetreten.add(msg.id);
        hostSenden({
          z: 'p',
          id: msg.id,
          m: { t: 'willkommen', figur: { art: 'hirte', nr: 7, farbe: '#f6d68a' }, feld: 0, kannWuerfeln: true, zustand: { t: 'lobby' }, meineAntwort: null, gesendet: Date.now() },
        });
      } else if (msg.t === 'antwort' && msg.runde === runde && !antworten.has(msg.id)) {
        antworten.set(msg.id, msg.index);
        hostSenden({ z: 'p', id: msg.id, m: { t: 'gespeichert', runde, index: msg.index } });
      }
    }
  }

  // Handys treten über ein paar Sekunden verteilt bei
  const handys = [];
  await Promise.all(
    Array.from({ length: SPIELER }, async (_, i) => {
      await warte(Math.random() * (ECHT ? 20000 : 4000));
      const id = `last-${nr}-${i}-${hex(6)}`;
      let ws;
      try {
        ws = await verbinden(`${WS}/raum/${code}?rolle=spieler&id=${id}`);
      } catch {
        m.verbindungFehler++;
        return;
      }
      const h = { id, ws, fragen: new Set(), aufloesungen: new Set(), bestaetigt: new Set(), gesendet: new Map(), ende: false, hallo: Date.now() };
      ws.addEventListener('message', (e) => {
        if (e.data === 'pong') return;
        const { m: msg } = JSON.parse(e.data);
        const jetzt = Date.now();
        if (msg.t === 'willkommen') m.willkommenMs.push(jetzt - h.hallo);
        else if (msg.t === 'frage') {
          h.fragen.add(msg.runde);
          m.frageMs.push(jetzt - msg.gesendet);
          // antworten wie ein Mensch: nach ein paar Sekunden (manche gar nicht)
          if (Math.random() < 0.95) {
            setTimeout(() => {
              if (ws.readyState !== 1) return;
              h.gesendet.set(msg.runde, Date.now());
              ws.send(JSON.stringify({ t: 'antwort', id, token: 'x', runde: msg.runde, index: Math.floor(Math.random() * 4) }));
            }, T.antwortMin + Math.random() * (T.antwortMax - T.antwortMin));
          }
        } else if (msg.t === 'gespeichert') {
          h.bestaetigt.add(msg.runde);
          const t0 = h.gesendet.get(msg.runde);
          if (t0) m.antwortRttMs.push(jetzt - t0);
        } else if (msg.t === 'aufloesung') {
          h.aufloesungen.add(msg.runde);
          m.aufloesungMs.push(jetzt - msg.gesendet);
        } else if (msg.t === 'ende') h.ende = true;
      });
      h.hallo = Date.now();
      ws.send(JSON.stringify({ t: 'hallo', id, token: 'x' }));
      handys.push(h);
    }),
  );
  await warte(ECHT ? 5000 : 1500);

  // Spiel
  for (let r = 0; r < FRAGEN; r++) {
    runde = r;
    antworten.clear();
    hostSenden({ z: 'a', m: { t: 'frage', runde: r, nr: r + 1, gesamt: FRAGEN, frage: FRAGE_TEXT, antworten: ANTWORTEN, restMs: T.frageMs, gesendet: Date.now() } });
    const start = Date.now();
    while (Date.now() - start < T.frageMs + 500 && antworten.size < handys.length * 0.95) await warte(100);
    await warte(ECHT ? 800 : 200);
    const zuege = {};
    const plaetze = {};
    handys.forEach((h, i) => {
      zuege[h.id] = { s: 2, n: 4 + (i % 9), e: i % 5 === 0 ? 'engel' : null, r: true, b: false, a: true };
      plaetze[h.id] = i + 1;
    });
    hostSenden({
      z: 'a',
      m: { t: 'aufloesung', runde: r, richtig: 0, richtigText: ANTWORTEN[0], stelle: 'Weihnachtslieder', erklaerung: ERKLAERUNG, zuege, plaetze, anzahl: handys.length, letzteFrage: r === FRAGEN - 1, gesendet: Date.now() },
    });
    await warte(T.aufloesungMs);
  }
  const felder = {};
  const plaetze = {};
  handys.forEach((h, i) => {
    felder[h.id] = 30 - (i % 10);
    plaetze[h.id] = i + 1;
  });
  hostSenden({ z: 'a', m: { t: 'ende', plaetze, felder, anzahl: handys.length } });

  if (RANGLISTE) {
    const t0 = Date.now();
    try {
      const res = await fetch(`${BASIS.replace(/^ws/, 'http')}/rangliste`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ klasse: `test-${String(nr + 1).padStart(2, '0')}`, quote: 40 + Math.floor(Math.random() * 55), figuren: Math.min(35, handys.length), fragen: FRAGEN }),
      });
      if (res.ok) m.ranglisteOk++;
      else m.ranglisteFehler++;
    } catch {
      m.ranglisteFehler++;
    }
    m.ranglisteMs.push(Date.now() - t0);
  }
  await warte(2000);

  for (const h of handys) {
    for (let r = 0; r < FRAGEN; r++) {
      if (!h.fragen.has(r)) m.fehlendeFragen++;
      if (!h.aufloesungen.has(r)) m.fehlendeAufloesungen++;
      if (h.gesendet.has(r) && !h.bestaetigt.has(r)) m.fehlendeBestaetigungen++;
    }
    if (!h.ende) m.fehlendeEnden++;
  }
  return { handys, host, code };
}

function stat(name, arr) {
  if (!arr.length) return `${name}: –`;
  const s = [...arr].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return `${name.padEnd(28)} Median ${String(q(0.5)).padStart(5)} ms · 95 % ${String(q(0.95)).padStart(5)} ms · 99 % ${String(q(0.99)).padStart(5)} ms · max ${String(s[s.length - 1]).padStart(5)} ms  (${s.length} Messungen)`;
}

const t0 = Date.now();
console.log(`Lasttest: ${RAEUME} Räume × (1 Spielleitung + ${SPIELER} Handys) = ${RAEUME * (SPIELER + 1)} Verbindungen, ${FRAGEN} Fragen, Tempo ${ECHT ? 'echt' : 'schnell'}`);
console.log(`Server: ${BASIS}\n`);
const fortschritt = setInterval(() => process.stdout.write(`\r  ${Math.round((Date.now() - t0) / 1000)} s · offene Verbindungen: ${offen}   `), 1000);

const ergebnisse = await Promise.allSettled(Array.from({ length: RAEUME }, (_, i) => raum(i)));
ende = true;
clearInterval(fortschritt);
for (const e of ergebnisse) {
  if (e.status === 'fulfilled') {
    e.value.handys.forEach((h) => h.ws.close(1000));
    e.value.host.close(1000);
  }
}
const raeumeFehler = ergebnisse.filter((e) => e.status === 'rejected').length;

console.log(`\n\nDauer: ${Math.round((Date.now() - t0) / 1000)} s`);
console.log(`Verbindungen: ${m.verbunden} erfolgreich, ${m.verbindungFehler} fehlgeschlagen, höchstens ${maxOffen} gleichzeitig offen`);
if (raeumeFehler) console.log(`Räume, die gar nicht starten konnten: ${raeumeFehler}`);
console.log(`Unerwartet geschlossen: ${Object.keys(m.unerwartetZu).length ? JSON.stringify(m.unerwartetZu) : 'keine'}`);
console.log('');
console.log(stat('Verbindungsaufbau', m.verbindungMs));
console.log(stat('Beitritt (Hallo → Willkommen)', m.willkommenMs));
console.log(stat('Frage: Host → alle Handys', m.frageMs));
console.log(stat('Antwort → Bestätigung', m.antwortRttMs));
console.log(stat('Auflösung: Host → alle', m.aufloesungMs));
if (RANGLISTE) console.log(stat('Ranglisten-Eintrag', m.ranglisteMs) + `  ok ${m.ranglisteOk}, Fehler ${m.ranglisteFehler}`);
console.log('');
console.log(
  `Verloren: ${m.fehlendeFragen} Fragen, ${m.fehlendeAufloesungen} Auflösungen, ${m.fehlendeBestaetigungen} Bestätigungen, ${m.fehlendeEnden} Spielenden`,
);
process.exit(0);
