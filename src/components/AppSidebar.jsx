// Navigation latérale (ordinateur, ≥ 1024px).
// `items` = navItems déjà filtrés par les droits (headerNavItems d'App.jsx) : un module hors droits n'existe pas ici.
// Aucune donnée du chantier (nom, code) n'est affichée : la barre du haut s'en charge.

const GROUPS = Object.freeze([
  { id: 'home', labelKey: null },
  { id: 'modules', labelKey: 'nav.sidebarModules' },
  { id: 'management', labelKey: 'nav.sidebarManagement' },
]);

function SidebarBadge({ count }) {
  if (!count) return null;
  return (
    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-black leading-none text-white">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export default function AppSidebar({ t, items, activeTab, onNavigate }) {
  return (
    <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-56 shrink-0 overflow-y-auto border-r border-slate-200 bg-white lg:block xl:w-60">
      <nav aria-label={t('nav.sidebar')} className="space-y-5 px-3 py-5">
        {GROUPS.map(group => {
          const groupItems = items.filter(item => (item.group || 'modules') === group.id);
          if (groupItems.length === 0) return null;
          return (
            <div key={group.id}>
              {group.labelKey && (
                <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">{t(group.labelKey)}</p>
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
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${
                          active ? 'bg-blue-50 text-blue-800 ring-1 ring-inset ring-blue-200' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {Icon && <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`} aria-hidden="true" />}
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
    </aside>
  );
}
