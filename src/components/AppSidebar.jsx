// Navigation latérale (ordinateur, ≥ 1024px) : étendue avec sections, ou réduite à un rail d'icônes.
// `items` = navItems déjà filtrés par les droits (headerNavItems d'App.jsx) : un module hors droits n'existe pas ici.
// Aucune donnée du chantier (nom, code) n'est affichée : la barre du haut s'en charge.
// `user` : même objet que le menu du compte ; le pied de barre ouvre le profil.
import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { navGroups, readSidebarCollapsed, storeSidebarCollapsed } from '../utils/navigation';
import UserAvatar from './UserAvatar';
import { FOCUS } from './ui/focus';

function SidebarBadge({ count, collapsed }) {
  if (!count) return null;
  const text = count > 99 ? '99+' : count;
  return (
    <span className={`flex items-center justify-center rounded-full bg-amber-200 font-bold leading-none tabular-nums text-amber-900 ${
      collapsed ? 'absolute -right-0.5 -top-0.5 h-4 min-w-4 px-1 text-[11px]' : 'ml-auto h-5 min-w-5 px-1.5 text-[11px]'
    }`}>
      {text}
    </span>
  );
}

export default function AppSidebar({ t, items, activeTab, onNavigate, user = null, onOpenProfile }) {
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed);
  const toggle = () => { setCollapsed(!collapsed); storeSidebarCollapsed(!collapsed); };
  const toggleLabel = t(collapsed ? 'nav.expandSidebar' : 'nav.collapseSidebar');

  return (
    <aside data-collapsed={collapsed} className={`sticky top-0 z-40 hidden h-dvh shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-150 motion-reduce:transition-none lg:flex ${collapsed ? 'w-15' : 'w-56'}`}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        aria-label={toggleLabel}
        title={toggleLabel}
        className={`absolute -right-3 top-3.5 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-950 ${FOCUS}`}
      >
        <ChevronLeft className={`h-3.5 w-3.5 ${collapsed ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      <button type="button" onClick={() => onNavigate('dashboard')} aria-label={t('nav.home')} className={`flex h-(--app-header) shrink-0 items-center gap-2 border-b border-slate-200 text-left focus-visible:-outline-offset-2! ${FOCUS} ${collapsed ? 'justify-center' : 'px-3.5'}`}>
        <img src="/logo-off.png" alt="" className="h-8 w-8 object-contain" />
        {!collapsed && <span className="whitespace-nowrap text-[15px] font-bold text-slate-950">BÂTIR+ <span className="font-medium text-slate-600">PRO</span></span>}
      </button>

      <nav aria-label={t('nav.sidebar')} className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-2.5 py-3 [@media(max-height:700px)]:space-y-2 [@media(max-height:700px)]:py-2">
        {navGroups(items).map((group, index) => (
          <div key={group.id}>
            {group.labelKey && (collapsed
              ? index > 0 && <div className="mx-1.5 mb-2 border-t border-slate-200" aria-hidden="true" />
              : <p className="mb-1 px-2.5 text-xs text-slate-600">{t(group.labelKey)}</p>)}
            <ul className="space-y-0.5">
              {group.items.map(({ tab, label, Icon, badge }) => {
                const active = activeTab === tab;
                return (
                  <li key={tab}>
                    <button
                      type="button"
                      onClick={() => onNavigate(tab)}
                      aria-current={active ? 'page' : undefined}
                      aria-label={collapsed ? `${label}${badge ? ` (${badge})` : ''}` : undefined}
                      title={collapsed ? label : undefined}
                      className={`relative flex h-9 w-full items-center gap-2.5 rounded-lg border text-left text-[13px] transition-colors focus-visible:-outline-offset-2! ${FOCUS} [@media(max-height:700px)]:h-8 ${collapsed ? 'justify-center' : 'px-2.5'} ${
                        active ? 'border-slate-200 bg-slate-100 font-bold text-slate-950' : 'border-transparent font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                      }`}
                    >
                      {Icon && <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-500'}`} aria-hidden="true" />}
                      {!collapsed && <span className="truncate">{label}</span>}
                      <SidebarBadge count={badge} collapsed={collapsed} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {user && (
        <button type="button" onClick={onOpenProfile} title={t('nav.profile')} aria-label={collapsed ? t('nav.profile') : undefined} className={`flex shrink-0 items-center gap-2.5 border-t border-slate-200 py-2.5 text-left transition-colors hover:bg-slate-50 focus-visible:-outline-offset-2! ${FOCUS} ${collapsed ? 'justify-center' : 'px-3.5'}`}>
          <UserAvatar user={user} size="h-8 w-8" />
          {!collapsed && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-slate-950">{user.fullName}</span>
              <span className="block truncate text-xs text-slate-600">{user.roleLabel}</span>
            </span>
          )}
        </button>
      )}
    </aside>
  );
}
