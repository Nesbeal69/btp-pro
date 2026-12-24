import { useEffect, useRef, useState } from 'react';
import { GripVertical } from 'lucide-react';
import { useDragGesture } from '../../hooks/useDragGesture';
import { useSettle } from '../../hooks/useSettle';
import { gridSpans, nearestCard, placeWidget, visibleWidgets } from '../../utils/dashboardLayout';
import MoveButton from './MoveButton';

// Mobile : toujours une colonne.
const SPANS = {
  kpi: { 2: 'sm:col-span-2', 3: 'sm:col-span-3', 4: 'sm:col-span-4', 6: 'sm:col-span-6' },
  panel: { 2: 'sm:col-span-6 md:col-span-2', 3: 'sm:col-span-6 md:col-span-3', 4: 'sm:col-span-6 md:col-span-4', 6: 'sm:col-span-6' },
};

const sameLayout = (one, two) => one.preset === two.preset && one.order.join() === two.order.join() && one.hidden.join() === two.hidden.join();
const trackCard = (rects, from, { x, y, dx, dy }) => ({ index: nearestCard(rects, { x, y }), dx, dy });

// Mode « Réorganiser » : les cartes de l'accueil, raccourcies et inertes, se déplacent par leur poignée
// (souris ou doigt) ou avec les flèches. Tout reste local jusqu'à « Enregistrer » : une seule écriture.
// `initial` : mise en page en cours dans « Personnaliser », pas encore enregistrée ; `layout` : celle enregistrée.
// `renderCard(id)` : carte de l'accueil, ou null si elle n'a rien à montrer pour le moment.
export default function DashboardReorder({ t, layout, initial = layout, canAccess, labels = {}, renderCard, onSave, onClose }) {
  const [draft, setDraft] = useState(initial);
  const [announcement, setAnnouncement] = useState('');
  const titleRef = useRef(null);
  const listRef = useRef(null);
  const ids = visibleWidgets(draft, canAccess);
  const nameOf = id => labels[id] || t(`dashboard.widgets.${id}`);

  const place = (id, index) => {
    setDraft(placeWidget(draft, id, index, canAccess));
    setAnnouncement(t('dashboard.customize.moved', { name: nameOf(id), position: index + 1, total: ids.length }));
  };
  const release = useSettle(listRef, ids.join());
  const { drag, handleProps } = useDragGesture({
    containerRef: listRef,
    track: trackCard,
    onEnd: (end, cancelled) => {
      release(id => (id === end.id ? { x: end.dx, y: end.dy } : null));
      if (!cancelled && end.index !== end.from) place(end.id, end.index);
    },
  });
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); }, []);

  return (
    <section aria-labelledby="dashboard-reorder-title">
      <h2 id="dashboard-reorder-title" ref={titleRef} tabIndex={-1} className="text-base font-black text-slate-950 outline-none md:text-lg">
        {t('dashboard.customize.reorderTitle')}
      </h2>
      <p className="mt-0.5 text-sm text-slate-600">{t('dashboard.customize.reorderHint')}</p>
      <ul ref={listRef} className={`mt-3 grid grid-cols-1 gap-3 sm:grid-cols-6 md:gap-4 ${drag ? 'select-none' : ''}`}>
        {gridSpans(ids).map(({ id, size, span }, index) => {
          const lifted = drag?.id === id;
          const target = drag && !lifted && drag.index === index;
          const card = renderCard(id);
          return (
            <li
              key={id}
              data-widget={id}
              style={lifted ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined}
              className={`flex min-w-0 flex-col rounded-lg border bg-slate-50 p-1.5 ${SPANS[size][span]} ${lifted
                ? 'relative z-20 border-blue-400 shadow-lg!'
                : `transition-opacity duration-150 motion-reduce:transition-none ${drag && !target ? 'opacity-60' : ''} ${target ? 'border-blue-700 ring-2 ring-blue-700' : 'border-slate-300'}`}`}
            >
              <div className="flex items-center gap-0.5">
                <span
                  {...handleProps(id, index)}
                  aria-hidden="true"
                  data-card-handle={id}
                  className={`flex h-11 w-11 shrink-0 touch-none select-none items-center justify-center rounded-xl text-slate-600 hover:bg-slate-200 ${lifted ? 'cursor-grabbing' : 'cursor-grab'}`}
                >
                  <GripVertical className="h-5 w-5" />
                </span>
                <span className="sr-only">{nameOf(id)}</span>
                <span className="ml-auto flex">
                  <MoveButton t={t} name={nameOf(id)} direction={-1} blocked={index === 0} onMove={() => place(id, index - 1)} />
                  <MoveButton t={t} name={nameOf(id)} direction={1} blocked={index === ids.length - 1} onMove={() => place(id, index + 1)} />
                </span>
              </div>
              {card ? (
                <div inert className="relative grid max-h-32 overflow-hidden rounded-lg">
                  {card}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-3">
                  <p aria-hidden="true" className="text-sm font-bold text-slate-900">{nameOf(id)}</p>
                  <p className="text-xs text-slate-600">{t('dashboard.customize.emptyNow')}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-3 z-20 mt-4 flex items-center justify-end gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
        <button type="button" onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm font-bold text-slate-600 hover:bg-slate-100">
          {t('common.cancel')}
        </button>
        {/* Rien n'a changé : rien à écrire. */}
        <button type="button" onClick={() => (sameLayout(draft, layout) ? onClose() : onSave(draft))} className="app-cta min-h-11 px-5 text-sm font-bold transition">
          {t('dashboard.customize.save')}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">{announcement}</p>
    </section>
  );
}
