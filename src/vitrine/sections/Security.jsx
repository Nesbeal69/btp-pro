// Sécurité : accès validés, droits par rôle, coordonnées protégées, hébergement en région Paris.
import { KeyRound, Lock, Server, UserCheck } from 'lucide-react';
import { SectionHeading } from './ui';
import { container, stagger } from './theme';

const POINTS = [
  [UserCheck, 'securityPoint1'],
  [KeyRound, 'securityPoint2'],
  [Lock, 'securityPoint3'],
  [Server, 'securityPoint4'],
];

export default function Security({ t }) {
  return (
    <section id="securite" className="scroll-mt-20 border-t border-slate-200 bg-slate-50 py-20 sm:py-24">
      <div className={`${container} grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start`}>
        <SectionHeading eyebrow={t('landing.securityEyebrow')} title={t('landing.securityTitle')} text={t('landing.securityText')} />
        <ul className="grid gap-3 sm:grid-cols-2">
          {POINTS.map(([Icon, key], index) => (
            <li key={key} data-reveal style={stagger(index)} className="rounded-2xl border border-slate-200 bg-white p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-steel-soft text-brand"><Icon size={17} aria-hidden="true" /></span>
              <h3 className="mt-3 text-sm font-black text-slate-900">{t(`landing.${key}`)}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">{t(`landing.${key}Text`)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
