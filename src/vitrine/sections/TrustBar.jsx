// Bandeau de réassurance : uniquement des faits vérifiables (hébergement europe-west9, PWA, 4 langues).
import { Languages, Server, Smartphone, Timer } from 'lucide-react';
import { container } from './theme';

const ITEMS = [
  [Server, 'trust1'],
  [Smartphone, 'trust2'],
  [Timer, 'trust3'],
  [Languages, 'trust4'],
];

export default function TrustBar({ t }) {
  return (
    <section aria-label={t('landing.trustLabel')} className="border-y border-slate-200 bg-slate-50">
      <ul className={`${container} grid grid-cols-2 gap-x-4 gap-y-3 py-5 lg:grid-cols-4`}>
        {ITEMS.map(([Icon, key]) => (
          <li key={key} className="flex items-center justify-center gap-2.5 text-center lg:justify-start lg:text-left">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-steel ring-1 ring-slate-200"><Icon size={16} aria-hidden="true" /></span>
            <span className="text-xs font-bold text-slate-700 sm:text-sm">{t(`landing.${key}`)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
