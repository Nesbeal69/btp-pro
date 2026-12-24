import { AlertTriangle, BellRing, CalendarDays, ChevronRight, CircleCheck, PackageCheck } from 'lucide-react';

// Premier plan de l'accueil : téléphone et cartes dessinés en HTML (données d'exemple), donc nets et traduits.
// Mobile : téléphone entier puis cartes empilées. Dès 768 px : les cartes mordent sur les bords du téléphone
// (40 px en haut, 24 px en bas ; 24 px partout de 1024 à 1279 px, où la colonne est étroite). Le bas du téléphone
// se fond dans la page sur tablette ; il est entier dans la colonne de droite dès 1024 px. Ses marges intérieures
// gardent ses textes hors des cartes. L'ensemble est une illustration : rien n'y est cliquable.
const CARD = 'rounded-2xl border border-slate-200/90 bg-white/95 p-4 text-left shadow-[0_18px_40px_rgba(15,23,42,0.10)] backdrop-blur-md md:absolute md:z-20 md:w-56 lg:w-44 lg:p-3 xl:w-56 xl:p-4';
const PHONE_FADE = 'md:[mask-image:linear-gradient(to_bottom,#000_80%,transparent)] lg:[mask-image:none]';

function Phone({ t }) {
  const counters = [
    { icon: PackageCheck, value: 3, label: t('landing.mockMaterials') },
    { icon: AlertTriangle, value: 6, label: t('landing.mockClaims') }
  ];

  return (
    <div className="mx-auto w-64 rounded-[2.5rem] border border-slate-300 bg-slate-950 p-1.5 shadow-[0_20px_50px_rgba(15,23,42,0.08)] md:w-72 lg:w-60 xl:w-72">
      <div className="rounded-[2.1rem] bg-slate-50 px-3 pb-6 pt-2.5 text-left md:min-h-[27rem] md:px-6 lg:h-[25rem] lg:min-h-0 lg:px-3 xl:px-6">
        <div className="mx-auto h-5 w-20 rounded-full bg-slate-950" />
        <p className="mt-3 text-sm font-black tracking-tight text-blue-950">BÂTIR+ <span className="font-light text-blue-600">PRO</span></p>

        <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <p className="text-sm font-bold text-slate-950">{t('landing.mockPlanning')}</p>
            <span className="rounded-full bg-blue-700 px-2 py-0.5 text-xs font-semibold text-white">{t('landing.mockToday')}</span>
          </div>
          <p className="mt-2.5 text-xs font-bold text-slate-800">{t('landing.mockTaskPlace')}</p>
          <p className="mt-0.5 text-xs leading-5 text-slate-600">{t('landing.mockTask')}</p>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          {counters.map(({ icon: Icon, value, label }) => (
            <div key={label} className="rounded-2xl border border-slate-200/80 bg-white p-3 lg:p-2.5 xl:p-3">
              <Icon size={16} className="text-blue-700" />
              <p className="mt-1.5 text-2xl font-black leading-none tabular-nums text-slate-950">{value}</p>
              <p className="mt-1.5 text-xs leading-4 text-slate-600">{label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function HeroShowcase({ t }) {
  return (
    <div
      role="img"
      aria-label={t('landing.heroVisualAlt')}
      className="relative mx-auto grid w-full max-w-sm select-none gap-3 md:block md:h-[26rem] md:max-w-4xl"
    >
      <div className={`mb-3 md:mb-0 md:h-[24.5rem] md:overflow-hidden lg:h-auto lg:overflow-visible ${PHONE_FADE}`}>
        <Phone t={t} />
      </div>

      <div className={`${CARD} flex items-start gap-3 md:right-[calc(50%+6.5rem)] lg:right-[calc(50%+6rem)] lg:flex-col lg:gap-2 xl:right-[calc(50%+6.5rem)] xl:flex-row xl:gap-3 md:top-14 md:translate-y-4`}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white"><BellRing size={17} /></span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-950">{t('landing.mockNotif')}</p>
          <p className="mt-0.5 text-xs leading-5 text-slate-600">{t('landing.mockNotifText')}</p>
        </div>
      </div>

      <div className={`${CARD} md:bottom-6 lg:bottom-0 xl:bottom-6 md:right-[calc(50%+7.5rem)] lg:right-[calc(50%+6rem)] xl:right-[calc(50%+7.5rem)] md:-translate-y-2`}>
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-bold text-slate-950"><CalendarDays size={16} className="shrink-0 text-blue-700" /> {t('landing.mockPlanning')}</p>
          <span className="text-xs font-semibold tabular-nums text-slate-600">68&nbsp;%</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full w-[68%] rounded-full bg-blue-700" /></div>
        <p className="mt-3 text-xs font-semibold text-slate-700">{t('landing.mockTaskPlace')}</p>
        <span className="mt-3 block rounded-xl border border-blue-200 px-3 py-2 text-center text-xs font-bold text-blue-700">{t('landing.mockOpenPlanning')}</span>
      </div>

      <div className={`${CARD} md:left-[calc(50%+6.5rem)] lg:left-[calc(50%+6rem)] xl:left-[calc(50%+6.5rem)] md:top-14 md:translate-y-6`}>
        <p className="text-sm font-bold text-slate-950">{t('landing.mockMaterials')}</p>
        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800"><PackageCheck size={14} /> {t('landing.mockMaterialsCount')}</span>
        <p className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-sm font-bold text-slate-950">
          {t('landing.mockClaims')}
          <span className="flex shrink-0 items-center gap-1 text-amber-700"><AlertTriangle size={16} /><ChevronRight size={16} className="text-slate-500" /></span>
        </p>
      </div>

      <div className={`${CARD} flex items-center gap-2.5 md:bottom-10 md:left-[calc(50%+7.5rem)] lg:left-[calc(50%+6rem)] xl:left-[calc(50%+7.5rem)] md:-translate-y-4`}>
        <CircleCheck size={18} className="shrink-0 text-blue-700" />
        <p className="text-sm font-bold text-slate-950">{t('landing.mockSigned')}</p>
      </div>
    </div>
  );
}
