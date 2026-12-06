import { ArrowRight, ClipboardCheck, FolderOpen, ListChecks, Wrench } from 'lucide-react';

export default function RehabOverview({ onParc, onQuitus, onTs, onOutils }: {
  onParc: () => void;
  onQuitus: () => void;
  onTs: () => void;
  onOutils: () => void;
}) {
  const links = [
    { title: 'Parcourir le parc logements', detail: 'Rechercher un logement, suivre les prestations et accéder à sa fiche.', icon: FolderOpen, color: 'bg-blue-50 text-blue-700', action: onParc },
    { title: 'Gérer & remplir les quitus', detail: 'Consulter les formulaires et recueillir les signatures.', icon: ClipboardCheck, color: 'bg-emerald-50 text-emerald-700', action: onQuitus },
    { title: 'Suivre les TS', detail: 'Retrouver les travaux supplémentaires et leur avancement.', icon: ListChecks, color: 'bg-orange-50 text-orange-700', action: onTs },
    { title: 'Outils & imports', detail: 'Importer, générer des logements et préparer les étiquettes QR.', icon: Wrench, color: 'bg-violet-50 text-violet-700', action: onOutils },
  ];
  return <section className="space-y-4">
    <div><h2 className="text-lg font-black text-slate-900">Vue d’ensemble</h2><p className="mt-1 text-sm text-slate-500">Accédez rapidement au suivi de votre chantier.</p></div>
    <div className="grid gap-3 sm:grid-cols-2">
      {links.map(({ title, detail, icon: Icon, color, action }) => <button key={title} type="button" onClick={action} className="group flex min-h-36 items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
        <span className={`rounded-xl p-3 ${color}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">{title}</span><span className="mt-2 block text-sm leading-relaxed text-slate-500">{detail}</span></span>
        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-700" aria-hidden="true" />
      </button>)}
    </div>
  </section>;
}
