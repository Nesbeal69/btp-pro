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
    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[11px] font-extrabold leading-none text-slate-950">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export default function AppSidebar({ t, items, activeTab, onNavigate, user = null, onOpenProfile }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col px-3 py-4 app-rail lg:flex xl:w-60 [@media(max-height:800px)]:py-2.5 [@media(max-height:610px)]:overflow-y-auto">
      <button type="button" onClick={() => onNavigate('dashboard')} aria-label={t('nav.home')} className="mb-5 flex shrink-0 [@media(max-height:800px)]:mb-2.5 items-center gap-2.5 rounded-xl px-1 text-left">
        <img src="/logo-off.png" alt="" className="h-10 w-10 rounded-xl bg-white object-contain p-0.5 shadow-[inset_0_-2px_0_rgb(18_26_44/0.12),0_2px_6px_rgb(0_0_0/0.4)]" />
        <span className="whitespace-nowrap text-lg font-black tracking-tight text-white">
          BÂTIR+ <span className="font-light text-blue-300">PRO</span>
        </span>
      </button>
      <nav aria-label={t('nav.sidebar')} className="space-y-5 pb-5 [@media(max-height:800px)]:space-y-3 [@media(max-height:800px)]:pb-2">
        {GROUPS.map(group => {
          const groupItems = items.filter(item => (item.group || 'modules') === group.id);
          if (groupItems.length === 0) return null;
          return (
            <div key={group.id}>
              {group.labelKey && (
                <p className="mb-1.5 px-3 text-xs font-bold text-(--app-rail-muted)">{t(group.labelKey)}</p>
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
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 [@media(max-height:800px)]:py-1.5 [@media(max-height:640px)]:py-1 text-left text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                          active ? 'app-cta font-extrabold' : 'font-semibold text-(--app-rail-ink) hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {Icon && <Icon className={`h-[1.125rem] w-[1.125rem] shrink-0 ${active ? 'text-white' : 'text-(--app-rail-muted)'}`} aria-hidden="true" />}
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
        <button type="button" onClick={onOpenProfile} title={t('nav.profile')} className="mt-auto flex w-full shrink-0 items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 p-2 text-left transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
          <UserAvatar user={user} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-white">{user.fullName}</span>
            <span className="block truncate text-xs text-(--app-rail-muted)">{user.roleLabel}</span>
          </span>
        </button>
      )}
    </aside>
  );
}
