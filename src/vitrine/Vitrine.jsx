import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  FileWarning,
  Menu,
  PackageCheck,
  ShieldCheck,
  Users,
  Wrench,
  X
} from 'lucide-react';
import PrivacyFooter from '../components/PrivacyFooter';
import { useTranslation } from '../i18n/useTranslation';
import LanguageSelector from '../i18n/LanguageSelector';

const moduleCatalog = [
  {
    icon: CalendarDays,
    titleKey: 'landing.planningTitle',
    descriptionKey: 'landing.planningDescription',
    gainKey: 'landing.planningGain',
    exampleKey: 'landing.planningExample',
    color: 'bg-cyan-50 text-cyan-700'
  },
  {
    icon: PackageCheck,
    titleKey: 'landing.materialsTitle',
    descriptionKey: 'landing.materialsDescription',
    gainKey: 'landing.materialsGain',
    exampleKey: 'landing.materialsExample',
    color: 'bg-amber-50 text-amber-700'
  },
  {
    icon: FileWarning,
    titleKey: 'landing.complaintsTitle',
    descriptionKey: 'landing.complaintsDescription',
    gainKey: 'landing.complaintsGain',
    exampleKey: 'landing.complaintsExample',
    color: 'bg-red-50 text-red-700'
  },
  {
    icon: Users,
    titleKey: 'landing.workersTitle',
    descriptionKey: 'landing.workersDescription',
    gainKey: 'landing.workersGain',
    exampleKey: 'landing.workersExample',
    color: 'bg-emerald-50 text-emerald-700'
  },
  {
    icon: Wrench,
    titleKey: 'landing.toolsTitle',
    descriptionKey: 'landing.toolsDescription',
    gainKey: 'landing.toolsGain',
    exampleKey: 'landing.toolsExample',
    color: 'bg-indigo-50 text-indigo-700'
  },
  {
    icon: Clock3,
    titleKey: 'landing.attendanceTitle',
    descriptionKey: 'landing.attendanceDescription',
    gainKey: 'landing.attendanceGain',
    exampleKey: 'landing.attendanceExample',
    color: 'bg-cyan-50 text-cyan-700'
  }
];

const steps = [
  { number: '01', titleKey: 'landing.step1Title', textKey: 'landing.step1Text' },
  { number: '02', titleKey: 'landing.step2Title', textKey: 'landing.step2Text' },
  { number: '03', titleKey: 'landing.step3Title', textKey: 'landing.step3Text' }
];

const offers = [
  {
    id: 'team',
    nameKey: 'landing.offer1',
    eyebrowKey: 'landing.offer1Eyebrow',
    descriptionKey: 'landing.offer1Description',
    itemKeys: ['landing.offer1Item1', 'landing.offer1Item2', 'landing.offer1Item3'],
    actionKey: 'landing.offer1Action',
    featured: false
  },
  {
    id: 'multi',
    nameKey: 'landing.offer2',
    eyebrowKey: 'landing.offer2Eyebrow',
    descriptionKey: 'landing.offer2Description',
    itemKeys: ['landing.offer2Item1', 'landing.offer2Item2', 'landing.offer2Item3'],
    actionKey: 'landing.offer2Action',
    featured: true
  },
  {
    id: 'custom',
    nameKey: 'landing.offer3',
    eyebrowKey: 'landing.offer3Eyebrow',
    descriptionKey: 'landing.offer3Description',
    itemKeys: ['landing.offer3Item1', 'landing.offer3Item2', 'landing.offer3Item3'],
    actionKey: 'landing.offer3Action',
    featured: false
  }
];

function SectionHeading({ eyebrow, title, text, centered = false }) {
  return (
    <div className={`max-w-3xl ${centered ? 'mx-auto text-center' : ''}`}>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-700">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-base leading-7 text-slate-600">{text}</p>}
    </div>
  );
}

