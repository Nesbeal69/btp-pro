// Les 8 modules réellement disponibles dans l'application.
import { CalendarDays, Clock3, FileWarning, MessagesSquare, PackageCheck, ShieldCheck, Users, Wrench } from 'lucide-react';
import { SectionHeading } from './ui';
import { container, stagger } from './theme';

const MODULES = [
  [CalendarDays, 'planning'],
  [PackageCheck, 'materials'],
  [FileWarning, 'complaints'],
  [Users, 'workers'],
  [Wrench, 'tools'],
  [Clock3, 'attendance'],
  [ShieldCheck, 'safety'],
  [MessagesSquare, 'chat'],
];

export default function Modules({ t }) {
  return (
    <section id="fonctionnalites" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className={container}>
        <SectionHeading eyebrow={t('landing.modulesEyebrow')} title={t('landing.modulesTitle')} text={t('landing.modulesText')} />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MODULES.map(([Icon, key], index) => (
            <div key={key} data-reveal style={stagger(index % 4)}>
              <article className="vitrine-lift h-full rounded-2xl border border-slate-200 bg-white p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-steel-soft text-brand"><Icon size={19} aria-hidden="true" /></span>
                <h3 className="mt-4 text-sm font-black text-slate-900">{t(`landing.${key}Title`)}</h3>
                <p className="mt-1.5 text-sm leading-6 text-slate-600">{t(`landing.${key}Description`)}</p>
              </article>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
