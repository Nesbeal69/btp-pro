// Navigation latérale (ordinateur, ≥ 1024px).
// `items` = navItems déjà filtrés par les droits (headerNavItems d'App.jsx) : un module hors droits n'existe pas ici.
// Aucune donnée du chantier (nom, code) n'est affichée : la barre du haut s'en charge.
// Pas de défilement propre : les espacements se resserrent sur un écran peu haut (secours sous 610 px de haut).
// `user` : même objet que le menu du compte ; le pied de barre ouvre le profil.
import UserAvatar from './UserAvatar';

const GROUPS = Object.freeze([
  { id: 'home', labelKey: null },
  { id: 'modules', labelKey: 'nav.sidebarModules' },
  { id: 'management', labelKey: 'nav.sidebarManagement' },
]);

function SidebarBadge({ count }) {
  if (!count) return null;
  return (
    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-100 px-1.5 text-[11px] font-bold leading-none text-blue-800">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export default function AppSidebar({ t, items, activeTab, onNavigate, user = null, onOpenProfile }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-slate-200 bg-linear-to-b from-white to-slate-50 px-4 py-4 lg:flex xl:w-60 [@media(max-height:800px)]:py-2.5 [@media(max-height:610px)]:overflow-y-auto">
      <button type="button" onClick={() => onNavigate('dashboard')} aria-label={t('nav.home')} className="mb-5 flex shrink-0 [@media(max-height:800px)]:mb-2.5 items-center gap-2.5 rounded-xl px-1 text-left">
        <img src="/logo-off.png" alt="" className="h-9 w-9 object-contain" />
        <span className="whitespace-nowrap text-base font-black tracking-tight text-slate-900">
          BÂTIR+ <span className="font-light text-blue-600">PRO</span>
        </span>
      </button>
      <nav aria-label={t('nav.sidebar')} className="space-y-5 pb-5 [@media(max-height:800px)]:space-y-3 [@media(max-height:800px)]:pb-2">
        {GROUPS.map(group => {
          const groupItems = items.filter(item => (item.group || 'modules') === group.id);
          if (groupItems.length === 0) return null;
          return (
            <div key={group.id}>
              {group.labelKey && (
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t(group.labelKey)}</p>
              )}
              <ul className="space-y-0.5">
                {groupItems.map(({ tab, label, Icon, badge }) => {
                  const active = activeTab === tab;
                  return (
                    <li key={tab}>
                      <button
                        type="button"
                        onClick={() => onNavigate(tab)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex w-full items-center gap-2.5 rounded-full px-3 py-2 [@media(max-height:800px)]:py-1.5 [@media(max-height:640px)]:py-1 text-left text-sm transition ${
                          active ? 'bg-white font-semibold text-slate-950 shadow-[0_1px_2px_rgb(30_42_94/0.1),0_4px_12px_rgb(30_42_94/0.08)]' : 'font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                        }`}
                      >
                        {Icon && <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-500'}`} aria-hidden="true" />}
                        <span className="truncate">{label}</span>
                        <SidebarBadge count={badge} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
      {user && (
        <button type="button" onClick={onOpenProfile} title={t('nav.profile')} className="mt-auto flex w-full shrink-0 items-center gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-slate-100">
          <UserAvatar user={user} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-950">{user.fullName}</span>
            <span className="block truncate text-xs text-slate-600">{user.roleLabel}</span>
          </span>
        </button>
      )}
    </aside>
  );
}
