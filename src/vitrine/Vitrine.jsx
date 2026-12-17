import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  CircleCheck,
  Clock3,
  FileWarning,
  HardHat,
  KeyRound,
  Languages,
  Lock,
  Mail,
  Menu,
  MessagesSquare,
  Moon,
  PackageCheck,
  Server,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
  Wrench,
  X
} from 'lucide-react';
import PrivacyFooter from '../components/PrivacyFooter';
import { useTranslation } from '../i18n/useTranslation';
import LanguageSelector from '../i18n/LanguageSelector';

const CONTACT_EMAIL = 'contact@batirpluspro.com';

// Uniquement des modules réellement disponibles dans l'application.
const moduleCatalog = [
  { icon: CalendarDays, key: 'planning' },
  { icon: PackageCheck, key: 'materials' },
  { icon: FileWarning, key: 'complaints' },
  { icon: Users, key: 'workers' },
  { icon: Wrench, key: 'tools' },
  { icon: Clock3, key: 'attendance' },
  { icon: ShieldCheck, key: 'safety' },
  { icon: MessagesSquare, key: 'chat' }
];

const profileCatalog = [
  { id: 'conductor', icon: Briefcase },
  { id: 'lead', icon: HardHat },
  { id: 'company', icon: Building2 }
];

const fieldCatalog = [
  { icon: BellRing, key: 'notif' },
  { icon: Moon, key: 'quiet' },
  { icon: Languages, key: 'lang' },
  { icon: Smartphone, key: 'install' }
];

const offers = [
  { id: 'team', key: 'offer1', featured: false },
  { id: 'multi', key: 'offer2', featured: true },
  { id: 'custom', key: 'offer3', featured: false }
];

function useReveal() {
  const rootRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined' || !('IntersectionObserver' in window)) return undefined;

    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

    root.querySelectorAll('[data-reveal]').forEach(element => observer.observe(element));
    root.classList.add('vitrine-reveal-ready');

    return () => observer.disconnect();
  }, []);

  return rootRef;
}

function SectionHeading({ eyebrow, title, text, centered = false, dark = false }) {
  return (
    <div data-reveal className={`max-w-3xl ${centered ? 'mx-auto text-center' : ''}`}>
      <p className={`text-xs font-bold uppercase tracking-[0.2em] ${dark ? 'text-sky-300' : 'text-blue-700'}`}>{eyebrow}</p>
      <h2 className={`mt-3 text-3xl font-black tracking-tight sm:text-4xl ${dark ? 'text-white' : 'text-slate-950'}`}>{title}</h2>
      {text && <p className={`mt-4 text-base leading-7 ${dark ? 'text-slate-300' : 'text-slate-600'}`}>{text}</p>}
    </div>
  );
}

