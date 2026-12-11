import type { AnAlle, AnHost, AnSpieler, VerbindungsStatus } from './protocol';
import { cloudflareTransport } from './cloudflareTransport';
import { lokalTransport } from './lokalTransport';
import { serverUrl } from '../lib/server';

export interface HostVerbindung {
  anAlle(msg: AnAlle): void;
  anSpieler(id: string, msg: AnSpieler): void;
  schliessen(): void;
}

export interface SpielerVerbindung {
  anHost(msg: AnHost): void;
  schliessen(): void;
}

export interface Transport {
  modus: 'cloudflare' | 'lokal';
  hostOeffnen(
    code: string,
    onMsg: (msg: AnHost) => void,
    onStatus: (s: VerbindungsStatus) => void,
  ): HostVerbindung;
  spielerOeffnen(
    code: string,
    id: string,
    onAlle: (msg: AnAlle) => void,
    onPersoenlich: (msg: AnSpieler) => void,
    onStatus: (s: VerbindungsStatus) => void,
  ): SpielerVerbindung;
}

let instanz: Transport | null = null;

/**
 * Eigener Raum-Server auf Cloudflare, wenn VITE_CLOUDFLARE_URL gesetzt ist –
 * sonst (oder mit `?lokal` in der Adresse) lokaler Testmodus: nur Tabs im selben Browser.
 */
export function getTransport(): Transport {
  if (instanz) return instanz;
  const lokalErzwungen = new URLSearchParams(window.location.search).has('lokal');
  const url = serverUrl();
  instanz = url && !lokalErzwungen ? cloudflareTransport(url) : lokalTransport();
  return instanz;
}
