// Navigation latérale (ordinateur, ≥ 1024px) : étendue avec sections, ou réduite à un rail d'icônes.
// `items` = navItems déjà filtrés par les droits (headerNavItems d'App.jsx) : un module hors droits n'existe pas ici.
// Aucune donnée du chantier (nom, code) n'est affichée : la barre du haut s'en charge.
// `user` : même objet que le menu du compte ; le pied de barre ouvre le profil.
import { useState } from 'react';
import { Lock, Menu } from 'lucide-react';
import { navGroups, readSidebarCollapsed, storeSidebarCollapsed } from '../utils/navigation';
import UserAvatar from './UserAvatar';

// Focus blanc : le bleu habituel ne se voit pas sur le fond bleu nuit.
const FOCUS = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white';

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
    <aside data-collapsed={collapsed} className={`sticky top-0 z-40 hidden h-dvh shrink-0 flex-col bg-(--app-rail) transition-[width] duration-150 motion-reduce:transition-none lg:flex ${collapsed ? 'w-15' : 'w-56'}`}>
      <div className={`flex h-(--app-header) shrink-0 items-center border-b border-white/10 ${collapsed ? 'justify-center' : 'px-2.5'}`}>
        <button type="button" onClick={toggle} aria-expanded={!collapsed} aria-label={toggleLabel} title={toggleLabel} className={`flex h-9 w-9 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-white/10 hover:text-white ${FOCUS}`}>
          <Menu className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label={t('nav.sidebar')} className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-2.5 py-3 [@media(max-height:700px)]:space-y-2 [@media(max-height:700px)]:py-2">
        {navGroups(items).map((group, index) => (
          <div key={group.id}>
            {group.labelKey && (collapsed
              ? index > 0 && <div className="mx-1.5 mb-2 border-t border-white/15" aria-hidden="true" />
              : <p className="mb-1 px-2.5 text-[13px] text-slate-400">{t(group.labelKey)}</p>)}
            <ul className="space-y-0.5">
              {group.items.map(({ tab, label, Icon, badge, locked, tag }) => {
                const active = activeTab === tab;
                const lockedLabel = locked ? `, ${t('billing.paidTab.badge')}` : '';
                return (
                  <li key={tab}>
                    <button
                      type="button"
                      onClick={() => onNavigate(tab)}
                      aria-current={active ? 'page' : undefined}
                      aria-label={collapsed || locked ? `${label}${badge ? ` (${badge})` : ''}${lockedLabel}` : undefined}
                      title={collapsed || locked ? `${label}${lockedLabel}` : undefined}
                      className={`relative flex h-9 w-full items-center gap-3 rounded-lg text-left text-[14.5px] transition-colors ${FOCUS} [@media(max-height:700px)]:h-8 ${collapsed ? 'justify-center' : 'px-2.5'} ${
                        active ? 'bg-blue-600 font-bold text-white' : 'font-medium text-slate-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {Icon && <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />}
                      {!collapsed && <span className="truncate">{label}</span>}
                      {!collapsed && tag && <span className={`ml-auto rounded border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${active ? 'border-white/60 text-white' : 'border-white/30 text-slate-200'}`}>{tag}</span>}
                      <SidebarBadge count={badge} collapsed={collapsed} />
                      {locked && <Lock className={collapsed ? 'absolute right-0.5 top-0.5 h-3 w-3' : 'ml-auto h-3.5 w-3.5 shrink-0'} aria-hidden="true" data-nav-locked={tab} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {user && (
        <button type="button" onClick={onOpenProfile} title={t('nav.profile')} aria-label={collapsed ? t('nav.profile') : undefined} className={`flex shrink-0 items-center gap-2.5 border-t border-white/10 py-2.5 text-left transition-colors hover:bg-white/10 ${FOCUS} ${collapsed ? 'justify-center' : 'px-3.5'}`}>
          <UserAvatar user={user} size="h-8 w-8" />
          {!collapsed && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-white">{user.fullName}</span>
              <span className="block truncate text-xs text-slate-300">{user.roleLabel}</span>
            </span>
          )}
        </button>
      )}
    </aside>
  );
}
