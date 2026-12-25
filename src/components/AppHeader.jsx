import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  CircleHelp,
  ChevronDown,
  CreditCard,
  Crown,
  Home,
  Key,
  Layers,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Phone,
  Plus,
  Lock,
  Settings,
  X
} from 'lucide-react';
import LanguageSelector from '../i18n/LanguageSelector';
import { PAID_BILLING_PLAN_IDS } from '../utils/billingPlans';
import { isProjectScoped } from '../utils/navigation';
import HeaderSearch from './HeaderSearch';
import UserAvatar from './UserAvatar';
import { FOCUS } from './ui/focus';

// Ferme un menu au clic extérieur ou sur Échap.
function useDismiss(open, setOpen, ref) {
  useEffect(() => {
    if (!open) return undefined;
    const handlePointer = event => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    const handleKey = event => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, setOpen, ref]);
}

// Bouton icône de la barre du haut.
const ICON_BUTTON = `flex h-11 items-center justify-center rounded-lg border border-transparent text-slate-600 transition-colors hover:border-slate-200 hover:bg-slate-50 hover:text-slate-950 md:h-9 ${FOCUS}`;
const MENU = 'absolute top-full z-50 mt-1.5 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg';

function Badge({ count, className = '' }) {
  if (!count) return null;
  return (
    <span className={`flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-extrabold leading-none text-white ${className}`}>
      {count > 99 ? '99+' : count}
    </span>
  );
}

