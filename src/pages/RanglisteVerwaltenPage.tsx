import { useState } from 'react';
import { passwortPruefen, ranglisteLaden, ranglisteLoeschen, type RanglistenZeile } from '../lib/klassenwertung';
import { navigate } from '../router';

/** Für die SMV: einzelne Klassen oder die ganze Rangliste löschen (z. B. nach Testspielen). */
export default function RanglisteVerwaltenPage() {
  const [passwort, setPasswort] = useState('');
  const [angemeldet, setAngemeldet] = useState(false);
  const [zeilen, setZeilen] = useState<RanglistenZeile[]>([]);
  const [meldung, setMeldung] = useState<{ text: string; fehler?: boolean } | null>(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);

  const neuLaden = async () => {
    try {
      setZeilen((await ranglisteLaden()) ?? []);
    } catch {
      setMeldung({ text: 'Die Rangliste konnte nicht geladen werden.', fehler: true });
    }
  };

  const anmelden = async () => {
    setBeschaeftigt(true);
    const a = await passwortPruefen(passwort);
    setBeschaeftigt(false);
    if (!a.ok) return setMeldung({ text: a.fehler, fehler: true });
    setMeldung(null);
    setAngemeldet(true);
    void neuLaden();
  };

  const loeschen = async (klasse?: string) => {
    const frage = klasse
      ? `Alle Ergebnisse der Klasse „${klasse}“ löschen? Das lässt sich nicht rückgängig machen.`
      : 'Wirklich die GANZE Rangliste löschen? Das lässt sich nicht rückgängig machen.';
    if (!window.confirm(frage)) return;
    setBeschaeftigt(true);
    const a = await ranglisteLoeschen(passwort, klasse);
    setBeschaeftigt(false);
    if (!a.ok) return setMeldung({ text: a.fehler, fehler: true });
    setMeldung({ text: `${a.geloescht ?? 0} ${a.geloescht === 1 ? 'Eintrag' : 'Einträge'} gelöscht.` });
    void neuLaden();
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-8 px-4 py-10">
      <header className="text-center">
        <p className="text-sm uppercase tracking-[0.3em] text-gold-300">Der Weg zur Krippe</p>
        <h1 className="mt-2 text-4xl font-bold text-gold-200">Rangliste verwalten</h1>
      </header>

      {!angemeldet ? (
        <form
          className="card flex flex-col gap-4 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void anmelden();
          }}
        >
          <label className="flex flex-col gap-2 text-lg">
            <span>Passwort</span>
            <input
              type="password"
              value={passwort}
              onChange={(e) => setPasswort(e.target.value)}
              autoComplete="current-password"
              className="rounded-xl border border-white/20 bg-nacht-900 px-4 py-3 text-xl text-white outline-none focus:border-gold-300"
            />
          </label>
          <button type="submit" className="btn-gold" disabled={beschaeftigt || !passwort}>
            Anmelden
          </button>
        </form>
      ) : (
        <section className="card flex flex-col gap-4 p-6">
          {zeilen.length === 0 ? (
            <p className="text-center text-lg">Die Rangliste ist leer.</p>
          ) : (
            <ul className="divide-y divide-white/10">
              {zeilen.map((z) => (
                <li key={z.klasse} className="flex items-center gap-4 py-3">
                  <span className="flex-1 text-xl font-semibold">{z.klasse}</span>
                  <span className="text-white/75">
                    {z.besteQuote} % · {z.spiele} {z.spiele === 1 ? 'Spiel' : 'Spiele'}
                  </span>
                  <button className="btn-ghost px-4 py-2 text-base" disabled={beschaeftigt} onClick={() => void loeschen(z.klasse)}>
                    Löschen
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            className="rounded-xl border-2 border-falsch/60 px-5 py-3 text-lg font-semibold text-falsch hover:bg-falsch/10 disabled:opacity-50"
            disabled={beschaeftigt || zeilen.length === 0}
            onClick={() => void loeschen()}
          >
            Ganze Rangliste löschen
          </button>
        </section>
      )}

      {meldung && <p className={`text-center text-lg ${meldung.fehler ? 'text-falsch' : 'text-richtig'}`}>{meldung.text}</p>}

      <button className="btn-ghost self-center" onClick={() => navigate('/rangliste')}>
        Zur Rangliste
      </button>
    </main>
  );
}
