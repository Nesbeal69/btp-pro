import { FOCUS } from './focus';
import PendingValue from './PendingValue';

// Sens de l'indicateur : trait à gauche et icône. Le libellé dit toujours la même chose que la couleur.
export const STAT_TONES = Object.freeze({
  info: { edge: 'border-l-blue-500', icon: 'text-blue-600' },
  watch: { edge: 'border-l-amber-400', icon: 'text-amber-700' },
  problem: { edge: 'border-l-red-500', icon: 'text-red-600' },
  ok: { edge: 'border-l-emerald-500', icon: 'text-emerald-700' },
});

// Synthèse compacte : une carte par indicateur, avec un trait de couleur à gauche.
// items : { id, label, value, Icon, tone (clé de STAT_TONES, « info » par défaut), onClick }.
// status : 'loading' ou 'error' remplace le chiffre tant que la donnée n'est pas arrivée (il faut alors `t`).
// Avec onClick, l'indicateur est un bouton (filtre ou raccourci).
export default function StatStrip({ t, items, label }) {
  const columns = items.length > 3 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-3';
  return (
    <section aria-label={label} className={`grid gap-2 md:gap-4 ${columns}`}>
      {items.map(({ id, label: text, value, status = 'ready', Icon, tone = 'info', onClick }) => {
        const Cell = onClick ? 'button' : 'div';
        const { edge, icon } = STAT_TONES[status === 'ready' ? tone : 'info'];
        return (
          <Cell
            key={id}
            data-kpi={id}
            {...(onClick ? { type: 'button', onClick } : {})}
            className={`app-panel flex min-h-11 min-w-0 flex-col justify-between gap-1 border-l-4 px-3 py-2 text-left sm:flex-row sm:items-center sm:gap-3 md:px-4 ${edge} ${onClick ? `transition-[box-shadow,translate] motion-reduce:transition-none hover:-translate-y-px hover:shadow-[0_4px_10px_rgba(15,23,42,0.14)] motion-reduce:hover:translate-y-0 ${FOCUS}` : ''}`}
          >
            <span className="flex min-w-0 items-start gap-2 text-xs leading-tight text-slate-600 sm:items-center sm:text-sm">
              {Icon && <Icon className={`hidden h-4 w-4 shrink-0 sm:block ${icon}`} aria-hidden="true" />}
              <span className="min-w-0">{text}</span>
            </span>
            <span className="text-xl font-extrabold leading-none tabular-nums text-slate-950">{status === 'ready' ? value : <PendingValue t={t} status={status} />}</span>
          </Cell>
        );
      })}
    </section>
  );
}
