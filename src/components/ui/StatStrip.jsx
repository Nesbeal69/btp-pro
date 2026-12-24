import { FOCUS } from './focus';

// Bandeau de synthèse compact : une seule surface, une cellule par indicateur, séparées par un trait.
// items : { id, label, value, Icon, icon (classe de couleur, seulement pour un statut), onClick }.
// Avec onClick, l'indicateur est un bouton (filtre ou raccourci).
export default function StatStrip({ items, label }) {
  const columns = items.length > 3 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-3';
  return (
    <section aria-label={label} className={`app-panel grid gap-px overflow-hidden bg-slate-200 ${columns}`}>
      {items.map(({ id, label: text, value, Icon, icon = 'text-slate-500', onClick }) => {
        const Cell = onClick ? 'button' : 'div';
        return (
          <Cell
            key={id}
            data-kpi={id}
            {...(onClick ? { type: 'button', onClick } : {})}
            className={`flex min-w-0 flex-col justify-between gap-1 bg-white px-3 py-2.5 text-left sm:flex-row sm:items-center sm:gap-3 md:px-4 ${onClick ? `transition-[background-color,box-shadow] hover:bg-slate-50 hover:inset-ring hover:inset-ring-slate-400 focus-visible:-outline-offset-2! ${FOCUS}` : ''}`}
          >
            <span className="flex min-w-0 items-start gap-2 text-xs leading-tight text-slate-600 sm:items-center sm:text-[13px]">
              {Icon && <Icon className={`hidden h-4 w-4 shrink-0 sm:block ${icon}`} aria-hidden="true" />}
              <span className="min-w-0">{text}</span>
            </span>
            <span className="text-xl font-extrabold leading-none tabular-nums text-slate-950">{value}</span>
          </Cell>
        );
      })}
    </section>
  );
}
