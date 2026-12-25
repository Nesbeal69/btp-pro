import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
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
import HeroShowcase from './HeroShowcase';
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

// Formules actuelles (voir src/utils/billingPlans.js). Montants (landing.*Price, landing.*Yearly) à garder
// alignés sur les prix Stripe Live. Entreprise : bandeau à part, sous les trois cartes.
const plans = [
  { id: 'essentiel', items: 5, featured: false },
  { id: 'equipe', items: 5, featured: false },
  { id: 'pro', items: 6, featured: true }
];

// Contour de focus clavier de la navbar et de l'accueil.
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700';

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

// Fond de l'accueil : dégradé bleu et cyan très clair, puis chantier et grue estompés à droite, fondus sur
// les quatre côtés. Si l'image ne charge pas, le dégradé suffit. Le premier plan est dans HeroShowcase.
function HeroBackdrop() {
  const [failed, setFailed] = useState(false);

  return (
    <div className="absolute inset-0 -z-10 overflow-hidden bg-gradient-to-br from-sky-100 via-slate-50 to-cyan-50" aria-hidden="true">
      {!failed && (
        <img
          src="/hero-decor-chantier.webp"
          alt=""
          width="368"
          height="526"
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute right-0 top-0 h-[52rem] w-auto max-w-none opacity-30 mix-blend-multiply lg:opacity-80"
          style={{
            maskImage: 'linear-gradient(to right, transparent, #000 40%, #000 85%, transparent), linear-gradient(to bottom, transparent, #000 15%, #000 65%, transparent 96%)',
            maskComposite: 'intersect'
          }}
        />
      )}
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-white" />
    </div>
  );
}

// Bord incliné de la languette de navigation : il part de l'arrondi du hero et descend jusqu'au bas de la barre.
// Le tracé est prévu pour une barre de 72 px et un hero qui commence à 12 px du haut. Après défilement (detached),
// la barre n'est plus reliée au cadre blanc : le bord devient un simple biais.
function NavWing({ flipped = false, detached = false }) {
  return (
    <svg viewBox="0 0 44 72" preserveAspectRatio="none" aria-hidden="true" className={`-mr-px h-[72px] w-7 shrink-0 fill-white sm:w-11 ${flipped ? '-ml-px mr-0 -scale-x-100' : ''}`}>
      <path d={detached ? 'M11 0H44V72C33 72 28 67 25.5 57Z' : 'M0 0H44V72C33 72 28 67 25.5 57L18.5 29C15.5 17 10 12 0 12Z'} />
    </svg>
  );
}

// Vrai dès que la page a défilé : la languette blanche a alors besoin d'une ombre sur les sections blanches.
function useScrolled() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 16);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return scrolled;
}

