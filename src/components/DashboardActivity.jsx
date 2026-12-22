// Panneau « Activité récente » de l'accueil (ordinateur large).
// `items` = notifications du chantier déjà chargées et filtrées par droits (projectNotifications d'App.jsx) :
// rien n'est lu ici et rien n'est montré que la cloche n'affiche déjà. Sans notification, le panneau n'existe pas.

export const DASHBOARD_ACTIVITY_LIMIT = 6;

export default function DashboardActivity({ t, items, locale, isRead, onOpen }) {
  if (!items?.length) return null;
  return (
    <aside aria-labelledby="dashboard-activity-title" className="hidden min-w-0 rounded-3xl border border-slate-200 bg-white p-6 xl:block">
      <h2 id="dashboard-activity-title" className="text-lg font-black text-slate-950">{t('dashboard.today.activityTitle')}</h2>
      <ul className="mt-3 divide-y divide-slate-100">
        {items.slice(0, DASHBOARD_ACTIVITY_LIMIT).map(item => {
          const unread = !isRead(item);
          return (
            <li key={item.firestoreId}>
              <button
                type="button"
                onClick={() => onOpen(item)}
                className="flex w-full gap-2.5 rounded-xl px-1 py-2.5 text-left transition hover:bg-slate-50"
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${unread ? 'bg-blue-600' : 'bg-slate-200'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  {item.createdAt && (
                    <span className="block text-[11px] tabular-nums text-slate-500">
                      {new Date(item.createdAt).toLocaleString(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                  <span className={`block truncate text-xs ${unread ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'}`}>{item.title}</span>
                  {item.message && <span className="line-clamp-2 text-[11px] leading-4 text-slate-500">{item.message}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
