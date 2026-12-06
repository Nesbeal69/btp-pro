import { AlertTriangle, Building2, Camera, ClipboardCheck } from 'lucide-react';
import { taskComplete, taskProgress } from './housing';
import { hasTaskEvidence } from './quitus';
import type { Logement } from './types';

export default function RehabStatsBar({ logements, onParc, onQuitus, onTs, onPhotos }: { logements: Logement[]; onParc: () => void; onQuitus: () => void; onTs: () => void; onPhotos: () => void }) {
  const taches = logements.flatMap((logement) => logement.taches);
  const avancement = taches.length
    ? Math.min(taches.every(taskComplete) ? 100 : 99, Math.round(taches.reduce((total, tache) => total + taskProgress(tache), 0) / taches.length))
    : 0;
  const quitus = taches.filter((tache) => tache.quitus).length;
  const aleas = taches.filter((tache) => tache.type !== 'standard');
  const photos = taches.filter(hasTaskEvidence).length;
  const stats = [
    { label: 'Total logements', value: logements.length, detail: 'Ouvrir tout le parc', Icon: Building2, color: 'bg-blue-100 text-blue-700', accent: 'border-l-blue-500 bg-blue-50/40', onClick: onParc },
    { label: 'Avancement / Quitus', value: `${avancement} %`, detail: `${quitus} / ${taches.length} signés · À signer`, Icon: ClipboardCheck, color: 'bg-emerald-100 text-emerald-700', accent: 'border-l-emerald-500 bg-emerald-50/40', onClick: onQuitus },
    { label: 'Imprévus & TS', value: aleas.length, detail: `${aleas.filter((tache) => !taskComplete(tache)).length} à terminer · Voir les TS`, Icon: AlertTriangle, color: 'bg-orange-100 text-orange-700', accent: 'border-l-orange-500 bg-orange-50/40', onClick: onTs },
    { label: 'Photos / Preuves', value: photos, detail: `${photos} tâche${photos > 1 ? 's' : ''} avec photo · Voir les logements`, Icon: Camera, color: 'bg-violet-100 text-violet-700', accent: 'border-l-violet-500 bg-violet-50/40', onClick: onPhotos },
  ];

  return (
    <section aria-label="Indicateurs de réhabilitation" className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
      {stats.map(({ label, value, detail, Icon, color, accent, onClick }) => (
        <button type="button" key={label} onClick={onClick} className={`min-w-0 rounded-2xl border border-slate-200 border-l-4 p-3 text-left shadow-sm transition hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 sm:p-4 ${accent}`}>
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-bold leading-4 text-slate-500 sm:text-xs">{label}</p>
            <span className={`rounded-lg p-2 ${color}`}><Icon className="h-4 w-4" aria-hidden="true" /></span>
          </div>
          <p className="mt-1 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">{value}</p>
          <p className="mt-1 text-[11px] text-slate-500">{detail}</p>
        </button>
      ))}
    </section>
  );
}
