/**
 * Schulrangliste: ein einziges Durable Object mit SQLite-Speicher (im kostenlosen Tarif enthalten).
 *
 *   GET  /rangliste                 → bestes Ergebnis jeder Klasse der letzten 120 Tage
 *   POST /rangliste                 → {klasse, quote, figuren, fragen} eintragen
 *   POST /rangliste/pruefen         → {passwort} prüfen (für die Verwalten-Seite)
 *   POST /rangliste/loeschen        → {passwort, klasse?} eine Klasse oder alles löschen
 *
 * Das Passwort für das Löschen ist ein Cloudflare-Secret (RANGLISTE_PASSWORT) und steht nirgends
 * im Code. Ohne gesetztes Secret ist Löschen abgeschaltet.
 */
import { DurableObject } from 'cloudflare:workers';

const TAG_MS = 24 * 60 * 60 * 1000;
const ANZEIGE_TAGE = 120;
const AUFBEWAHREN_TAGE = 365;
/** Schutz vor Missbrauch. Alle Smartboards einer Schule teilen sich oft eine IP-Adresse. */
const MAX_EINTRAEGE_PRO_TAG = 500;
const MAX_EINTRAEGE_PRO_IP_UND_STUNDE = 100;
const MAX_FEHLVERSUCHE_PRO_STUNDE = 10;

const KLASSE_RE = /^[\p{L}\p{N}._\-/]{1,12}$/u;

export interface Eintrag {
  klasse: string;
  quote: number;
  figuren: number;
  fragen: number;
}

export interface Zeile {
  klasse: string;
  besteQuote: number;
  spiele: number;
}

export type EintragAntwort = { ok: true } | { ok: false; status: 400 | 429; fehler: string };
export type PasswortAntwort = { ok: true; geloescht?: number } | { ok: false; status: 401 | 403 | 429; fehler: string };

/** „ 9 B “ → „9b“ (gleiche Regel wie im Spiel). */
export function klasseNormalisieren(k: string): string {
  return k.trim().replace(/\s+/g, '').toLowerCase().slice(0, 12);
}

function ganzzahl(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

/** Prüft und bereinigt einen Eintrag aus dem Browser. */
export function eintragPruefen(roh: unknown): Eintrag | null {
  if (!roh || typeof roh !== 'object') return null;
  const r = roh as Record<string, unknown>;
  const klasse = typeof r.klasse === 'string' ? klasseNormalisieren(r.klasse) : '';
  const quote = ganzzahl(r.quote, 0, 100);
  const figuren = ganzzahl(r.figuren, 1, 35);
  const fragen = ganzzahl(r.fragen, 1, 50);
  if (!KLASSE_RE.test(klasse) || quote === null || figuren === null || fragen === null) return null;
  return { klasse, quote, figuren, fragen };
}

async function gleich(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  return crypto.subtle.timingSafeEqual(ha, hb);
}

export class Rangliste extends DurableObject<{ RANGLISTE_PASSWORT?: string }> {
  constructor(ctx: DurableObjectState, env: { RANGLISTE_PASSWORT?: string }) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS ergebnis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      erstellt INTEGER NOT NULL,
      klasse TEXT NOT NULL,
      quote INTEGER NOT NULL,
      figuren INTEGER NOT NULL,
      fragen INTEGER NOT NULL,
      ip TEXT NOT NULL DEFAULT ''
    )`);
    sql.exec('CREATE INDEX IF NOT EXISTS ergebnis_erstellt ON ergebnis (erstellt)');
    sql.exec('CREATE TABLE IF NOT EXISTS fehlversuch (zeit INTEGER NOT NULL)');
  }

  eintragen(e: Eintrag, ip: string): EintragAntwort {
    const sql = this.ctx.storage.sql;
    const jetzt = Date.now();
    const heute = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM ergebnis WHERE erstellt > ?', jetzt - TAG_MS).one().n;
    if (heute >= MAX_EINTRAEGE_PRO_TAG) return { ok: false, status: 429, fehler: 'Heute wurden schon sehr viele Ergebnisse eingetragen.' };
    const vonIp = sql
      .exec<{ n: number }>('SELECT COUNT(*) AS n FROM ergebnis WHERE ip = ? AND erstellt > ?', ip, jetzt - TAG_MS / 24)
      .one().n;
    if (vonIp >= MAX_EINTRAEGE_PRO_IP_UND_STUNDE) return { ok: false, status: 429, fehler: 'Zu viele Einträge in kurzer Zeit.' };

    sql.exec(
      'INSERT INTO ergebnis (erstellt, klasse, quote, figuren, fragen, ip) VALUES (?, ?, ?, ?, ?, ?)',
      jetzt,
      e.klasse,
      e.quote,
      e.figuren,
      e.fragen,
      ip,
    );
    // IP-Kennung (gehasht) nur für die Missbrauchsbremse: nach einem Tag leeren, alte Einträge nach einem Jahr löschen.
    sql.exec("UPDATE ergebnis SET ip = '' WHERE ip != '' AND erstellt < ?", jetzt - TAG_MS);
    sql.exec('DELETE FROM ergebnis WHERE erstellt < ?', jetzt - AUFBEWAHREN_TAGE * TAG_MS);
    return { ok: true };
  }

  laden(): Zeile[] {
    return this.ctx.storage.sql
      .exec<{ klasse: string; besteQuote: number; spiele: number }>(
        `SELECT klasse, MAX(quote) AS besteQuote, COUNT(*) AS spiele
         FROM ergebnis WHERE erstellt >= ? GROUP BY klasse ORDER BY besteQuote DESC, klasse ASC LIMIT 500`,
        Date.now() - ANZEIGE_TAGE * TAG_MS,
      )
      .toArray();
  }

  private async passwortPruefen(passwort: unknown): Promise<PasswortAntwort> {
    const richtig = this.env.RANGLISTE_PASSWORT;
    if (!richtig) return { ok: false, status: 403, fehler: 'Löschen ist nicht eingerichtet (Passwort fehlt, siehe README).' };
    const sql = this.ctx.storage.sql;
    const jetzt = Date.now();
    sql.exec('DELETE FROM fehlversuch WHERE zeit < ?', jetzt - TAG_MS / 24);
    const fehl = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM fehlversuch').one().n;
    if (fehl >= MAX_FEHLVERSUCHE_PRO_STUNDE) return { ok: false, status: 429, fehler: 'Zu viele falsche Versuche – bitte in einer Stunde noch einmal.' };
    if (typeof passwort !== 'string' || !(await gleich(passwort, richtig))) {
      sql.exec('INSERT INTO fehlversuch (zeit) VALUES (?)', jetzt);
      return { ok: false, status: 401, fehler: 'Falsches Passwort.' };
    }
    return { ok: true };
  }

  async pruefen(passwort: unknown): Promise<PasswortAntwort> {
    return this.passwortPruefen(passwort);
  }

  async loeschen(passwort: unknown, klasse: unknown): Promise<PasswortAntwort> {
    const p = await this.passwortPruefen(passwort);
    if (!p.ok) return p;
    const sql = this.ctx.storage.sql;
    const cursor =
      typeof klasse === 'string' && klasse
        ? sql.exec('DELETE FROM ergebnis WHERE klasse = ?', klasseNormalisieren(klasse))
        : sql.exec('DELETE FROM ergebnis');
    return { ok: true, geloescht: cursor.rowsWritten };
  }
}
