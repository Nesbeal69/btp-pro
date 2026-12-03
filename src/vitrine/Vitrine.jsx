import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileWarning,
  HardHat,
  Menu,
  PackageCheck,
  ShieldCheck,
  Users,
  Wrench,
  X
} from 'lucide-react';
import PrivacyFooter from '../components/PrivacyFooter';

const modules = [
  {
    icon: CalendarDays,
    title: 'Planning',
    description: 'Distribuez les feuilles de route et les tâches du jour à toute l’équipe ou à un équipier précis.',
    gain: 'Chacun sait quoi faire et où intervenir.',
    example: 'Le chef affecte une intervention plomberie à deux compagnons pour mardi matin.',
    color: 'bg-blue-50 text-blue-700'
  },
  {
    icon: PackageCheck,
    title: 'Demandes matériel & fournitures',
    description: 'Centralisez les besoins, les quantités et le suivi de réception du matériel.',
    gain: 'Les demandes ne se perdent plus dans les échanges dispersés.',
    example: 'Un équipier signale les fournitures manquantes; le responsable suit la demande.',
    color: 'bg-amber-50 text-amber-700'
  },
  {
    icon: FileWarning,
    title: 'Réclamations',
    description: 'Documentez les réserves par logement, appartement ou étage, avec photos et rendez-vous.',
    gain: 'Les interventions et leur état restent faciles à retrouver.',
    example: 'Une réserve dans un appartement est enregistrée avec son observation et son suivi.',
    color: 'bg-rose-50 text-rose-700'
  },
  {
    icon: Users,
    title: 'Effectifs',
    description: 'Consultez les membres rattachés au chantier et les informations partagées selon les droits.',
    gain: 'Les contacts utiles sont associés au bon chantier.',
    example: 'Le responsable retrouve les équipiers autorisés sur le chantier actif.',
    color: 'bg-emerald-50 text-emerald-700'
  },
  {
    icon: Wrench,
    title: 'Parc outillage',
    description: 'Suivez l’affectation des outils et des machines, leur disponibilité et leur historique.',
    gain: 'Le matériel est plus simple à localiser et à transmettre.',
    example: 'Une visseuse change d’affectation; son transfert est noté dans le suivi.',
    color: 'bg-violet-50 text-violet-700'
  },
  {
    icon: Clock3,
    title: 'Pointage & absences',
    description: 'Saisissez les heures et signalez une absence ou une demande de correction.',
    gain: 'Les informations horaires sont regroupées par chantier.',
    example: 'Un équipier soumet son pointage; le responsable le vérifie.',
    color: 'bg-cyan-50 text-cyan-700'
  }
];

const personaCopy = {
  responsable: {
    label: 'Chef d’équipe / Responsable',
    title: 'Piloter sans courir après l’information.',
    text: 'Préparez les interventions, répartissez les tâches, suivez le matériel et gardez une vue claire sur l’activité de votre chantier.',
    points: ['Un planning partagé et ciblé', 'Des demandes et réserves suivies', 'Des accès membres validés par chantier']
  },
  equipier: {
    label: 'Équipier terrain',
    title: 'Retrouver les consignes utiles, au bon moment.',
    text: 'Consultez vos tâches, transmettez un besoin matériel, signalez une réserve et renseignez votre pointage depuis un espace unique.',
    points: ['Vos tâches et informations de chantier', 'Des demandes faciles à transmettre', 'Un pointage soumis au responsable']
  }
};

const steps = [
  {
    number: '01',
    title: 'Un espace par chantier',
    text: 'Le responsable partage le code du chantier et son équipe demande à le rejoindre.'
  },
  {
    number: '02',
    title: 'Les accès sont validés',
    text: 'Le responsable vérifie les demandes et attribue les droits adaptés aux membres.'
  },
  {
    number: '03',
    title: 'Le suivi devient quotidien',
    text: 'L’équipe retrouve planning, demandes, outillage, réserves et pointages dans l’espace autorisé.'
  }
];

