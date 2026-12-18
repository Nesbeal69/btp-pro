// Hero : accroche, 2 CTA, 3 cartes d'aperçu (maquettes en code, données fictives) et capture cliquable.
import { useEffect, useRef, useState } from 'react';
import { BellRing, CalendarDays, Clock3, HardHat, Maximize2, Moon, PackageCheck, X } from 'lucide-react';
import { CtaArrow } from './ui';
import { CONTACT_EMAIL, buttonPrimary, buttonSecondary, container, stagger } from './theme';

function CardShell({ icon: Icon, title, text, children, index }) {
  return (
    <div data-reveal style={stagger(index)} className="h-full">
      <article className="vitrine-lift flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-steel-soft text-brand"><Icon size={18} aria-hidden="true" /></span>
          <h3 className="text-sm font-black text-slate-900">{title}</h3>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-600">{text}</p>
        {/* Maquette illustrative : remplaçable par une vraie capture (img dans public/, anonymisée). */}
        <div className="mt-4 flex-1 rounded-xl border border-slate-100 bg-slate-50/80 p-3" aria-hidden="true">{children}</div>
      </article>
    </div>
  );
}

function PlanningMock({ t }) {
  const rows = [
    ['7:30', 'mockTask1', 'mockTask1Team', 'bg-brand'],
    ['13:30', 'mockTask2', 'mockTask2Team', 'bg-steel'],
    ['16:00', 'mockTask3', 'mockTask3Team', 'bg-slate-400'],
  ];
  return (
    <>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{t('landing.mockPlanningDay')}</p>
      <ul className="mt-2 space-y-1.5">
        {rows.map(([time, task, team, tone]) => (
          <li key={task} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 ring-1 ring-slate-100">
            <span className={`h-6 w-1 shrink-0 rounded-full ${tone}`} />
            <span className="w-9 shrink-0 text-[10px] font-bold tabular-nums text-slate-500">{time}</span>
            <span className="min-w-0">
              <span className="block truncate text-[11px] font-bold text-slate-800">{t(`landing.${task}`)}</span>
              <span className="block truncate text-[10px] text-slate-500">{t(`landing.${team}`)}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function MaterialsMock({ t }) {
  const rows = [
    ['mockRequest1', 'mockUrgent', 'bg-amber-50 text-amber-800 ring-amber-200'],
    ['mockRequest2', 'mockReceived', 'bg-emerald-50 text-emerald-800 ring-emerald-200'],
    ['mockReserve', 'mockAssigned', 'bg-steel-soft text-brand ring-steel/30'],
  ];
  return (
    <ul className="space-y-1.5">
      {rows.map(([label, status, tone]) => (
        <li key={label} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 ring-1 ring-slate-100">
          <span className="min-w-0 truncate text-[11px] font-semibold text-slate-800">{t(`landing.${label}`)}</span>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${tone}`}>{t(`landing.${status}`)}</span>
        </li>
      ))}
    </ul>
  );
}

function NotifMock({ t }) {
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2 rounded-lg bg-white p-2.5 ring-1 ring-slate-100">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand text-white"><BellRing size={13} /></span>
        <span className="min-w-0">
          <span className="block text-[11px] font-bold text-slate-800">{t('landing.mockNotif')}</span>
          <span className="block text-[10px] leading-4 text-slate-500">{t('landing.mockNotifText')}</span>
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-lg bg-white p-2.5 ring-1 ring-slate-100">
        <span className="flex min-w-0 items-center gap-2">
          <Moon size={14} className="shrink-0 text-steel" />
          <span className="min-w-0">
            <span className="block text-[11px] font-bold text-slate-800">{t('landing.mockRestMode')}</span>
            <span className="block text-[10px] leading-4 text-slate-500">{t('landing.mockRestModeText')}</span>
          </span>
        </span>
        <span className="relative h-5 w-9 shrink-0 rounded-full bg-brand"><span className="absolute right-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow" /></span>
      </div>
    </div>
  );
}

// Capture réelle du tableau de bord, agrandie dans une fenêtre au clic. Pas de faux lecteur vidéo :
// pour une vraie démo, remplacer l'image agrandie par une <video> (fichier dans public/).
function DemoPreview({ t }) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = event => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    const trigger = triggerRef.current;
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
      trigger?.focus();
    };
  }, [open]);

  return (
    <>
      <div data-reveal className="mx-auto mt-10 max-w-4xl">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('landing.demoOpen')}
          className="group relative block w-full overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 text-left shadow-xl shadow-brand/10 transition hover:border-steel/40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-steel/30"
        >
          {/* Capture anonymisée : la remplacer par une nouvelle image dans public/ (même ratio conseillé). */}
          <img src="/vitrine-dashboard.webp" alt={t('landing.previewAlt')} width="1600" height="705" decoding="async" loading="lazy" className="block h-auto w-full rounded-xl" />
          <span className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-brand shadow-md ring-1 ring-slate-200 transition group-hover:bg-white">
            <Maximize2 size={13} aria-hidden="true" /> {t('landing.demoTitle')}
          </span>
        </button>
        <p className="mt-3 text-center text-xs text-slate-500">{t('landing.demoText')}</p>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t('landing.demoTitle')}
          onClick={() => setOpen(false)}
        >
          <figure className="relative w-full max-w-6xl" onClick={event => event.stopPropagation()}>
            <button
              ref={closeRef}
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t('landing.demoClose')}
              className="absolute -top-12 right-0 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-800 shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-steel/40"
            >
              <X size={18} />
            </button>
            <img src="/vitrine-dashboard.webp" alt={t('landing.previewAlt')} width="1600" height="705" className="block h-auto max-h-[85vh] w-full rounded-xl object-contain shadow-2xl" />
          </figure>
        </div>
      )}
    </>
  );
}

export default function Hero({ t, onCreate, onJoin }) {
  const cards = [
    { icon: CalendarDays, title: 'cardPlanningTitle', text: 'cardPlanningText', Mock: PlanningMock },
    { icon: PackageCheck, title: 'cardMaterialsTitle', text: 'cardMaterialsText', Mock: MaterialsMock },
    { icon: Clock3, title: 'cardNotifTitle', text: 'cardNotifText', Mock: NotifMock },
  ];

  return (
    <section id="accueil" className="relative isolate scroll-mt-20 overflow-hidden bg-white pb-16 pt-12 sm:pb-20 sm:pt-16">
      <div className="absolute inset-x-0 top-0 -z-10 h-[38rem] bg-[radial-gradient(ellipse_at_top,rgb(224_236_247/0.9),transparent_65%)]" aria-hidden="true" />

      <div className={container}>
        <div className="mx-auto max-w-3xl text-center">
          <p data-reveal className="inline-flex items-center gap-2 rounded-full border border-steel/25 bg-white/80 px-3 py-1.5 text-xs font-semibold text-brand shadow-sm">
            <HardHat size={14} className="text-steel" aria-hidden="true" /> {t('landing.heroBadge')}
          </p>
          <h1 data-reveal className="mt-6 text-4xl font-black leading-[1.08] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            {t('landing.heroTitle')}
            <span className="block text-brand">{t('landing.heroTitleAccent')}</span>
          </h1>
          <p data-reveal className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">{t('landing.heroText')}</p>

          <div data-reveal className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {/* Création d'un espace : même parcours que l'inscription (/login, type « create »). */}
            <button type="button" onClick={onCreate} className={`${buttonPrimary} w-full sm:w-auto`}>
              {t('landing.heroCta')} <CtaArrow />
            </button>
            <a href={`mailto:${CONTACT_EMAIL}`} className={`${buttonSecondary} w-full sm:w-auto`}>
              {t('landing.heroFounder')}
            </a>
          </div>
          <p data-reveal className="mt-4 text-xs text-slate-500">{t('landing.heroFreeNote')}</p>
          <p data-reveal className="mt-2 text-xs text-slate-500">
            {t('landing.existingCode')}{' '}
            <button type="button" onClick={onJoin} className="font-semibold text-brand underline underline-offset-4 hover:text-brand-hover">
              {t('landing.requestAccess')}
            </button>
          </p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {cards.map(({ icon, title, text, Mock }, index) => (
            <CardShell key={title} index={index} icon={icon} title={t(`landing.${title}`)} text={t(`landing.${text}`)}>
              <Mock t={t} />
            </CardShell>
          ))}
        </div>
        <p className="mt-3 text-center text-[11px] text-slate-400">{t('landing.exampleData')}</p>

        <DemoPreview t={t} />
      </div>
    </section>
  );
}
