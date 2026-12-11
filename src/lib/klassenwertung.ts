/** Schulrangliste – gespeichert auf dem eigenen Cloudflare-Server (worker/src/rangliste.ts). */
import { richtigQuote, spielerListe, type GameState } from '../game/engine';
import { serverHttpUrl } from './server';

/** „ 9 B “ → „9b“, damit dieselbe Klasse nicht doppelt auftaucht. */
export function klasseNormalisieren(k: string): string {
  return k.trim().replace(/\s+/g, '').toLowerCase().slice(0, 12);
}

export type EintragErgebnis =
  | { status: 'eingetragen'; quote: number }
  | { status: 'uebersprungen'; grund: string }
  | { status: 'fehler' };

/** Schreibt das Klassenergebnis in die Schulrangliste (nur wenn eine Klasse angegeben ist). */
export async function ergebnisEintragen(s: GameState): Promise<EintragErgebnis> {
  const klasse = klasseNormalisieren(s.klasse);
  if (!klasse) return { status: 'uebersprungen', grund: 'Keine Klasse angegeben.' };
  const basis = serverHttpUrl();
  if (!basis) return { status: 'uebersprungen', grund: 'Im lokalen Testmodus gibt es keine Rangliste.' };
  const echte = spielerListe(s).filter((p) => !p.bot);
  if (echte.length === 0) return { status: 'uebersprungen', grund: 'Im Testmodus mit Bots wird nichts eingetragen.' };
  const fragen = s.rundeNr + 1;
  if (fragen < 3) return { status: 'uebersprungen', grund: 'Zu wenige Fragen gespielt.' };
  const quote = richtigQuote(s);
  const eintrag = { klasse, quote, figuren: Math.min(35, spielerListe(s).length), fragen };

  for (let versuch = 0; versuch < 3; versuch++) {
    try {
      const res = await fetch(`${basis}/rangliste`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(eintrag),
      });
      if (res.ok) return { status: 'eingetragen', quote };
      if (res.status < 500) break; // ungültig oder zu viele – Wiederholen hilft nicht
    } catch {
      /* Netz weg – gleich noch einmal */
    }
    await new Promise((r) => setTimeout(r, 1500 * (versuch + 1)));
  }
  console.warn('Eintrag in die Rangliste fehlgeschlagen');
  return { status: 'fehler' };
}

export interface RanglistenZeile {
  klasse: string;
  besteQuote: number;
  spiele: number;
}

/** Bestes Ergebnis jeder Klasse der letzten 120 Tage (null im lokalen Testmodus). */
export async function ranglisteLaden(): Promise<RanglistenZeile[] | null> {
  const basis = serverHttpUrl();
  if (!basis) return null;
  const res = await fetch(`${basis}/rangliste`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const zeilen = (await res.json()) as RanglistenZeile[];
  return zeilen.sort((a, b) => b.besteQuote - a.besteQuote || a.klasse.localeCompare(b.klasse, 'de', { numeric: true }));
}

export type VerwaltenAntwort = { ok: true; geloescht?: number } | { ok: false; fehler: string };

async function verwalten(pfad: 'pruefen' | 'loeschen', daten: { passwort: string; klasse?: string }): Promise<VerwaltenAntwort> {
  const basis = serverHttpUrl();
  if (!basis) return { ok: false, fehler: 'Im lokalen Testmodus gibt es keine Rangliste.' };
  try {
    const res = await fetch(`${basis}/rangliste/${pfad}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(daten),
    });
    const j = (await res.json().catch(() => ({}))) as { fehler?: string; geloescht?: number };
    return res.ok ? { ok: true, geloescht: j.geloescht } : { ok: false, fehler: j.fehler ?? `Fehler ${res.status}` };
  } catch {
    return { ok: false, fehler: 'Keine Verbindung zum Server.' };
  }
}

export const passwortPruefen = (passwort: string) => verwalten('pruefen', { passwort });
export const ranglisteLoeschen = (passwort: string, klasse?: string) => verwalten('loeschen', { passwort, klasse });