const offers = [
  {
    name: 'Équipe / Chantier',
    eyebrow: 'Pour organiser le terrain',
    description: 'Un espace de travail partagé pour le suivi d’une équipe et de son chantier.',
    items: ['Planning et tâches', 'Demandes et réclamations', 'Effectifs, outillage et pointage'],
    action: 'Demander un accès',
    featured: false
  },
  {
    name: 'Multi-chantiers & Pilotage',
    eyebrow: 'Pour les équipes qui évoluent',
    description: 'Une organisation adaptée aux responsables qui suivent plusieurs chantiers.',
    items: ['Accès aux chantiers autorisés', 'Changement de chantier actif', 'Droits gérés par chantier'],
    action: 'Échanger sur vos besoins',
    featured: true
  },
  {
    name: 'Sur-mesure / Déploiement',
    eyebrow: 'Pour une organisation spécifique',
    description: 'Un échange pour cadrer le périmètre, les équipes et les modalités de déploiement.',
    items: ['Étude de votre organisation', 'Cadrage des accès', 'Accompagnement au déploiement'],
    action: 'Nous contacter',
    featured: false
  }
];

function SectionHeading({ eyebrow, title, text, centered = false }) {
  return (
    <div className={`max-w-3xl ${centered ? 'mx-auto text-center' : ''}`}>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-base leading-7 text-slate-600">{text}</p>}
    </div>
  );
}

