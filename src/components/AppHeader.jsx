import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  Building2,
  CircleHelp,
  ChevronDown,
  CreditCard,
  Crown,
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

function Badge({ count, className = '' }) {
  if (!count) return null;
  return (
    <span className={`flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-black leading-none text-white ${className}`}>
      {count > 99 ? '99+' : count}
    </span>
  );
}

function Avatar({ user, size = 'h-9 w-9' }) {
  return user.photoURL ? (
    <img src={user.photoURL} alt="" className={`${size} shrink-0 rounded-full border-2 border-blue-600/30 object-cover`} />
  ) : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white shadow-md shadow-blue-600/20`}>
      {user.initial}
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
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={`${project.name} · ${t('common.active')}`}
        className="flex min-w-0 max-w-[9.5rem] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 shadow-xs transition hover:bg-slate-50 sm:max-w-[12rem] lg:max-w-[8.5rem] xl:max-w-[12rem]"
      >
        <ProjectIcon className={`h-3.5 w-3.5 shrink-0 ${project.canCreate ? 'text-amber-500' : 'text-slate-500'}`} aria-hidden="true" />
        <span className="min-w-0 truncate">{project.name}</span>
        <span className={`h-2 w-2 shrink-0 rounded-full ${project.archived ? 'bg-slate-400' : 'bg-emerald-500'}`} aria-hidden="true" />
        <span className="sr-only">{project.archived ? t('billing.archive.badge') : t('common.active')}</span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div role="menu" className="absolute left-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
          {project.list.length > 0 && (
            <div className="mb-1">
              <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{t('dashboard.myProjects')}</p>
              {project.list.map(item => (
                <button
                  key={item.code}
                  type="button"
                  role="menuitem"
                  onClick={() => run(() => { onNavigateHome(); project.onSwitch(item.code); })}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${item.isCurrent ? 'bg-slate-100 font-semibold text-slate-900' : 'text-slate-700 hover:bg-slate-50'}`}
                >
                  <span className="truncate">{item.name}</span>
                  {item.archived && (
                    <span className="shrink-0 rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">{t('billing.archive.badge')}</span>
                  )}
                  {item.isCurrent && !item.archived && (
                    <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">{t('common.active')}</span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1 border-t border-slate-100 pt-1">
            <button type="button" role="menuitem" onClick={() => run(project.onCreate)} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-slate-900 transition hover:bg-slate-50">
              <Plus className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" /> {t('dashboard.createProject')}
              {!project.canCreate && <Lock className="ml-auto h-3 w-3 text-slate-400" aria-hidden="true" />}
              {project.canCreate && project.createLocked && (
                <span title={t('billing.locked')} className="ml-auto inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                  <Lock className="h-3 w-3" aria-hidden="true" /> {t('billing.proOnly')}
                </span>
              )}
            </button>
            <button type="button" role="menuitem" onClick={() => run(project.onJoin)} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
              <Key className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" /> {t('dashboard.joinProject')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Mention discrète de la formule du chantier actif : « PRO » ; « Essentiel » seulement pour un
// administrateur, sous forme de bouton vers le passage en Pro.
function PlanBadge({ t, plan }) {
  const base = 'hidden shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wider sm:inline-flex';
  if (plan.id === 'pro') {
    const label = t('billing.badgeTitle', { plan: t('billing.plans.pro.name') });
    return (
      <span title={label} aria-label={label} className={`${base} border-slate-200 text-slate-500`}>
        PRO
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
      className={`${base} border-dashed border-slate-300 text-slate-400 transition-colors hover:border-slate-400 hover:text-slate-600`}
    >
      {t('billing.plans.essentiel.name')}
    </button>
  );
}

function RestModeToggle({ t, restMode }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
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

function ProfileMenu({ t, user, project, restMode, onOpenProfile, onOpenBilling, onOpenCompany, onOpenCompanySite, onLogout }) {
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
        className="flex items-center gap-1 rounded-full p-0.5 pr-1.5 transition hover:bg-slate-100"
      >
        <Avatar user={user} />
        <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
            <Avatar user={user} size="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{user.fullName}</p>
              <p className="truncate text-[11px] font-semibold text-blue-600">{user.roleLabel}</p>
              {project && (
                <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                  <span className="truncate">{project.name} · {t('common.active')}</span>
                </p>
              )}
            </div>
          </div>

          <div className="mt-1 space-y-0.5">
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenProfile(); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-50">
              <Settings className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('nav.profile')}
            </button>
            {onOpenCompanySite && (
              <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenCompanySite(); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-50">
                <Briefcase className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('companySite.menu')}
              </button>
            )}
            {onOpenCompany && (
              <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenCompany(); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-50">
                <Building2 className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('companyView.menu')}
              </button>
            )}
            {onOpenBilling && (
              <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenBilling(); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-50">
                <CreditCard className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('billing.subscription.menu')}
              </button>
            )}
            <div className="px-2.5 py-1.5">
              <LanguageSelector className="w-full justify-between" />
            </div>
            <RestModeToggle t={t} restMode={restMode} />
          </div>

          <div className="mt-1 border-t border-slate-100 pt-1">
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onLogout(); }} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-red-600 hover:bg-red-50">
              <LogOut className="h-4 w-4" aria-hidden="true" /> {t('common.logout')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MoreMenu({ t, items, activeTab, onNavigate }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismiss(open, setOpen, ref);
  if (items.length === 0) return null;

  const activeItem = items.find(item => item.tab === activeTab);
  const hasPending = items.some(item => item.badge > 0);

  return (
    <div ref={ref} className="relative 2xl:hidden">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`relative flex items-center gap-1 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition-all xl:px-4 ${activeItem ? `bg-white shadow-sm ${activeItem.activeClass}` : 'text-slate-600 hover:text-slate-900'}`}
      >
        {activeItem ? activeItem.label : t('nav.more')}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        {(hasPending || (activeItem && !open)) && (
          <span className={`absolute right-1 top-1 h-2 w-2 rounded-full ring-2 ring-slate-100 ${hasPending ? 'bg-red-600' : 'bg-blue-600'}`} aria-hidden="true" />
        )}
      </button>

      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
          {items.map(({ tab, label, Icon, badge }) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="menuitem"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => { setOpen(false); onNavigate(tab); }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition-colors ${isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-500'}`} aria-hidden="true" />
                <span className="flex-1">{label}</span>
                <Badge count={badge} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MobileMenu({ t, items, activeTab, onNavigate, restMode, onOpenProfile, onOpenBilling, onOpenCompany, onOpenCompanySite, onLogout }) {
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
        className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${open ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
      >
        {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
      </button>

      {open && (
        <div
          id="mobile-module-menu"
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-5rem)] w-64 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
        >
          {items.map(({ tab, label, Icon, badge }) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="menuitem"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => { setOpen(false); onNavigate(tab); }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition-colors ${isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-500'}`} aria-hidden="true" />
                <span className="flex-1">{label}</span>
                <Badge count={badge} />
                {isActive && <span className="text-[9px] font-black uppercase tracking-wide text-emerald-300">{t('common.active')}</span>}
              </button>
            );
          })}
          <div className="mt-1 border-t border-slate-100 px-2 py-2">
            <LanguageSelector className="w-full justify-between" />
          </div>
          <div className="space-y-1 border-t border-slate-100 p-1 pt-2">
            <RestModeToggle t={t} restMode={restMode} />
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenProfile(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100">
              <Settings className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('nav.profile')}
            </button>
            {onOpenCompanySite && (
              <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenCompanySite(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100">
                <Briefcase className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('companySite.menu')}
              </button>
            )}
            {onOpenCompany && (
              <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenCompany(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100">
                <Building2 className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('companyView.menu')}
              </button>
            )}
            {onOpenBilling && (
              <button type="button" role="menuitem" onClick={() => { setOpen(false); onOpenBilling(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100">
                <CreditCard className="h-4 w-4 text-slate-500" aria-hidden="true" /> {t('billing.subscription.menu')}
              </button>
            )}
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onLogout(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-bold text-red-600 transition-colors hover:bg-red-50">
              <LogOut className="h-4 w-4" aria-hidden="true" /> {t('common.logout')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Barre du haut de l'application connectée.
 * - Onglets prioritaires toujours visibles, les autres dans « Plus » sous 1536px (2xl).
 *   Avec `sidebar`, les onglets passent dans la barre latérale (AppSidebar) dès 1024px : la barre du haut reste sobre.
 * - Langue, mode repos, profil et déconnexion regroupés dans le menu avatar (≥ 1024px)
 *   ou dans le menu mobile (< 1024px).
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
  plan = null,
  user,
  restMode,
  onOpenProfile,
  onOpenBilling = null,
  onOpenCompany = null,
  onOpenCompanySite = null,
  onLogout,
  sidebar = false,
}) {
  const primaryItems = navItems.filter(item => item.primary);
  const secondaryItems = navItems.filter(item => !item.primary);
  const tabClass = (item, extra = '') => `relative flex items-center gap-1 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition-all xl:px-4 2xl:px-3 ${extra} ${activeTab === item.tab ? `bg-white shadow-sm ${item.activeClass}` : 'text-slate-600 hover:text-slate-900'}`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-xs dark:bg-white">
      <div className="flex h-16 items-center gap-2 px-3 sm:px-4 lg:gap-3 xl:gap-4 xl:px-6">
        {/* Logo + chantier actif */}
        <div className="flex min-w-0 flex-1 items-center gap-2 lg:flex-none">
          <button type="button" onClick={() => onNavigate('dashboard')} className="flex shrink-0 items-center gap-2" aria-label={t('nav.home')}>
            <img src="/logo-off.png" alt="" className="h-9 w-9 object-contain" />
            <span className="hidden whitespace-nowrap text-base font-black tracking-tight text-slate-900 xl:inline">
              BÂTIR+ <span className="font-light text-blue-600">PRO</span>
            </span>
          </button>
          {project && <ProjectSwitcher t={t} project={project} onNavigateHome={() => onNavigate('dashboard')} />}
          {project && plan && <PlanBadge t={t} plan={plan} />}
        </div>

        {/* Onglets (ordinateur) */}
        {sidebar ? <div className="hidden flex-1 lg:block" /> : (
        <nav className="hidden min-w-0 flex-1 justify-center lg:flex" aria-label={t('nav.menu')}>
          <div className="flex items-center gap-1 rounded-2xl border border-slate-200/60 bg-slate-100 p-1 dark:bg-slate-100">
            {primaryItems.map(item => (
              <button key={item.tab} type="button" onClick={() => onNavigate(item.tab)} aria-current={activeTab === item.tab ? 'page' : undefined} className={tabClass(item)}>
                {item.label}
                <Badge count={item.badge} />
              </button>
            ))}
            {secondaryItems.map(item => (
              <button key={item.tab} type="button" onClick={() => onNavigate(item.tab)} aria-current={activeTab === item.tab ? 'page' : undefined} className={tabClass(item, 'hidden 2xl:flex')}>
                {item.label}
                <Badge count={item.badge} />
              </button>
            ))}
            <MoreMenu t={t} items={secondaryItems} activeTab={activeTab} onNavigate={onNavigate} />
          </div>
        </nav>
        )}

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {phoneRequests.count > 0 && (
            <button
              type="button"
              onClick={phoneRequests.onOpen}
              title={phoneRequests.label}
              aria-label={phoneRequests.label}
              className="flex h-9 items-center gap-1 rounded-xl bg-amber-500 px-2.5 text-xs font-bold text-slate-950 shadow-md transition hover:bg-amber-400"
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
              className={`flex h-9 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition-colors xl:px-3 ${activeTab === 'chat' ? 'border-blue-700 bg-blue-700 text-white' : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'}`}
            >
              <span className="relative flex h-4 w-4 items-center justify-center">
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <Badge count={chat.unread} className="absolute -right-2 -top-2 shadow-sm" />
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
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-600 shadow-xs transition-colors hover:bg-slate-200"
            >
              <CircleHelp className="h-4 w-4" aria-hidden="true" />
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
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 shadow-xs transition-colors hover:bg-slate-200"
            >
              <Bell className="h-4 w-4 text-slate-600" aria-hidden="true" />
              {notifications.unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 w-5 animate-bounce items-center justify-center rounded-full bg-red-600 text-[10px] font-black text-white shadow-md">
                  {notifications.unread > 99 ? '99+' : notifications.unread}
                </span>
              )}
            </button>
            {notifications.open && notifications.panel}
          </div>

          <ProfileMenu t={t} user={user} project={project} restMode={restMode} onOpenProfile={onOpenProfile} onOpenBilling={onOpenBilling} onOpenCompany={onOpenCompany} onOpenCompanySite={onOpenCompanySite} onLogout={onLogout} />
          <MobileMenu t={t} items={navItems} activeTab={activeTab} onNavigate={onNavigate} restMode={restMode} onOpenProfile={onOpenProfile} onOpenBilling={onOpenBilling} onOpenCompany={onOpenCompany} onOpenCompanySite={onOpenCompanySite} onLogout={onLogout} />
        </div>
      </div>
    </header>
  );
}
