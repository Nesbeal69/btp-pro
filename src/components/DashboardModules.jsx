import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

// `narrow` : colonne réduite par le panneau d'activité (ordinateur large) → 2 colonnes jusqu'à 1536px.
// `desktopHidden` : retirée dès 1024px quand la barre latérale donne déjà accès aux modules.
export default function DashboardModules({ title, hint, narrow = false, desktopHidden = false, children }) {
  const [open, setOpen] = useState(false);

  return <>
    <div className="md:hidden">
      <h2>
        <button type="button" aria-expanded={open} aria-controls="dashboard-modules" onClick={() => setOpen((value) => !value)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-xl font-black tracking-tight text-slate-950">
          {title}
          <ChevronDown aria-hidden="true" className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      {open && <p className="mt-1 text-xs leading-5 text-slate-500">{hint}</p>}
    </div>
    <div id="dashboard-modules" className={`${open ? 'grid' : 'hidden'} min-w-0 grid-cols-1 gap-4 md:grid md:grid-cols-2 md:gap-6 lg:grid-cols-3 ${narrow ? 'xl:grid-cols-2 2xl:grid-cols-3' : ''} ${desktopHidden ? 'lg:hidden' : ''}`}>
      {children}
    </div>
  </>;
}