export default function Vitrine({ onOpenAuth }) {
  const { t } = useTranslation();
  const rootRef = useReveal();
  const [profile, setProfile] = useState('conductor');
  const [menuOpen, setMenuOpen] = useState(false);
  const scrolled = useScrolled();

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
      <header className={`pointer-events-none sticky top-0 z-40 px-6 sm:px-9 ${scrolled ? 'drop-shadow-[0_4px_12px_rgba(15,23,42,0.10)]' : ''}`}>
        <div className="mx-auto flex max-w-7xl">
          <NavWing detached={scrolled} />
          <div className="pointer-events-auto flex h-[72px] min-w-0 flex-1 items-center justify-between gap-3 bg-white pr-1.5 xl:gap-4">
            <a href="#accueil" onClick={closeMenu} className={`flex min-h-11 items-center gap-3 rounded-lg ${FOCUS}`} aria-label={`BÂTIR+ PRO, ${t('landing.navHome')}`}>
              <img src="/logo-128.png" alt="" className="h-10 w-10 shrink-0 object-contain" />
              <span className="leading-none">
                <span className="block text-lg font-black tracking-tight text-blue-950">BÂTIR+ <span className="font-light text-blue-600">PRO</span></span>
                <span className="mt-1 hidden whitespace-nowrap text-xs font-semibold text-slate-600 sm:block lg:hidden 2xl:block">{t('landing.tagline')}</span>
              </span>
            </a>

            <nav className="ml-auto hidden items-center gap-4 lg:flex xl:gap-6" aria-label={t('landing.navLabel')}>
              {navItems.map(([label, href]) => (
                <a key={href} href={href} className={`inline-flex min-h-11 items-center whitespace-nowrap rounded text-sm font-medium text-slate-600 transition hover:text-blue-700 ${FOCUS}`}>
                  {label}
                </a>
              ))}
            </nav>

            <div className="hidden items-center gap-2 lg:flex">
              {/* Entre 1024 et 1183 px, langue et connexion restent dans le menu, faute de place. */}
              <div className="hidden min-[74rem]:block"><LanguageSelector /></div>
              <button type="button" onClick={() => openAuth('login')} className={`hidden min-h-11 whitespace-nowrap rounded-full px-2 py-2 text-sm font-semibold min-[74rem]:block xl:px-3 text-slate-700 transition hover:text-blue-700 ${FOCUS}`}>
                {t('landing.login')}
              </button>
              <button type="button" onClick={openCreate} className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full bg-slate-950 px-4 py-2.5 xl:px-5 text-sm font-semibold text-white transition hover:bg-slate-800 ${FOCUS}`}>
                {t('landing.start')} <ArrowUpRight size={17} className="hidden xl:block" />
              </button>
            </div>

            <button
              type="button"
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-950 text-white min-[74rem]:hidden ${FOCUS}`}
              onClick={() => setMenuOpen(value => !value)}
              aria-label={menuOpen ? t('common.close') : t('nav.menu')}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
          <NavWing flipped detached={scrolled} />
        </div>

        {menuOpen && (
          <div className="pointer-events-auto absolute inset-x-6 top-20 max-h-[calc(100dvh-96px)] overflow-y-auto sm:inset-x-9 rounded-3xl bg-white px-4 py-4 shadow-xl shadow-blue-950/10 min-[74rem]:hidden">
            <nav className="mx-auto flex max-w-7xl flex-col gap-1" aria-label={t('landing.navLabel')}>
              {navItems.map(([label, href]) => (
                <a key={href} href={href} onClick={closeMenu} className={`flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 ${FOCUS}`}>
                  {label}
                </a>
              ))}
              <div className="mt-2 border-t border-slate-100 pt-3">
                <LanguageSelector className="w-full justify-between px-3" />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                <button type="button" onClick={() => openAuth('login')} className={`min-h-11 rounded-xl border border-slate-200 px-3 text-sm font-bold ${FOCUS}`}>
                  {t('landing.login')}
                </button>
                <button type="button" onClick={openCreate} className={`min-h-11 rounded-xl bg-slate-950 px-3 text-sm font-bold text-white ${FOCUS}`}>
                  {t('landing.start')}
                </button>
                <button type="button" onClick={openJoin} className={`col-span-2 min-h-11 rounded-xl px-3 text-xs font-semibold text-slate-600 underline underline-offset-4 ${FOCUS}`}>
                  {t('landing.requestAccess')}
                </button>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main>
        {/* Accueil */}
        <section id="accueil" className="relative isolate mx-2 -mt-[60px] scroll-mt-24 overflow-hidden rounded-t-3xl sm:mx-3">
          <HeroBackdrop />

          <div className="mx-auto max-w-7xl px-4 pb-12 pt-24 text-center sm:px-6 sm:pt-28 md:pb-0 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 lg:px-8 lg:pb-16 lg:pt-28 lg:text-left">
            <div className="mx-auto max-w-3xl lg:col-span-5 lg:mx-0">
              <p data-reveal className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white/80 px-3 py-1.5 text-xs font-semibold text-blue-800">
                <HardHat size={14} /> {t('landing.heroEyebrow')}
              </p>
              <h1 data-reveal className="mt-5 text-[2rem] font-black leading-[1.05] tracking-tight text-slate-950 sm:text-5xl lg:text-4xl xl:text-[2.75rem]">
                {t('landing.heroTitle')}
                <span className="mt-2 block text-blue-700">{t('landing.heroTitleAccent')}</span>
              </h1>
              <p data-reveal className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-800 sm:text-lg lg:mx-0">
                {t('landing.heroText')}
              </p>

              <div data-reveal className="mt-7 flex flex-col justify-center gap-3 sm:flex-row lg:flex-wrap lg:justify-start">
                <button type="button" onClick={openCreate} className={`group inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-700/25 lg:px-5 xl:px-6 transition hover:bg-blue-800 ${FOCUS}`}>
                  {t('landing.start')} <ArrowRight size={17} className="transition group-hover:translate-x-0.5" />
                </button>
                <a href="#fonctionnalites" className={`inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white/80 px-6 py-3.5 text-sm font-bold text-slate-900 lg:px-5 xl:px-6 transition hover:bg-white ${FOCUS}`}>
                  {t('landing.discover')}
                </a>
              </div>

              <div data-reveal className="mt-2 flex flex-wrap items-center justify-center gap-x-1.5 text-sm text-slate-800 lg:justify-start">
                <span>{t('landing.existingCode')}</span>
                <button type="button" onClick={openJoin} className={`min-h-11 rounded font-semibold text-blue-800 underline underline-offset-4 transition hover:text-blue-950 ${FOCUS}`}>
                  {t('landing.requestAccess')}
                </button>
              </div>

              <ul data-reveal className="mt-6 flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-6 lg:flex-col lg:items-start">
                {['landing.heroPoint1', 'landing.heroPoint2', 'landing.heroPoint3'].map(key => (
                  <li key={key} className="flex items-center gap-2 text-xs font-semibold leading-5 text-slate-800">
                    <Check size={15} className="shrink-0 text-blue-700" /> {t(key)}
                  </li>
                ))}
              </ul>
            </div>

            <div data-reveal className="mt-10 lg:col-span-7 lg:mt-0">
              <HeroShowcase t={t} />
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
            <div className="mx-auto mt-10 grid max-w-6xl gap-5 lg:grid-cols-3">
              {plans.map(({ id, items, featured }, index) => (
                <article
                  key={id}
                  data-reveal
                  style={{ transitionDelay: `${index * 80}ms` }}
                  className={`relative flex flex-col rounded-3xl border p-7 ${featured ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-200 bg-white text-slate-900'}`}
                >
                  <h3 className="text-2xl font-black">{t(`billing.plans.${id}.name`)}</h3>
                  <p className="mt-3 text-3xl font-black tabular-nums">{t(`landing.${id}Price`)}</p>
                  <p className={`mt-1 text-sm font-semibold tabular-nums ${featured ? 'text-blue-50' : 'text-slate-600'}`}>{t(`landing.${id}Yearly`)}</p>
                  <p className={`mt-4 text-sm leading-6 ${featured ? 'text-blue-50' : 'text-slate-600'}`}>{t(`landing.${id}Description`)}</p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {Array.from({ length: items }, (_, item) => item + 1).map(item => (
                      <li key={item} className={`flex gap-2 text-sm font-semibold leading-5 ${featured ? 'text-white' : 'text-slate-700'}`}>
                        <Check size={16} className={`mt-0.5 shrink-0 ${featured ? 'text-sky-200' : 'text-blue-600'}`} /> {t(`landing.${id}Item${item}`)}
                      </li>
                    ))}
                  </ul>
                  <button type="button" onClick={openCreate} className={`mt-8 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black transition ${featured ? 'bg-white text-blue-800 hover:bg-blue-50' : 'border border-blue-700 text-blue-700 hover:bg-blue-50'}`}>
                    {t('landing.planAction')} <ArrowRight size={16} />
                  </button>
                </article>
              ))}
            </div>
            <article data-reveal className="mx-auto mt-5 flex max-w-6xl flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-7 text-slate-900 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 lg:max-w-xl">
                <h3 className="text-2xl font-black">{t('billing.plans.entreprise.name')}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{t('landing.entrepriseDescription')}</p>
              </div>
              <div className="shrink-0">
                <p className="text-3xl font-black tabular-nums">{t('landing.entreprisePrice')}</p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-slate-600">{t('landing.entrepriseYearly')}</p>
              </div>
              <a href={`mailto:${CONTACT_EMAIL}`} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-blue-700 px-4 py-3 text-sm font-black text-blue-700 transition hover:bg-blue-50">
                {t('landing.entrepriseAction')} <ArrowRight size={16} />
              </a>
            </article>
            <p data-reveal className="mx-auto mt-6 max-w-3xl text-center text-sm leading-6 text-slate-600">{t('landing.offersTools')}</p>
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
