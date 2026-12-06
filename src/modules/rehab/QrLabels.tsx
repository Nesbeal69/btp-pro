import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, QrCode } from 'lucide-react';
import { logementUrl } from './housing';
import { logementLabel, type Logement } from './types';

interface Props {
  logements: Logement[];
  chantier: string;
  initialLogementId: string | null;
}

export default function QrLabels({ logements, chantier, initialLogementId }: Props) {
  const [batiment, setBatiment] = useState('');
  const [logementId, setLogementId] = useState(initialLogementId ?? '');
  const batiments = [...new Set(logements.map((logement) => logement.batiment))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  const filtres = logements.filter((logement) => (!batiment || logement.batiment === batiment) && (!logementId || logement.id === logementId));
  const parBatiment = filtres.reduce<Record<string, Logement[]>>((acc, logement) => {
    (acc[logement.batiment] ??= []).push(logement);
    return acc;
  }, {});

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div><h2 className="flex items-center gap-2 text-base font-black text-slate-900"><QrCode className="h-5 w-5 text-blue-600" aria-hidden="true" />Étiquettes QR</h2><p className="mt-1 text-xs text-slate-500">Aperçu par bâtiment · {filtres.length} étiquette{filtres.length > 1 ? 's' : ''}</p></div>
        <button type="button" disabled={!filtres.length} onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white disabled:opacity-40"><Printer className="h-4 w-4" aria-hidden="true" />Imprimer les étiquettes</button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 print:hidden">
        <select aria-label="Bâtiment à imprimer" value={batiment} onChange={(event) => { setBatiment(event.target.value); setLogementId(''); }} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700"><option value="">Tous les bâtiments</option>{batiments.map((value) => <option key={value} value={value}>Bâtiment {value}</option>)}</select>
        {logementId && <button type="button" onClick={() => setLogementId('')} className="min-h-11 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50">Afficher tous les logements</button>}
      </div>
      <div className="rehab-print mt-4 space-y-5">
        {!filtres.length && <p className="text-sm text-slate-500">Aucun logement à étiqueter.</p>}
        {Object.entries(parBatiment).map(([bat, items]) => (
          <section key={bat}>
            <h3 className="mb-2 text-sm font-bold text-slate-800">Bâtiment {bat}</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((logement) => (
                <figure key={logement.id} className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-3 text-center">
                  <QRCodeSVG value={logementUrl(logement.id)} size={120} level="M" className="mx-auto max-w-full" aria-label={`QR code du logement ${logement.numero}`} />
                  <figcaption className="mt-2 text-xs leading-relaxed text-slate-600"><strong className="block text-sm text-slate-900">Logement {logement.numero}</strong>{logementLabel(logement)}<span className="block text-slate-500">{chantier}</span></figcaption>
                </figure>
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}