export default function Vitrine({ onOpenAuth }) {
  const { t } = useTranslation();
  const [persona, setPersona] = useState('responsable');
  const [menuOpen, setMenuOpen] = useState(false);
  const modules = moduleCatalog.map(module => ({
    ...module,
    title: t(module.titleKey),
    description: t(module.descriptionKey),
    gain: t(module.gainKey),
    example: t(module.exampleKey),
  }));
  const currentPersona = persona === 'responsable'
    ? {
        label: t('landing.manager'),
        title: t('landing.managerTitle'),
        text: t('landing.managerText'),
        points: [t('landing.managerPoint1'), t('landing.managerPoint2'), t('landing.managerPoint3')],
      }
    : {
        label: t('landing.worker'),
        title: t('landing.workerTitle'),
        text: t('landing.workerText'),
        points: [t('landing.workerPoint1'), t('landing.workerPoint2'), t('landing.workerPoint3')],
      };
  const navItems = [
    [t('landing.navHome'), '#accueil'],
    [t('landing.navModules'), '#modules'],
    [t('landing.navHow'), '#fonctionnement'],
    [t('landing.navSecurity'), '#securite'],
    [t('landing.navContact'), '#contact']
  ];

  const openAuth = (mode = 'login', registrationType) => {
    setMenuOpen(false);
    onOpenAuth(mode, registrationType);
  };
  const openCreate = () => openAuth('register', 'create');
  const openJoin = () => openAuth('register', 'join');

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="min-h-screen overflow-hidden bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#accueil" onClick={closeMenu} className="flex items-center gap-3" aria-label="BÂTIR+ PRO, accueil">
            <img src="/logo-off.png" alt="Logo BÂTIR+ PRO" className="h-11 w-11 shrink-0 object-contain" />
            <span className="leading-none">
              <span className="block text-lg font-black tracking-tight text-slate-950">BÂTIR+ PRO</span>
              <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.18em] text-slate-500">{t('landing.tagline')}</span>
            </span>
          </a>

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Navigation principale">
            {navItems.map(([label, href]) => (
              <a key={href} href={href} className="text-sm font-semibold text-slate-600 transition hover:text-slate-950">
                {label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <LanguageSelector />
            <button type="button" onClick={() => openAuth('login')} className="px-3 py-2 text-sm font-bold text-slate-700 hover:text-slate-950">
              {t('landing.login')}
            </button>
            <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-800">
              {t('landing.start')} <ArrowRight size={16} />
            </button>
          </div>

          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-800 lg:hidden"
            onClick={() => setMenuOpen(value => !value)}
            aria-label={menuOpen ? t('common.close') : t('nav.menu')}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        {menuOpen && (
          <div className="max-h-[calc(100dvh-76px)] overflow-y-auto border-t border-slate-200 bg-white px-4 py-4 shadow-lg lg:hidden">
            <nav className="mx-auto flex max-w-7xl flex-col gap-1" aria-label="Navigation mobile">
              {navItems.map(([label, href]) => (
                <a key={href} href={href} onClick={closeMenu} className="rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                  {label}
                </a>
              ))}
              <div className="mt-2 border-t border-slate-100 pt-3">
                <LanguageSelector className="w-full justify-between px-3" />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                <button type="button" onClick={() => openAuth('login')} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold">
                  {t('landing.login')}
                </button>
                <button type="button" onClick={openCreate} className="rounded-xl bg-blue-700 px-3 py-2.5 text-sm font-bold text-white">
                  {t('landing.start')}
                </button>
                <button type="button" onClick={openJoin} className="col-span-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 underline underline-offset-4">
                  {t('landing.requestAccess')}
                </button>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main>
        <section id="accueil" className="scroll-mt-24">
          <div className="relative isolate overflow-hidden bg-gradient-to-r from-blue-950 via-indigo-950 to-slate-950">
            <div className="absolute inset-0 -z-10 opacity-30" aria-hidden="true">
              <div className="absolute -right-32 -top-40 h-[34rem] w-[34rem] rounded-full bg-cyan-500/25 blur-3xl" />
              <div className="absolute -bottom-48 left-1/4 h-[30rem] w-[30rem] rounded-full bg-blue-500/25 blur-3xl" />
              <div className="absolute inset-0 opacity-[0.13]" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.22) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.22) 1px, transparent 1px)', backgroundSize: '48px 48px' }} />
            </div>

            <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_.95fr] lg:px-8 lg:py-24">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200">
                  <span className="h-2 w-2 rounded-full bg-cyan-400" />
                  {t('landing.heroEyebrow')}
                </div>
                <h1 className="mt-6 text-4xl font-black leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                  BÂTIR+ PRO
                  <span className="mt-2 block text-cyan-300">{t('landing.heroTitle')}</span>
                </h1>
                <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
                  {t('landing.heroText')}
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <button type="button" onClick={openCreate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-500">
                    {t('landing.start')} <ArrowRight size={17} />
                  </button>
                  <a href="#modules" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-white/10">
                    {t('landing.discover')} <ChevronRight size={17} />
                  </a>
                </div>
                <p className="mt-5 text-xs leading-5 text-slate-400">
                  {t('landing.existingCode')}{' '}
                  <button type="button" onClick={openJoin} className="font-semibold text-slate-200 underline underline-offset-4 hover:text-white">
                    {t('landing.requestAccess')}
                  </button>
                </p>
              </div>

              <div className="mx-auto w-full max-w-xl rounded-3xl border border-white/10 bg-white/[0.05] p-5 shadow-2xl shadow-blue-950/30 sm:p-7">
                <div className="flex items-start gap-3 border-b border-white/10 pb-5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300">
                    <ShieldCheck size={21} />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-200">BÂTIR+ PRO</p>
                    <h2 className="mt-1 text-base font-bold text-white">{t('landing.modulesTitle')}</h2>
                    <p className="mt-1 text-xs leading-5 text-slate-300">{t('landing.modulesText')}</p>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {modules.map(({ icon: Icon, title, color }) => (
                    <div key={title} className="flex min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${color}`}>
                        <Icon size={19} />
                      </span>
                      <span className="text-sm font-semibold leading-5 text-slate-100">{title}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="border-b border-slate-200 bg-white">
            <div className="mx-auto grid max-w-7xl divide-y divide-slate-200 px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6 lg:px-8">
              {[
                [t('landing.featureSite'), t('landing.featureSiteText')],
                [t('landing.featureShared'), t('landing.featureSharedText')],
                [t('landing.featureQuiet'), t('landing.featureQuietText')]
              ].map(([title, text]) => (
                <div key={title} className="flex gap-3 py-5 sm:px-6 lg:px-8">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Check size={16} /></span>
                  <div><p className="text-sm font-bold text-slate-900">{title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{text}</p></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <SectionHeading
            eyebrow={t('landing.overviewEyebrow')}
            title={t('landing.overviewTitle')}
            text={t('landing.overviewText')}
            centered
          />
          <div className="mt-12 grid gap-5 lg:grid-cols-2">
            <article className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">{t('landing.beforeEyebrow')}</p>
              <h3 className="mt-3 text-2xl font-black text-slate-800">{t('landing.beforeTitle')}</h3>
              <ul className="mt-6 space-y-4">
                {['landing.before1', 'landing.before2', 'landing.before3', 'landing.before4'].map(key => (
                  <li key={key} className="flex gap-3 text-sm leading-6 text-slate-600"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />{t(key)}</li>
                ))}
              </ul>
            </article>
            <article className="relative overflow-hidden rounded-3xl bg-slate-950 p-6 text-white sm:p-8">
              <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-cyan-400/10 blur-2xl" aria-hidden="true" />
              <p className="relative text-xs font-black uppercase tracking-[0.16em] text-cyan-300">{t('landing.afterEyebrow')}</p>
              <h3 className="relative mt-3 text-2xl font-black">{t('landing.afterTitle')}</h3>
              <ul className="relative mt-6 space-y-4">
                {['landing.after1', 'landing.after2', 'landing.after3', 'landing.after4'].map(key => (
                  <li key={key} className="flex gap-3 text-sm leading-6 text-slate-300"><Check size={18} className="mt-1 shrink-0 text-cyan-300" />{t(key)}</li>
                ))}
              </ul>
            </article>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[.8fr_1.2fr] lg:px-8 lg:py-20">
            <div>
              <SectionHeading
                eyebrow={t('landing.personaEyebrow')}
                title={t('landing.personaTitle')}
                text={t('landing.personaText')}
              />
              <div className="mt-7 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button type="button" onClick={() => setPersona('responsable')} aria-pressed={persona === 'responsable'} className={`rounded-lg px-4 py-2.5 text-xs font-bold transition sm:text-sm ${persona === 'responsable' ? 'bg-slate-950 text-white shadow' : 'text-slate-600 hover:text-slate-950'}`}>
                  {t('landing.manager')}
                </button>
                <button type="button" onClick={() => setPersona('equipier')} aria-pressed={persona === 'equipier'} className={`rounded-lg px-4 py-2.5 text-xs font-bold transition sm:text-sm ${persona === 'equipier' ? 'bg-slate-950 text-white shadow' : 'text-slate-600 hover:text-slate-950'}`}>
                  {t('landing.worker')}
                </button>
              </div>
            </div>
            <div className="rounded-3xl border border-blue-200 bg-blue-50/70 p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-800">{currentPersona.label}</p>
              <h3 className="mt-3 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">{currentPersona.title}</h3>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-600">{currentPersona.text}</p>
              <ul className="mt-6 grid gap-3 sm:grid-cols-3">
                {currentPersona.points.map(point => (
                  <li key={point} className="flex gap-2 rounded-xl border border-white bg-white/80 p-3 text-xs font-semibold leading-5 text-slate-700">
                    <Check size={15} className="mt-0.5 shrink-0 text-emerald-700" />{point}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="modules" className="scroll-mt-24 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <SectionHeading
            eyebrow={t('landing.modulesEyebrow')}
            title={t('landing.modulesTitle')}
            text={t('landing.modulesText')}
            centered
          />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {modules.map(({ icon: Icon, title, description, gain, example, color }) => (
              <article key={title} className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-slate-300 hover:shadow-lg sm:p-6">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}><Icon size={21} /></div>
                <h3 className="mt-5 text-lg font-black text-slate-950">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">{t('landing.gainLabel')}</p>
                  <p className="mt-1 text-xs font-semibold leading-5 text-slate-700">{gain}</p>
                </div>
                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">{t('landing.exampleLabel')}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">{example}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="fonctionnement" className="scroll-mt-24 bg-slate-950 py-20 text-white sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow={t('landing.processEyebrow')}
              title={t('landing.processTitle')}
              text={t('landing.processText')}
            />
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {steps.map(step => (
                <article key={step.number} className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
                  <span className="text-3xl font-black text-cyan-300">{step.number}</span>
                  <h3 className="mt-5 text-lg font-black">{t(step.titleKey)}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-300">{t(step.textKey)}</p>
                </article>
              ))}
            </div>
            <div className="mt-20">
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
                <SectionHeading
                  eyebrow={t('landing.offersEyebrow')}
                  title={t('landing.offersTitle')}
                  text={t('landing.offersText')}
                />
                <p className="max-w-xs text-xs leading-5 text-slate-400">{t('landing.noPrice')}</p>
              </div>
              <div className="mt-9 grid gap-4 lg:grid-cols-3">
                {offers.map(offer => (
                  <article key={offer.id} className={`flex flex-col rounded-2xl border p-6 ${offer.featured ? 'border-cyan-300 bg-blue-700 text-white' : 'border-white/10 bg-white/[0.04] text-white'}`}>
                    <p className={`text-[10px] font-black uppercase tracking-[0.16em] ${offer.featured ? 'text-blue-100' : 'text-cyan-300'}`}>{t(offer.eyebrowKey)}</p>
                    <h3 className="mt-3 text-xl font-black">{t(offer.nameKey)}</h3>
                    <p className={`mt-3 min-h-[72px] text-sm leading-6 ${offer.featured ? 'text-blue-50' : 'text-slate-300'}`}>{t(offer.descriptionKey)}</p>
                    <ul className="mt-4 space-y-3">
                      {offer.itemKeys.map(itemKey => (
                        <li key={itemKey} className={`flex gap-2 text-xs font-semibold leading-5 ${offer.featured ? 'text-white' : 'text-slate-200'}`}>
                          <Check size={15} className={`mt-0.5 shrink-0 ${offer.featured ? 'text-cyan-200' : 'text-cyan-300'}`} />{t(itemKey)}
                        </li>
                      ))}
                    </ul>
                    {offer.id === 'team' ? (
                      <button type="button" onClick={openCreate} className={`mt-7 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black transition ${offer.featured ? 'bg-slate-950 text-white hover:bg-slate-800' : 'bg-white text-slate-950 hover:bg-slate-200'}`}>
                        {t(offer.actionKey)} <ArrowRight size={16} />
                      </button>
                    ) : (
                      <a href="#contact" className={`mt-7 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black transition ${offer.featured ? 'bg-slate-950 text-white hover:bg-slate-800' : 'bg-white text-slate-950 hover:bg-slate-200'}`}>
                        {t(offer.actionKey)} <ArrowRight size={16} />
                      </a>
                    )}
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="securite" className="scroll-mt-24 mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <div>
            <SectionHeading
              eyebrow={t('landing.securityEyebrow')}
              title={t('landing.securityTitle')}
              text={t('landing.securityText')}
            />
            <ul className="mt-7 space-y-4">
              {[
                [t('landing.securityPoint1'), t('landing.securityPoint1Text')],
                [t('landing.securityPoint2'), t('landing.securityPoint2Text')],
                [t('landing.securityPoint3'), t('landing.securityPoint3Text')]
              ].map(([title, text]) => (
                <li key={title} className="flex gap-4 rounded-xl border border-slate-200 bg-white p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><ShieldCheck size={19} /></span>
                  <div><h3 className="text-sm font-black text-slate-900">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{text}</p></div>
                </li>
              ))}
            </ul>
          </div>
          <div className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-3xl bg-[#e8ece8] p-6 sm:p-8">
            <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full border-[36px] border-white/60" aria-hidden="true" />
            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-700"><Building2 size={15} className="text-blue-700" /> {t('landing.clearScope')}</span>
              <h3 className="mt-6 max-w-sm text-3xl font-black leading-tight text-slate-950">{t('landing.teamWorkspace')}</h3>
              <p className="mt-4 max-w-sm text-sm leading-6 text-slate-600">{t('landing.projectData')}</p>
            </div>
            <div className="relative mt-8 flex items-center gap-3 rounded-2xl border border-white bg-white/80 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800"><ShieldCheck size={21} /></div>
              <div><p className="text-xs font-black text-slate-900">{t('landing.accessControlled')}</p><p className="mt-1 text-[11px] text-slate-500">{t('landing.accessScope')}</p></div>
              <Check className="ml-auto text-emerald-700" size={18} />
            </div>
          </div>
        </section>

        <section id="contact" className="scroll-mt-24 border-y border-slate-200 bg-white">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_auto] lg:items-center lg:px-8 lg:py-20">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-700">{t('landing.contactEyebrow')}</p>
              <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{t('landing.contactTitle')}</h2>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600">{t('landing.contactText')}</p>
              <a href="mailto:contact@batirpluspro.com" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-slate-800 underline decoration-slate-300 underline-offset-4 hover:text-blue-800">
                contact@batirpluspro.com <ArrowUpRight size={15} />
              </a>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <button type="button" onClick={openCreate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3.5 text-sm font-black text-white transition hover:bg-blue-800">
                {t('landing.start')} <ArrowRight size={16} />
              </button>
              <button type="button" onClick={openJoin} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-5 py-3.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50">
                {t('landing.requestAccess')}
              </button>
              <button type="button" onClick={() => openAuth('login')} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-5 py-3.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50">
                {t('landing.haveAccount')}
              </button>
            </div>
          </div>
        </section>
      </main>

      <PrivacyFooter showLogo />
    </div>
  );
}