function AppPreview({ t }) {
  return (
    <div className="relative mx-auto w-full max-w-md sm:pt-12 lg:max-w-none" aria-hidden="true">
      <div className="absolute -inset-6 top-6 rounded-[2.5rem] bg-sky-400/10 blur-2xl" />

      <div className="vitrine-float relative overflow-hidden rounded-3xl border border-white/15 bg-white shadow-2xl shadow-blue-950/50">
        <div className="flex items-center border-b border-slate-100 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <img src="/logo-off.png" alt="" className="h-7 w-7 object-contain" />
            <div className="leading-tight">
              <p className="text-xs font-black text-slate-900">{t('landing.mockSite')}</p>
              <p className="font-mono text-[10px] font-semibold text-slate-400">CH-7K2Q9P</p>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">{t('landing.mockToday')}</p>
            <div className="mt-2.5 space-y-2">
              {[
                ['08h00 - 12h00', t('landing.mockTask1'), t('landing.mockTeam1'), 'bg-blue-600'],
                ['13h30 - 17h00', t('landing.mockTask2'), t('landing.mockTeam2'), 'bg-sky-500']
              ].map(([time, task, team, color]) => (
                <div key={time} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
                  <span className={`h-10 w-1.5 shrink-0 rounded-full ${color}`} />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[10px] font-bold text-slate-500">{time}</p>
                    <p className="truncate text-xs font-bold text-slate-900">{task}</p>
                    <p className="truncate text-[11px] text-slate-500">{team}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-blue-700">{t('landing.mockComplaint')}</p>
                <p className="mt-1 text-xs font-semibold text-slate-800">{t('landing.mockComplaintText')}</p>
              </div>
              <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-blue-700 ring-1 ring-blue-200">{t('landing.mockStatus')}</span>
            </div>
            <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
              <CalendarDays size={12} className="text-blue-600" /> {t('landing.mockRdv')}
            </p>
          </div>
        </div>
      </div>

      <div className="vitrine-float-slow absolute -right-3 top-0 hidden w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl shadow-blue-950/30 sm:block lg:-right-6">
        <div className="flex items-start gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white"><BellRing size={15} /></span>
          <div className="min-w-0">
            <p className="text-xs font-black text-slate-900">{t('landing.mockNotif')}</p>
            <p className="mt-0.5 text-[11px] leading-4 text-slate-500">{t('landing.mockNotifText')}</p>
          </div>
        </div>
      </div>

      <div className="vitrine-float absolute -bottom-5 -right-3 hidden items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xl shadow-blue-950/30 sm:flex lg:-right-6">
        <CircleCheck size={17} className="text-blue-600" />
        <span className="text-xs font-bold text-slate-800">{t('landing.mockSigned')}</span>
      </div>
    </div>
  );
}

export default function Vitrine({ onOpenAuth }) {
  const { t } = useTranslation();
  const rootRef = useReveal();
  const [profile, setProfile] = useState('conductor');
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    [t('landing.navProfiles'), '#profils'],
    [t('landing.navModules'), '#fonctionnalites'],
    [t('landing.navHow'), '#demarrage'],
    [t('landing.navOffers'), '#offres'],
    [t('landing.navSecurity'), '#securite']
  ];

  const openAuth = (mode = 'login', registrationType) => {
    setMenuOpen(false);
    onOpenAuth(mode, registrationType);
  };
  const openCreate = () => openAuth('register', 'create');
  const openJoin = () => openAuth('register', 'join');
  const closeMenu = () => setMenuOpen(false);

  const currentProfile = profileCatalog.find(item => item.id === profile) || profileCatalog[0];
  const profileKey = `landing.profile${currentProfile.id.charAt(0).toUpperCase()}${currentProfile.id.slice(1)}`;
  const ProfileIcon = currentProfile.icon;

  return (
    <div ref={rootRef} className="min-h-screen overflow-x-clip bg-white text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a href="#accueil" onClick={closeMenu} className="flex items-center gap-3" aria-label={`BÂTIR+ PRO, ${t('landing.navHome')}`}>
            <img src="/logo-off.png" alt="" className="h-10 w-10 shrink-0 object-contain" />
            <span className="leading-none">
              <span className="block text-lg font-black tracking-tight text-blue-950">BÂTIR+ <span className="font-light text-blue-600">PRO</span></span>
              <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.18em] text-slate-500">{t('landing.tagline')}</span>
            </span>
          </a>

          <nav className="hidden items-center gap-7 lg:flex" aria-label={t('landing.navLabel')}>
            {navItems.map(([label, href]) => (
              <a key={href} href={href} className="text-sm font-semibold text-slate-600 transition hover:text-blue-700">
                {label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <LanguageSelector />
            <button type="button" onClick={() => openAuth('login')} className="rounded-xl px-3 py-2 text-sm font-bold text-slate-700 transition hover:text-blue-700">
              {t('landing.login')}
            </button>
            <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-blue-700/30 transition hover:bg-blue-800">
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
          <div className="max-h-[calc(100dvh-72px)] overflow-y-auto border-t border-slate-200 bg-white px-4 py-4 shadow-lg lg:hidden">
            <nav className="mx-auto flex max-w-7xl flex-col gap-1" aria-label={t('landing.navLabel')}>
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
        {/* Accueil */}
        <section id="accueil" className="relative isolate scroll-mt-24 overflow-hidden bg-blue-950">
          <div className="absolute inset-0 -z-10" aria-hidden="true">
            <div className="absolute -right-40 -top-40 h-[36rem] w-[36rem] rounded-full bg-sky-500/20 blur-3xl" />
            <div className="absolute -bottom-56 -left-24 h-[32rem] w-[32rem] rounded-full bg-blue-600/25 blur-3xl" />
            <div
              className="absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage: 'linear-gradient(rgba(255,255,255,.9) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.9) 1px, transparent 1px)',
                backgroundSize: '56px 56px',
                maskImage: 'radial-gradient(ellipse at 30% 40%, black 30%, transparent 75%)',
                WebkitMaskImage: 'radial-gradient(ellipse at 30% 40%, black 30%, transparent 75%)'
              }}
            />
          </div>

          <div className="mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.05fr_.95fr] lg:px-8 lg:pb-28 lg:pt-24">
            <div className="max-w-2xl">
              <p data-reveal className="inline-flex items-center gap-2 rounded-full border border-sky-300/25 bg-sky-400/10 px-3 py-1.5 text-xs font-semibold text-sky-200">
                <HardHat size={14} /> {t('landing.heroEyebrow')}
              </p>
              <h1 data-reveal className="mt-6 text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">
                {t('landing.heroTitle')}
                <span className="mt-2 block bg-gradient-to-r from-sky-300 to-blue-300 bg-clip-text text-transparent">{t('landing.heroTitleAccent')}</span>
              </h1>
              <p data-reveal className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
                {t('landing.heroText')}
              </p>

              <div data-reveal className="mt-8 flex flex-col gap-3 sm:flex-row">
                <button type="button" onClick={openCreate} className="group inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-950/40 ring-1 ring-sky-300/30 transition hover:bg-blue-500">
                  {t('landing.start')} <ArrowRight size={17} className="transition group-hover:translate-x-0.5" />
                </button>
                <a href="#fonctionnalites" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10">
                  {t('landing.discover')}
                </a>
              </div>

              <p data-reveal className="mt-5 text-sm text-slate-400">
                {t('landing.existingCode')}{' '}
                <button type="button" onClick={openJoin} className="font-semibold text-sky-200 underline underline-offset-4 transition hover:text-white">
                  {t('landing.requestAccess')}
                </button>
              </p>

              <ul data-reveal className="mt-8 grid gap-2.5 border-t border-white/10 pt-6 sm:grid-cols-3">
                {['landing.heroPoint1', 'landing.heroPoint2', 'landing.heroPoint3'].map(key => (
                  <li key={key} className="flex items-start gap-2 text-xs font-semibold leading-5 text-slate-300">
                    <Check size={15} className="mt-0.5 shrink-0 text-sky-300" /> {t(key)}
                  </li>
                ))}
              </ul>
            </div>

            <div data-reveal>
              <AppPreview t={t} />
            </div>
          </div>
        </section>

        {/* Atouts */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-px bg-slate-200 lg:grid-cols-4">
            {[
              [Building2, 'landing.strip1'],
              [UserCheck, 'landing.strip2'],
              [BellRing, 'landing.strip3'],
              [Languages, 'landing.strip4']
            ].map(([Icon, key]) => (
              <div key={key} className="flex items-center gap-3 bg-white px-4 py-5 sm:px-6">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon size={18} /></span>
                <span className="text-xs font-bold leading-5 text-slate-800 sm:text-sm">{t(key)}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Pour qui */}
        <section id="profils" className="scroll-mt-24 bg-slate-50">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
            <SectionHeading eyebrow={t('landing.profilesEyebrow')} title={t('landing.profilesTitle')} text={t('landing.profilesText')} centered />

            <div data-reveal className="mx-auto mt-10 flex max-w-2xl flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm sm:flex-row" role="tablist" aria-label={t('landing.profilesEyebrow')}>
              {profileCatalog.map(({ id, icon: Icon }) => {
                const key = `landing.profile${id.charAt(0).toUpperCase()}${id.slice(1)}`;
                const active = profile === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setProfile(id)}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${active ? 'bg-blue-700 text-white shadow-md shadow-blue-700/25' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'}`}
                  >
                    <Icon size={16} /> {t(key)}
                  </button>
                );
              })}
            </div>

            <div data-reveal role="tabpanel" className="mt-8 grid gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10 lg:grid-cols-[.9fr_1.1fr] lg:items-center">
              <div>
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-950 text-sky-300"><ProfileIcon size={22} /></span>
                <h3 className="mt-5 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">{t(`${profileKey}Title`)}</h3>
                <p className="mt-4 text-sm leading-7 text-slate-600">{t(`${profileKey}Text`)}</p>
              </div>
              <ul className="grid gap-3">
                {[1, 2, 3].map(index => (
                  <li key={index} className="flex gap-3 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 text-sm font-semibold leading-6 text-slate-800">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white"><Check size={14} /></span>
                    {t(`${profileKey}Point${index}`)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Fonctionnalités */}
        <section id="fonctionnalites" className="scroll-mt-24 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <SectionHeading eyebrow={t('landing.modulesEyebrow')} title={t('landing.modulesTitle')} text={t('landing.modulesText')} centered />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {moduleCatalog.map(({ icon: Icon, key }, index) => (
              <article
                key={key}
                data-reveal
                style={{ transitionDelay: `${(index % 4) * 70}ms` }}
                className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-900/5"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 transition group-hover:bg-blue-700 group-hover:text-white">
                  <Icon size={21} />
                </span>
                <h3 className="mt-5 text-base font-black text-slate-950">{t(`landing.${key}Title`)}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{t(`landing.${key}Description`)}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Pensé pour le terrain */}
        <section className="relative isolate overflow-hidden bg-blue-950 py-20 sm:py-24">
          <div className="absolute -right-32 top-0 -z-10 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" aria-hidden="true" />
          <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[.85fr_1.15fr] lg:items-center lg:px-8">
            <SectionHeading eyebrow={t('landing.fieldEyebrow')} title={t('landing.fieldTitle')} text={t('landing.fieldText')} dark />
            <div className="grid gap-4 sm:grid-cols-2">
              {fieldCatalog.map(({ icon: Icon, key }, index) => (
                <div
                  key={key}
                  data-reveal
                  style={{ transitionDelay: `${index * 80}ms` }}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition hover:border-sky-300/30 hover:bg-white/[0.07]"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-400/10 text-sky-300"><Icon size={20} /></span>
                  <h3 className="mt-4 text-base font-black text-white">{t(`landing.${key}Title`)}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-300">{t(`landing.${key}Text`)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Démarrage */}
        <section id="demarrage" className="scroll-mt-24 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <SectionHeading eyebrow={t('landing.processEyebrow')} title={t('landing.processTitle')} text={t('landing.processText')} centered />
          <div className="relative mt-14">
          <div className="absolute left-[16.6%] right-[16.6%] top-7 hidden h-px bg-gradient-to-r from-blue-200 via-blue-400 to-blue-200 md:block" aria-hidden="true" />
          <ol className="relative grid gap-6 md:grid-cols-3">
            {[1, 2, 3].map(step => (
              <li key={step} data-reveal style={{ transitionDelay: `${(step - 1) * 90}ms` }} className="relative text-center">
                <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-700 text-lg font-black text-white shadow-lg shadow-blue-700/30 ring-8 ring-white">
                  {step}
                </span>
                <h3 className="mt-6 text-lg font-black text-slate-950">{t(`landing.step${step}Title`)}</h3>
                <p className="mx-auto mt-3 max-w-xs text-sm leading-6 text-slate-600">{t(`landing.step${step}Text`)}</p>
              </li>
            ))}
          </ol>
          </div>
          <div data-reveal className="mt-12 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button type="button" onClick={openCreate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3.5 text-sm font-black text-white shadow-md shadow-blue-700/25 transition hover:bg-blue-800">
              {t('landing.start')} <ArrowRight size={16} />
            </button>
            <button type="button" onClick={openJoin} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-6 py-3.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50">
              <KeyRound size={16} /> {t('landing.requestAccess')}
            </button>
          </div>
        </section>

        {/* Offres */}
        <section id="offres" className="scroll-mt-24 border-y border-slate-200 bg-slate-50">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <SectionHeading eyebrow={t('landing.offersEyebrow')} title={t('landing.offersTitle')} text={t('landing.offersText')} />
              <p data-reveal className="max-w-xs text-xs leading-5 text-slate-500">{t('landing.noPrice')}</p>
            </div>
            <div className="mt-10 grid gap-5 lg:grid-cols-3">
              {offers.map(({ id, key, featured }, index) => (
                <article
                  key={id}
                  data-reveal
                  style={{ transitionDelay: `${index * 80}ms` }}
                  className={`relative flex flex-col rounded-3xl border p-7 transition duration-300 hover:-translate-y-1 ${featured ? 'border-blue-700 bg-blue-700 text-white shadow-xl shadow-blue-700/25' : 'border-slate-200 bg-white text-slate-900 hover:shadow-lg hover:shadow-blue-900/5'}`}
                >
                  <p className={`text-[11px] font-black uppercase tracking-[0.16em] ${featured ? 'text-sky-200' : 'text-blue-700'}`}>{t(`landing.${key}Eyebrow`)}</p>
                  <h3 className="mt-3 text-xl font-black">{t(`landing.${key}`)}</h3>
                  <p className={`mt-3 text-sm leading-6 ${featured ? 'text-blue-50' : 'text-slate-600'}`}>{t(`landing.${key}Description`)}</p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {[1, 2, 3].map(item => (
                      <li key={item} className={`flex gap-2 text-sm font-semibold leading-5 ${featured ? 'text-white' : 'text-slate-700'}`}>
                        <Check size={16} className={`mt-0.5 shrink-0 ${featured ? 'text-sky-200' : 'text-blue-600'}`} /> {t(`landing.${key}Item${item}`)}
                      </li>
                    ))}
                  </ul>
                  {id === 'team' ? (
                    <button type="button" onClick={openCreate} className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-black text-white transition hover:bg-blue-800">
                      {t(`landing.${key}Action`)} <ArrowRight size={16} />
                    </button>
                  ) : (
                    <a href="#contact" className={`mt-8 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black transition ${featured ? 'bg-white text-blue-800 hover:bg-blue-50' : 'border border-slate-300 text-slate-900 hover:bg-slate-50'}`}>
                      {t(`landing.${key}Action`)} <ArrowRight size={16} />
                    </a>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Sécurité */}
        <section id="securite" className="scroll-mt-24 mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-center lg:px-8 lg:py-24">
          <div>
            <SectionHeading eyebrow={t('landing.securityEyebrow')} title={t('landing.securityTitle')} text={t('landing.securityText')} />
            <ul className="mt-8 space-y-3">
              {[
                [UserCheck, 'landing.securityPoint1'],
                [KeyRound, 'landing.securityPoint2'],
                [Lock, 'landing.securityPoint3'],
                [Server, 'landing.securityPoint4']
              ].map(([Icon, key], index) => (
                <li key={key} data-reveal style={{ transitionDelay: `${index * 70}ms` }} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon size={19} /></span>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">{t(key)}</h3>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{t(`${key}Text`)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div data-reveal className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-950 to-blue-800 p-8 text-white shadow-2xl shadow-blue-950/20 sm:p-10">
            <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full border-[40px] border-white/5" aria-hidden="true" />
            <span className="relative inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-sky-200"><Building2 size={14} /> {t('landing.clearScope')}</span>
            <h3 className="relative mt-6 max-w-sm text-3xl font-black leading-tight">{t('landing.teamWorkspace')}</h3>
            <p className="relative mt-4 max-w-md text-sm leading-6 text-blue-100">{t('landing.projectData')}</p>
            <div className="relative mt-8 space-y-2.5">
              {['landing.scopeRow1', 'landing.scopeRow2', 'landing.scopeRow3'].map(key => (
                <div key={key} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3">
                  <ShieldCheck size={17} className="shrink-0 text-sky-300" />
                  <span className="text-sm font-semibold text-white">{t(key)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Appel final */}
        <section id="contact" className="scroll-mt-24 px-4 pb-20 sm:px-6 lg:px-8 lg:pb-24">
          <div data-reveal className="relative isolate mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-blue-700 px-6 py-14 text-center shadow-2xl shadow-blue-700/25 sm:px-12 lg:py-20">
            <div className="absolute inset-0 -z-10" aria-hidden="true">
              <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-sky-400/30 blur-3xl" />
              <div className="absolute -bottom-32 -right-16 h-96 w-96 rounded-full bg-blue-950/50 blur-3xl" />
            </div>
            <h2 className="mx-auto max-w-3xl text-3xl font-black tracking-tight text-white sm:text-4xl lg:text-5xl">{t('landing.ctaTitle')}</h2>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-blue-100">{t('landing.ctaText')}</p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button type="button" onClick={openCreate} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-black text-blue-800 shadow-lg transition hover:bg-blue-50 sm:w-auto">
                {t('landing.start')} <ArrowRight size={16} />
              </button>
              <button type="button" onClick={openJoin} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/40 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10 sm:w-auto">
                <KeyRound size={16} /> {t('landing.requestAccess')}
              </button>
            </div>
            <div className="mt-8 flex flex-col items-center justify-center gap-x-6 gap-y-3 text-sm text-blue-100 sm:flex-row">
              <button type="button" onClick={() => openAuth('login')} className="font-semibold underline underline-offset-4 transition hover:text-white">
                {t('landing.haveAccount')}
              </button>
              <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-2 font-semibold transition hover:text-white">
                <Mail size={15} /> {CONTACT_EMAIL} <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        </section>
      </main>

      <PrivacyFooter showLogo />
    </div>
  );
}
