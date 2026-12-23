import { useId, useRef, useState } from 'react';
import { Check, GripVertical, Plus, Search } from 'lucide-react';
import { useDragGesture } from '../../hooks/useDragGesture';
import { useSettle } from '../../hooks/useSettle';
import { WIDGET_CATEGORIES, dropIndex, libraryWidgets, managedWidgets, visibleWidgets, widgetFormat } from '../../utils/dashboardLayout';
import MoveButton from './MoveButton';
import WidgetPreview from './WidgetPreview';
import { WIDGET_STYLES } from './widgetStyle';

// Décalage affiché d'une ligne pendant un geste : la ligne tirée suit le pointeur, les autres lui font place.
const rowShift = (drag, index) => {
  if (index === drag.from) return drag.offset;
  if (index > drag.from && index <= drag.index) return -drag.height;
  if (index < drag.from && index >= drag.index) return drag.height;
  return 0;
};

// Liste unique : widgets actifs dans l'ordre de l'accueil, puis widgets disponibles. Seuls ceux que permet le
// rôle réel (canAccess) existent ici, recherche comprise. L'ordre se change sur la liste complète : pendant une
// recherche ou un filtre, poignées et flèches laissent la place aux résultats.
export default function WidgetManager({ t, layout, canAccess, nameOf, onPlace, onToggle }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const baseId = useId();
  const listRef = useRef(null);
  const describe = id => t(`dashboard.customize.description.${id}`);
  const categories = WIDGET_CATEGORIES.filter(id => libraryWidgets({ canAccess, category: id }).length > 0);
  const widgets = managedWidgets(layout, { canAccess, category, query, describe: id => `${nameOf(id)} ${describe(id)}` });
  const activeIds = visibleWidgets(layout, canAccess);
  const total = libraryWidgets({ canAccess }).length;
  const filtered = Boolean(category || query.trim());
  const sortable = !filtered && activeIds.length > 1;

  const release = useSettle(listRef, activeIds.join());
  const { drag, handleProps } = useDragGesture({
    containerRef: listRef,
    // La ligne tirée reste parmi les widgets actifs.
    track: (rects, from, { dy }) => {
      const rows = rects.slice(0, activeIds.length);
      const { top, bottom, height } = rows[from];
      const offset = Math.min(rows[rows.length - 1].bottom - bottom, Math.max(rows[0].top - top, dy));
      return { index: dropIndex(rows, from, offset), offset, height };
    },
    onEnd: (end, cancelled) => {
      release(id => ({ x: 0, y: activeIds.includes(id) ? rowShift(end, activeIds.indexOf(id)) : 0 }));
      if (!cancelled && end.index !== end.from) onPlace(end.id, end.index);
    },
  });

  return (
    <section aria-labelledby={`${baseId}-title`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h4 id={`${baseId}-title`} className="text-sm font-bold text-slate-900">{t('dashboard.customize.widgets')}</h4>
        <p className="text-xs font-semibold tabular-nums text-slate-600">{t('dashboard.customize.activeCount', { count: activeIds.length, total })}</p>
      </div>
      <div className="mt-2 flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative md:w-72 md:shrink-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder={t('dashboard.customize.search')}
            aria-label={t('dashboard.customize.search')}
            className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-base text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-2 focus:outline-blue-200 md:text-sm"
          />
        </div>
        {categories.length > 1 && (
          <div role="group" aria-label={t('dashboard.customize.filter')} className="flex flex-wrap gap-1.5">
            {['', ...categories].map(id => (
              <button
                key={id || 'all'}
                type="button"
                aria-pressed={category === id}
                onClick={() => setCategory(id)}
                className={`min-h-9 rounded-full border px-3 text-xs font-bold transition ${category === id ? 'border-blue-700 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'}`}
              >
                {id ? t(`dashboard.customize.category.${id}`) : t('dashboard.customize.all')}
              </button>
            ))}
          </div>
        )}
      </div>
      <p role="status" className="mt-2 text-xs text-slate-600">
        {widgets.length === 0 ? t('dashboard.customize.noResult') : t(filtered ? 'dashboard.customize.filterHint' : 'dashboard.customize.dragHint')}
      </p>

      {widgets.length > 0 && (
        <ul ref={listRef} className={`mt-2 divide-y divide-slate-200 overflow-clip rounded-2xl border border-slate-200 ${drag ? 'select-none' : ''}`}>
          {widgets.map(({ id, category: group, active }, index) => {
            const { Icon, icon } = WIDGET_STYLES[id];
            const size = widgetFormat(id);
            const lifted = drag?.id === id;
            const shift = drag && active ? rowShift(drag, index) : 0;
            const ActionIcon = active ? Check : Plus;
            return (
              <li
                key={id}
                data-widget={id}
                style={shift ? { transform: `translateY(${shift}px)` } : undefined}
                className={`flex flex-wrap items-center gap-x-3 gap-y-1 p-2 md:flex-nowrap md:pr-3 ${active ? 'bg-white' : 'bg-slate-50'} ${lifted
                  ? 'relative z-10 shadow-lg ring-1 ring-blue-300'
                  : drag ? 'transition-transform duration-150 motion-reduce:transition-none' : ''}`}
              >
                <div className="flex min-w-0 flex-1 basis-full items-center gap-2 md:basis-0 md:gap-3">
                  {sortable && (active ? (
                    <span
                      {...handleProps(id, index)}
                      aria-hidden="true"
                      data-drag-handle={id}
                      className={`flex h-11 w-9 shrink-0 touch-none select-none items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 ${lifted ? 'cursor-grabbing' : 'cursor-grab'}`}
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>
                  ) : <span aria-hidden="true" className="w-9 shrink-0" />)}
                  <WidgetPreview id={id} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-start gap-1.5 text-sm font-semibold text-slate-900">
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${icon}`} aria-hidden="true" />
                      <span id={`${baseId}-${id}`} className="min-w-0">{nameOf(id)}</span>
                    </p>
                    <p className="mt-0.5 hidden text-xs text-slate-600 sm:block">{describe(id)}</p>
                    <p className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-slate-700">{t(`dashboard.customize.category.${group}`)}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 tabular-nums text-slate-600 ring-1 ring-inset ring-slate-200">
                        <span className="sr-only">{t('dashboard.customize.format', { size })}</span>
                        <span aria-hidden="true">{size}</span>
                      </span>
                    </p>
                  </div>
                </div>
                <div className="ml-auto flex shrink-0 items-center">
                  {sortable && active && (
                    <>
                      <MoveButton t={t} name={nameOf(id)} direction={-1} blocked={index === 0} onMove={() => onPlace(id, index - 1)} />
                      <MoveButton t={t} name={nameOf(id)} direction={1} blocked={index === activeIds.length - 1} onMove={() => onPlace(id, index + 1)} />
                    </>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={active}
                    aria-labelledby={`${baseId}-${id}-action ${baseId}-${id}`}
                    onClick={() => onToggle(id, !active)}
                    className={`ml-2 inline-flex min-h-10 min-w-26 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${active
                      ? 'border-blue-200 bg-blue-50 text-blue-800 hover:border-blue-400'
                      : 'border-blue-700 bg-blue-700 text-white hover:bg-blue-800'}`}
                  >
                    <ActionIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span id={`${baseId}-${id}-action`}>{t(active ? 'dashboard.customize.active' : 'dashboard.customize.add')}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