export default function Vitrine({ onOpenAuth }) {
  const [persona, setPersona] = useState('responsable');
  const [menuOpen, setMenuOpen] = useState(false);
  const currentPersona = personaCopy[persona];
  const navItems = [
    ['Accueil', '#accueil'],
    ['Modules', '#modules'],
    ['Fonctionnement & offres', '#fonctionnement'],
    ['Sécurité', '#securite'],
    ['Contact', '#contact']
  ];

  const openAuth = (mode = 'login') => {
    setMenuOpen(false);
    onOpenAuth(mode);
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="min-h-screen overflow-hidden bg-[#f7f8f6] text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#accueil" onClick={closeMenu} className="flex items-center gap-3" aria-label="Bâtir+ Pro, accueil">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950 text-amber-400">
              <HardHat size={25} strokeWidth={2.2} />
            </span>
            <span className="leading-none">
              <span className="block text-lg font-black tracking-tight">BÂTIR<span className="text-amber-600">+</span></span>
              <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.22em] text-slate-500">Pro · Coordination chantier</span>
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
            <button type="button" onClick={() => openAuth('login')} className="px-3 py-2 text-sm font-bold text-slate-700 hover:text-slate-950">
              Se connecter
            </button>
            <button type="button" onClick={() => openAuth('register')} className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800">
              Demander un accès <ArrowRight size={16} />
            </button>
          </div>

          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-800 lg:hidden"
            onClick={() => setMenuOpen(value => !value)}
            aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        {menuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 shadow-lg lg:hidden">
            <nav className="mx-auto flex max-w-7xl flex-col gap-1" aria-label="Navigation mobile">
              {navItems.map(([label, href]) => (
                <a key={href} href={href} onClick={closeMenu} className="rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                  {label}
                </a>
              ))}
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                <button type="button" onClick={() => openAuth('login')} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold">
                  Se connecter
                </button>
                <button type="button" onClick={() => openAuth('register')} className="rounded-xl bg-slate-950 px-3 py-2.5 text-sm font-bold text-white">
                  Demander un accès
                </button>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main>
        <section id="accueil" className="scroll-mt-24">
          <div className="relative isolate overflow-hidden bg-slate-950">
            <div className="absolute inset-0 -z-10 opacity-30" aria-hidden="true">
              <div className="absolute -right-32 -top-40 h-[34rem] w-[34rem] rounded-full bg-amber-500/30 blur-3xl" />
              <div className="absolute -bottom-48 left-1/4 h-[30rem] w-[30rem] rounded-full bg-blue-500/20 blur-3xl" />
              <div className="absolute inset-0 opacity-[0.13]" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.22) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.22) 1px, transparent 1px)', backgroundSize: '48px 48px' }} />
            </div>

            <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_.95fr] lg:px-8 lg:py-24">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  Coordination opérationnelle pour le BTP
                </div>
                <h1 className="mt-6 text-4xl font-black leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                  Le chantier avance.
                  <span className="block text-amber-400">L’information aussi.</span>
                </h1>
                <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
                  Planning, équipe, matériel et suivi terrain réunis dans un espace clair, organisé par chantier et adapté aux rôles de chacun.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <button type="button" onClick={() => openAuth('login')} className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-950/20 transition hover:bg-amber-300">
                    Se connecter <ArrowRight size={17} />
                  </button>
                  <a href="#modules" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-white/10">
                    Découvrir les modules <ChevronRight size={17} />
                  </a>
                </div>
                <p className="mt-5 text-xs leading-5 text-slate-400">
                  Déjà un code chantier ? Demandez votre accès auprès du responsable de votre équipe.
                </p>
              </div>

              <div className="relative mx-auto w-full max-w-xl">
                <div className="absolute -left-4 top-10 hidden rounded-xl border border-white/10 bg-slate-900/90 px-4 py-3 text-xs text-slate-200 shadow-xl sm:block">
                  <span className="flex items-center gap-2 font-semibold"><ShieldCheck size={16} className="text-emerald-400" /> Accès par chantier</span>
                </div>
                <div className="rounded-[1.75rem] border border-white/15 bg-white p-3 shadow-2xl shadow-black/30 sm:p-4">
                  <div className="rounded-[1.25rem] bg-[#f4f5f2] p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Aperçu de l’espace</p>
                        <h2 className="mt-1 text-lg font-black text-slate-950">Chantier · Résidence</h2>
                        <p className="mt-1 text-xs text-slate-500">Coordination du jour</p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" /> En cours
                      </span>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700"><CalendarDays size={15} className="text-blue-700" /> Planning</div>
                        <p className="mt-3 text-sm font-extrabold text-slate-950">Tâches du jour</p>
                        <p className="mt-1 text-[11px] text-slate-500">Feuille de route partagée</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700"><Users size={15} className="text-emerald-700" /> Équipe</div>
                        <div className="mt-3 flex -space-x-2">
                          {['AB', 'ML', 'JD'].map(initials => (
                            <span key={initials} className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-[9px] font-black text-slate-700">{initials}</span>
                          ))}
                          <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-amber-100 text-[9px] font-black text-amber-800">+</span>
                        </div>
                        <p className="mt-2 text-[11px] text-slate-500">Membres autorisés</p>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-slate-800">Suivi terrain</p>
                        <span className="text-[10px] font-semibold text-slate-400">Exemple d’interface</span>
                      </div>
                      <div className="mt-3 space-y-3">
                        {[
                          ['Demande de fournitures', 'À traiter', 'bg-amber-100 text-amber-800'],
                          ['Réserve logement', 'En suivi', 'bg-blue-100 text-blue-800'],
                          ['Pointage équipe', 'À soumettre', 'bg-slate-100 text-slate-600']
                        ].map(([label, status, color]) => (
                          <div key={label} className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
                            <span className="text-xs font-medium text-slate-700">{label}</span>
                            <span className={`rounded-full px-2 py-1 text-[9px] font-bold ${color}`}>{status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="absolute -bottom-5 right-4 hidden rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xl sm:block">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Organisation</p>
                  <p className="mt-1 flex items-center gap-2 text-xs font-bold text-slate-800"><ClipboardCheck size={15} className="text-amber-600" /> Une vue structurée, au même endroit</p>
                </div>
              </div>
            </div>
          </div>

          <div className="border-b border-slate-200 bg-white">
            <div className="mx-auto grid max-w-7xl divide-y divide-slate-200 px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6 lg:px-8">
              {[
                ['Un espace par chantier', 'Les informations restent rattachées au bon projet.'],
                ['Suivi partagé', 'Les mises à jour sont consultables par les personnes autorisées.'],
                ['Mode repos', 'Les notifications respectent les horaires définis dans l’application.']
              ].map(([title, text]) => (
                <div key={title} className="flex gap-3 py-5 sm:px-6 lg:px-8">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700"><Check size={16} /></span>
                  <div><p className="text-sm font-bold text-slate-900">{title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{text}</p></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <SectionHeading
            eyebrow="Une organisation plus lisible"
            title="Du terrain au suivi, sans perdre le fil."
            text="Quand les consignes et les demandes sont dispersées, le suivi devient difficile. Bâtir+ Pro rassemble les informations opérationnelles autour du chantier."
            centered
          />
          <div className="mt-12 grid gap-5 lg:grid-cols-2">
            <article className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Avant · informations dispersées</p>
              <h3 className="mt-3 text-2xl font-black text-slate-800">On cherche, on relance, on recoupe.</h3>
              <ul className="mt-6 space-y-4">
                {['Consignes partagées sur plusieurs canaux', 'Demandes de matériel difficiles à suivre', 'Réserves et interventions à retrouver', 'Pointages transmis de façon hétérogène'].map(text => (
                  <li key={text} className="flex gap-3 text-sm leading-6 text-slate-600"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />{text}</li>
                ))}
              </ul>
            </article>
            <article className="relative overflow-hidden rounded-3xl bg-slate-950 p-6 text-white sm:p-8">
              <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-amber-400/10 blur-2xl" aria-hidden="true" />
              <p className="relative text-xs font-black uppercase tracking-[0.16em] text-amber-400">Après · pilotage centralisé</p>
              <h3 className="relative mt-3 text-2xl font-black">Un chantier, un espace de suivi.</h3>
              <ul className="relative mt-6 space-y-4">
                {['Les feuilles de route sont consultables par l’équipe', 'Les demandes gardent leur statut et leur contexte', 'Les accès sont liés au chantier et aux rôles', 'Les informations utiles sont regroupées au quotidien'].map(text => (
                  <li key={text} className="flex gap-3 text-sm leading-6 text-slate-300"><Check size={18} className="mt-1 shrink-0 text-amber-400" />{text}</li>
                ))}
              </ul>
            </article>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[.8fr_1.2fr] lg:px-8 lg:py-20">
            <div>
              <SectionHeading
                eyebrow="Des bénéfices selon votre rôle"
                title="Un même chantier, des besoins différents."
                text="Choisissez votre profil pour découvrir comment l’espace accompagne les responsabilités du quotidien."
              />
              <div className="mt-7 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button type="button" onClick={() => setPersona('responsable')} aria-pressed={persona === 'responsable'} className={`rounded-lg px-4 py-2.5 text-xs font-bold transition sm:text-sm ${persona === 'responsable' ? 'bg-slate-950 text-white shadow' : 'text-slate-600 hover:text-slate-950'}`}>
                  Responsable
                </button>
                <button type="button" onClick={() => setPersona('equipier')} aria-pressed={persona === 'equipier'} className={`rounded-lg px-4 py-2.5 text-xs font-bold transition sm:text-sm ${persona === 'equipier' ? 'bg-slate-950 text-white shadow' : 'text-slate-600 hover:text-slate-950'}`}>
                  Équipier terrain
                </button>
              </div>
            </div>
            <div className="rounded-3xl border border-amber-200 bg-amber-50/60 p-6 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-800">{currentPersona.label}</p>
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
            eyebrow="Les modules"
            title="Les outils du quotidien, réunis."
            text="Chaque module répond à un besoin terrain concret et contribue à garder une trace claire des opérations."
            centered
          />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {modules.map(({ icon: Icon, title, description, gain, example, color }) => (
              <article key={title} className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-slate-300 hover:shadow-lg sm:p-6">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}><Icon size={21} /></div>
                <h3 className="mt-5 text-lg font-black text-slate-950">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Gain terrain</p>
                  <p className="mt-1 text-xs font-semibold leading-5 text-slate-700">{gain}</p>
                </div>
                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Exemple</p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">{example}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="fonctionnement" className="scroll-mt-24 bg-slate-950 py-20 text-white sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow="Fonctionnement"
              title="Une mise en route en trois étapes."
              text="Un parcours simple pour rattacher les bonnes personnes au bon chantier et commencer le suivi."
            />
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {steps.map(step => (
                <article key={step.number} className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
                  <span className="text-3xl font-black text-amber-400">{step.number}</span>
                  <h3 className="mt-5 text-lg font-black">{step.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-slate-300">{step.text}</p>
                </article>
              ))}
            </div>
            <div className="mt-20">
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
                <SectionHeading
                  eyebrow="Offres & accès"
                  title="Un cadre adapté à votre organisation."
                  text="Le périmètre se définit selon vos équipes et vos chantiers. Contactez-nous pour échanger sur les modalités."
                />
                <p className="max-w-xs text-xs leading-5 text-slate-400">Pas de tarif affiché sans connaître le nombre de chantiers, les rôles et le mode de déploiement souhaité.</p>
              </div>
              <div className="mt-9 grid gap-4 lg:grid-cols-3">
                {offers.map(offer => (
                  <article key={offer.name} className={`flex flex-col rounded-2xl border p-6 ${offer.featured ? 'border-amber-400 bg-amber-400 text-slate-950' : 'border-white/10 bg-white/[0.04] text-white'}`}>
                    <p className={`text-[10px] font-black uppercase tracking-[0.16em] ${offer.featured ? 'text-amber-950/70' : 'text-amber-400'}`}>{offer.eyebrow}</p>
                    <h3 className="mt-3 text-xl font-black">{offer.name}</h3>
                    <p className={`mt-3 min-h-[72px] text-sm leading-6 ${offer.featured ? 'text-slate-800' : 'text-slate-300'}`}>{offer.description}</p>
                    <ul className="mt-4 space-y-3">
                      {offer.items.map(item => (
                        <li key={item} className={`flex gap-2 text-xs font-semibold leading-5 ${offer.featured ? 'text-slate-900' : 'text-slate-200'}`}>
                          <Check size={15} className={`mt-0.5 shrink-0 ${offer.featured ? 'text-slate-950' : 'text-amber-400'}`} />{item}
                        </li>
                      ))}
                    </ul>
                    {offer.name === 'Équipe / Chantier' ? (
                      <button type="button" onClick={() => openAuth('register')} className={`mt-7 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black transition ${offer.featured ? 'bg-slate-950 text-white hover:bg-slate-800' : 'bg-white text-slate-950 hover:bg-slate-200'}`}>
                        {offer.action} <ArrowRight size={16} />
                      </button>
                    ) : (
                      <a href="#contact" className={`mt-7 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black transition ${offer.featured ? 'bg-slate-950 text-white hover:bg-slate-800' : 'bg-white text-slate-950 hover:bg-slate-200'}`}>
                        {offer.action} <ArrowRight size={16} />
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
              eyebrow="Sécurité & cadre"
              title="Les accès suivent l’organisation du chantier."
              text="Bâtir+ Pro structure la consultation des informations autour des chantiers et des droits attribués aux membres."
            />
            <ul className="mt-7 space-y-4">
              {[
                ['Adhésion validée', 'L’accès aux données métier est lié à une adhésion au chantier.'],
                ['Droits par rôle', 'Les actions disponibles dépendent des autorisations attribuées.'],
                ['Mode repos', 'Les notifications peuvent respecter les horaires de travail configurés.']
              ].map(([title, text]) => (
                <li key={title} className="flex gap-4 rounded-xl border border-slate-200 bg-white p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-amber-400"><ShieldCheck size={19} /></span>
                  <div><h3 className="text-sm font-black text-slate-900">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{text}</p></div>
                </li>
              ))}
            </ul>
          </div>
          <div className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-3xl bg-[#e8ece8] p-6 sm:p-8">
            <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full border-[36px] border-white/60" aria-hidden="true" />
            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-700"><Building2 size={15} className="text-amber-700" /> Un périmètre clair</span>
              <h3 className="mt-6 max-w-sm text-3xl font-black leading-tight text-slate-950">Chaque équipe retrouve son espace de travail.</h3>
              <p className="mt-4 max-w-sm text-sm leading-6 text-slate-600">Les données affichées sont rattachées au chantier actif et aux autorisations de l’utilisateur.</p>
            </div>
            <div className="relative mt-8 flex items-center gap-3 rounded-2xl border border-white bg-white/80 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800"><ShieldCheck size={21} /></div>
              <div><p className="text-xs font-black text-slate-900">Accès encadré</p><p className="mt-1 text-[11px] text-slate-500">Chantier · adhésion · rôle</p></div>
              <Check className="ml-auto text-emerald-700" size={18} />
            </div>
          </div>
        </section>

        <section id="contact" className="scroll-mt-24 border-y border-slate-200 bg-white">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_auto] lg:items-center lg:px-8 lg:py-20">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">Contact & accès</p>
              <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">Prêt à structurer le suivi de votre chantier ?</h2>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600">Pour rejoindre une équipe, demandez son code chantier au responsable puis créez votre demande d’accès. Pour une présentation, écrivez-nous.</p>
              <a href="mailto:contact@batirpluspro.com" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-slate-800 underline decoration-slate-300 underline-offset-4 hover:text-amber-800">
                contact@batirpluspro.com <ArrowUpRight size={15} />
              </a>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <button type="button" onClick={() => openAuth('register')} className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-black text-slate-950 transition hover:bg-amber-300">
                Demander un accès chantier <ArrowRight size={16} />
              </button>
              <button type="button" onClick={() => openAuth('login')} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-5 py-3.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50">
                J’ai déjà un compte
              </button>
            </div>
          </div>
        </section>
      </main>

      <PrivacyFooter />
    </div>
  );
}