function ProjectSwitcher({ t, project, onNavigateHome }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);
  const ProjectIcon = project.canCreate ? Crown : Layers;

  const run = action => {
    setOpen(false);
    action();
  };

  return (
    <div ref={ref} className="relative min-w-0 flex-1 sm:flex-initial">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={`${project.name} · ${t('common.active')}`}
        className={`flex h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-[13px] font-semibold text-slate-950 transition-colors hover:bg-slate-100 sm:max-w-[16rem] md:h-9 xl:max-w-[22rem] ${FOCUS}`}
      >
        <ProjectIcon className="hidden h-4 w-4 shrink-0 text-slate-500 sm:block" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-left">{project.name}</span>
        <span className={`h-2 w-2 shrink-0 rounded-full ${project.archived ? 'bg-slate-400' : 'bg-emerald-600'}`} aria-hidden="true" />
        <span className="sr-only">{project.archived ? t('billing.archive.badge') : t('common.active')}</span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div role="menu" className={`left-0 w-72 max-w-[calc(100vw-1.5rem)] ${MENU}`}>
          {project.list.length > 0 && (
            <div className="mb-1">
              <p className="px-2.5 py-1 text-xs font-bold text-slate-600">{t('dashboard.myProjects')}</p>
              {project.list.map(item => (
                <button
                  key={item.code}
                  type="button"
                  role="menuitem"
                  onClick={() => run(() => { onNavigateHome(); project.onSwitch(item.code); })}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg min-h-10 px-2.5 py-2 text-left text-[13px] transition ${item.isCurrent ? 'bg-slate-100 font-semibold text-slate-900' : 'text-slate-700 hover:bg-slate-50'}`}
                >
                  <span className="truncate">{item.name}</span>
                  {item.archived && (
                    <span className="shrink-0 rounded-full bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{t('billing.archive.badge')}</span>
                  )}
                  {item.isCurrent && !item.archived && (
                    <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800">{t('common.active')}</span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1 border-t border-slate-100 pt-1">
            <button type="button" role="menuitem" onClick={() => run(project.onCreate)} className="flex w-full items-center gap-2 rounded-lg min-h-10 px-2.5 py-2 text-left text-[13px] font-semibold text-slate-900 transition hover:bg-slate-50">
              <Plus className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" /> {t('dashboard.createProject')}
              {!project.canCreate && <Lock className="ml-auto h-3 w-3 text-slate-500" aria-hidden="true" />}
              {project.canCreate && project.createLocked && (
                <span title={t('billing.locked')} className="ml-auto inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">
                  <Lock className="h-3 w-3" aria-hidden="true" /> {t('billing.proOnly')}
                </span>
              )}
            </button>
            <button type="button" role="menuitem" onClick={() => run(project.onJoin)} className="flex w-full items-center gap-2 rounded-lg min-h-10 px-2.5 py-2 text-left text-[13px] font-semibold text-slate-700 transition hover:bg-slate-50">
              <Key className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" /> {t('dashboard.joinProject')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Mention discrète de la formule payée du chantier actif (« PRO ») ; « Essentiel » seulement pour un
// administrateur, sous forme de bouton vers le passage en Pro.
function PlanBadge({ t, plan }) {
  const base = 'hidden shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-none sm:inline-flex lg:max-xl:hidden';
  if (PAID_BILLING_PLAN_IDS.includes(plan.id)) {
    const name = t(`billing.plans.${plan.id}.name`);
    const label = t('billing.badgeTitle', { plan: name });
    return (
      <span title={label} aria-label={label} className={`${base} border-slate-300 uppercase text-slate-600`}>
        {name}
      </span>
    );
  }
  if (plan.id !== 'essentiel' || !plan.onUpgrade) return null;
  return (
    <button
      type="button"
      onClick={plan.onUpgrade}
      aria-haspopup="dialog"
      title={t('billing.upgradeHint')}
      aria-label={t('billing.upgradeHint')}
      className={`${base} border-blue-600 text-blue-700 transition-colors hover:text-blue-900`}
    >
      {t('billing.plans.essentiel.name')}
    </button>
  );
}

function RestModeToggle({ t, restMode }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg min-h-10 px-2.5 py-2 text-[13px] font-medium text-slate-800 hover:bg-slate-100">
      <span className="flex items-center gap-2">
        <Moon className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('notifications.restMode')}
      </span>
      <input
        type="checkbox"
        checked={restMode.enabled}
        onChange={event => restMode.onToggle(event.target.checked)}
        className="h-4 w-4 cursor-pointer rounded text-blue-600 focus:ring-blue-500"
      />
    </label>
  );
}

function ProfileMenu({ t, user, project, restMode, onOpenProfile, onOpenBilling, onOpenCompany, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);

  return (
    <div ref={ref} className="relative hidden lg:block">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t('nav.accountMenu')}
        title={user.fullName}
        className="flex items-center gap-1 rounded-lg p-0.5 pr-1.5 transition-colors hover:bg-slate-100"
      >
        <UserAvatar user={user} />
        <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div role="menu" className={`right-0 w-72 ${MENU}`}>
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3">
            <UserAvatar user={user} size="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{user.fullName}</p>
              <p className="truncate text-xs text-slate-600">{user.roleLabel}</p>
              {project && (
                <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" aria-hidden="true" />
                  <span className="truncate">{project.name} · {t('common.active')}</span>
                </p>
              )}
            </div>
          </div>

          <div className="mt-1 space-y-0.5">
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenProfile(); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-slate-800 hover:bg-slate-100">
              <Settings className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('nav.profile')}
            </button>
            {onOpenCompany && (
              <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenCompany(); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-slate-800 hover:bg-slate-100">
                <Building2 className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('companyView.menu')}
              </button>
            )}
            {onOpenBilling && (
              <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenBilling(); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium text-slate-800 hover:bg-slate-100">
                <CreditCard className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('billing.subscription.menu')}
              </button>
            )}
            <div className="px-2.5 py-1.5 xl:hidden">
              <LanguageSelector className="w-full justify-between" />
            </div>
            <RestModeToggle t={t} restMode={restMode} />
          </div>

          <div className="mt-1 border-t border-slate-100 pt-1">
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onLogout(); }} className="flex w-full items-center gap-2 rounded-lg min-h-10 px-2.5 py-2 text-left text-[13px] font-bold text-red-600 hover:bg-red-50">
              <LogOut className="h-4 w-4" aria-hidden="true" /> {t('common.logout')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MobileMenu({ t, items, activeTab, onNavigate, restMode, onOpenProfile, onOpenBilling, onOpenCompany, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);

  return (
    <div ref={ref} className="relative lg:hidden">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-label={open ? t('common.close') : t('nav.menu')}
        aria-expanded={open}
        aria-controls="mobile-module-menu"
        className={`app-key flex h-11 w-11 items-center justify-center md:h-9 md:w-9 ${FOCUS}`}
      >
        {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
      </button>

      {open && (
        <div
          id="mobile-module-menu"
          role="menu"
          className={`right-0 max-h-[calc(100dvh-5rem)] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto ${MENU}`}
        >
          {items.map(({ tab, label, Icon, badge, locked }) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="menuitem"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => { setOpen(false); onNavigate(tab); }}
                className={`flex w-full items-center gap-3 rounded-lg min-h-11 px-3 py-2 text-left text-sm font-semibold transition-colors ${isActive ? 'bg-slate-100 text-slate-950' : 'text-slate-800 hover:bg-slate-100'}`}
              >
                <Icon className={`h-5 w-5 ${isActive ? 'text-blue-600' : 'text-slate-500'}`} aria-hidden="true" />
                <span className="flex-1">{label}</span>
                <Badge count={badge} />
                {locked && <><Lock className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" data-nav-locked={tab} /><span className="sr-only">{t('billing.paidTab.badge')}</span></>}
              </button>
            );
          })}
          <div className="mt-1 border-t border-slate-100 px-2 py-2">
            <LanguageSelector className="w-full justify-between" />
          </div>
          <div className="space-y-1 border-t border-slate-100 p-1 pt-2">
            <RestModeToggle t={t} restMode={restMode} />
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenProfile(); }} className="flex w-full items-center gap-3 rounded-lg min-h-11 px-3 py-2 text-left text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100">
              <Settings className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('nav.profile')}
            </button>
            {onOpenCompany && (
              <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenCompany(); }} className="flex w-full items-center gap-3 rounded-lg min-h-11 px-3 py-2 text-left text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100">
                <Building2 className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('companyView.menu')}
              </button>
            )}
            {onOpenBilling && (
              <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenBilling(); }} className="flex w-full items-center gap-3 rounded-lg min-h-11 px-3 py-2 text-left text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100">
                <CreditCard className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('billing.subscription.menu')}
              </button>
            )}
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onLogout(); }} className="flex w-full items-center gap-3 rounded-lg min-h-11 px-3 py-2 text-left text-sm font-bold text-red-600 transition-colors hover:bg-red-50">
              <LogOut className="h-4 w-4" aria-hidden="true" /> {t('common.logout')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Barre du haut de l'application connectée : le chemin (accueil / chantier / module) à gauche, les outils à droite.
 * - Le chantier est un niveau du chemin et son menu permet d'en changer. Une vue qui dépasse un chantier
 *   (groupe `scope` de src/utils/navigation.js) n'affiche pas ce niveau.
 * - Les modules sont dans la barre latérale (AppSidebar, ≥ 1024px) ou dans le menu mobile (< 1024px).
 * - Recherche dès 1024px ; langue dès 1280px, sinon dans le menu avatar.
 * - Mode repos, profil et déconnexion regroupés dans le menu avatar ou dans le menu mobile.
 */
export default function AppHeader({
  t,
  navItems,
  activeTab,
  onNavigate,
  project,
  chat,
  phoneRequests,
  notifications,
  help = null,
  getSearchEntries = null,
  plan = null,
  user,
  restMode,
  onOpenProfile,
  onOpenBilling = null,
  onOpenCompany = null,
  onLogout,
}) {
  const activeLabel = navItems.find(item => item.tab === activeTab)?.label || (activeTab === 'chat' ? t('nav.chat') : '');
  const showProject = project && isProjectScoped(navItems, activeTab);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="flex h-14 items-center gap-2 px-2 sm:px-4 lg:h-[calc(var(--app-header)-1px)] lg:gap-3 lg:px-6">
        <button type="button" onClick={() => onNavigate('dashboard')} aria-label={t('nav.home')} className={`hidden shrink-0 items-center gap-2 rounded-lg text-left lg:flex ${FOCUS}`}>
          <img src="/logo-off.png" alt="" className="h-8 w-8 object-contain" />
          <span className="whitespace-nowrap text-[15px] font-bold text-slate-950 max-xl:sr-only">BÂTIR+ <span className="font-medium text-blue-600">PRO</span></span>
        </button>
        <nav aria-label={t('nav.breadcrumb')} className="min-w-0 flex-1">
          <ol className="flex min-w-0 items-center text-[13px]">
            <li className="shrink-0">
              <button type="button" onClick={() => onNavigate('dashboard')} aria-label={t('nav.home')} title={t('nav.home')} className={`w-10 md:w-9 ${ICON_BUTTON}`}>
                <img src="/logo-off.png" alt="" className="h-8 w-8 object-contain lg:hidden" />
                <Home className="hidden h-4 w-4 lg:block" aria-hidden="true" />
              </button>
            </li>
            {showProject && (
              <li className="flex min-w-0 items-center gap-1">
                <span className="hidden text-slate-500 sm:inline" aria-hidden="true">/</span>
                <ProjectSwitcher t={t} project={project} onNavigateHome={() => onNavigate('dashboard')} />
                {plan && <PlanBadge t={t} plan={plan} />}
              </li>
            )}
            {activeLabel && (
              <li aria-current="page" className="hidden shrink-0 items-center gap-2 pl-2 md:flex">
                <span className="text-slate-500" aria-hidden="true">/</span>
                <span className="whitespace-nowrap text-slate-700">{activeLabel}</span>
              </li>
            )}
          </ol>
        </nav>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          {getSearchEntries && <div className="mr-1 hidden lg:block"><HeaderSearch t={t} getEntries={getSearchEntries} /></div>}
          <div className="mr-1 hidden xl:block"><LanguageSelector /></div>
          {phoneRequests.count > 0 && (
            <button
              type="button"
              onClick={phoneRequests.onOpen}
              title={phoneRequests.label}
              aria-label={phoneRequests.label}
              className={`flex h-11 items-center gap-1 rounded-lg border border-amber-300 bg-amber-100 px-2.5 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-200 md:h-9 ${FOCUS}`}
            >
              <Phone className="h-4 w-4" aria-hidden="true" /> {phoneRequests.count}
            </button>
          )}

          {chat.visible && (
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              aria-label={chat.ariaLabel}
              title={chat.ariaLabel}
              aria-current={activeTab === 'chat' ? 'page' : undefined}
              className={`min-w-10 gap-1.5 px-2.5 text-[13px] font-medium ${ICON_BUTTON} ${activeTab === 'chat' ? 'border-slate-200! bg-slate-100 text-slate-950' : ''}`}
            >
              <span className="relative flex h-4 w-4 items-center justify-center">
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <Badge count={chat.unread} className="absolute -right-2 -top-2" />
              </span>
              <span className="hidden xl:inline">{t('nav.chat')}</span>
            </button>
          )}

          {help && (
            <button
              type="button"
              onClick={help.onOpen}
              aria-haspopup="dialog"
              title={t('help.button')}
              aria-label={t('help.button')}
              className={`w-10 ${ICON_BUTTON}`}
            >
              <CircleHelp className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={notifications.onToggle}
              aria-expanded={notifications.open}
              aria-controls="notification-popover"
              title={t('nav.notifications')}
              aria-label={t('nav.notifications')}
              className={`relative w-10 ${ICON_BUTTON}`}
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              {notifications.unread > 0 && (
                <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none text-white">
                  {notifications.unread > 99 ? '99+' : notifications.unread}
                </span>
              )}
            </button>
            {notifications.open && notifications.panel}
          </div>

          <ProfileMenu t={t} user={user} project={project} restMode={restMode} onOpenProfile={onOpenProfile} onOpenBilling={onOpenBilling} onOpenCompany={onOpenCompany} onLogout={onLogout} />
          <MobileMenu t={t} items={navItems} activeTab={activeTab} onNavigate={onNavigate} restMode={restMode} onOpenProfile={onOpenProfile} onOpenBilling={onOpenBilling} onOpenCompany={onOpenCompany} onLogout={onLogout} />
        </div>
      </div>
    </header>
  );
}
