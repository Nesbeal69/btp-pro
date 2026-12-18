// Flux terrain en 3 étapes + atouts terrain (notifications, mode repos, langues, installation).
import { BellRing, ClipboardCheck, FileCheck2, Languages, Moon, Smartphone, UserCheck } from 'lucide-react';
import { SectionHeading } from './ui';
import { container, stagger } from './theme';

const STEPS = [
  [Smartphone, 'flowStep1'],
  [UserCheck, 'flowStep2'],
  [FileCheck2, 'flowStep3'],
];

const FIELD = [
  [BellRing, 'notif'],
  [Moon, 'quiet'],
  [Languages, 'lang'],
  [ClipboardCheck, 'install'],
];

export default function FieldFlow({ t }) {
  return (
    <section id="terrain" className="scroll-mt-20 bg-slate-50 py-20 sm:py-24">
      <div className={container}>
        <SectionHeading eyebrow={t('landing.flowEyebrow')} title={t('landing.flowTitle')} text={t('landing.flowText')} centered />

        <ol className="relative mt-12 grid gap-4 md:grid-cols-3">
          <span className="absolute left-[16%] right-[16%] top-9 hidden h-px bg-gradient-to-r from-steel/20 via-steel/60 to-steel/20 md:block" aria-hidden="true" />
          {STEPS.map(([Icon, key], index) => (
            <li key={key} data-reveal style={stagger(index)} className="relative">
              <div className="vitrine-lift h-full rounded-2xl border border-slate-200 bg-white p-6 text-center">
                <span className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white ring-8 ring-slate-50">
                  <Icon size={20} aria-hidden="true" />
                  <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-steel text-[10px] font-black text-white">{index + 1}</span>
                </span>
                <h3 className="mt-5 text-base font-black text-slate-900">{t(`landing.${key}`)}</h3>
                <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-600">{t(`landing.${key}Text`)}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FIELD.map(([Icon, key], index) => (
            <div key={key} data-reveal style={stagger(index)} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-steel-soft text-brand"><Icon size={17} aria-hidden="true" /></span>
              <div>
                <h3 className="text-sm font-black text-slate-900">{t(`landing.${key}Title`)}</h3>
                <p className="mt-1 text-xs leading-5 text-slate-600">{t(`landing.${key}Text`)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
