import { useState } from 'react';
import { ArrowUpDown, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { SECONDARY_BUTTON } from '../ui/focus';
import { Sheet } from '../ui/Sheet';
import {
  PRESET_IDS, addWidget, availableWidgets, placeWidget, presetLayout, removeWidget, visibleWidgets,
} from '../../utils/dashboardLayout';
import WidgetManager from './WidgetManager';

// Les changements restent dans la fenêtre jusqu'à « Enregistrer » : une seule écriture Firestore.
// `onReorder(layout)` : passe au mode « Réorganiser » en gardant les changements déjà faits ici.
// `canAccess` : droits réels du rôle ; `labels` : noms propres à ce compte (« Mes actions »…).
export default function DashboardCustomizeSheet({ t, layout, defaultPreset, canAccess, labels = {}, onSave, onReorder, onClose }) {
  const [draft, setDraft] = useState(layout);
  const [announcement, setAnnouncement] = useState('');
  const ids = visibleWidgets(draft, canAccess);
  const nameOf = id => labels[id] || t(`dashboard.widgets.${id}`);

  const place = (id, index) => {
    setDraft(placeWidget(draft, id, index, canAccess));
    setAnnouncement(t('dashboard.customize.moved', { name: nameOf(id), position: index + 1, total: ids.length }));
  };
  const toggle = (id, active) => {
    setDraft(active ? addWidget(draft, id, canAccess) : removeWidget(draft, id));
    setAnnouncement(t(active ? 'dashboard.customize.added' : 'dashboard.customize.removed', { name: nameOf(id) }));
  };

  return (
    <Sheet
      title={t('dashboard.customize.title')}
      subtitle={t('dashboard.customize.subtitle')}
      icon={SlidersHorizontal}
      placement="large"
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={(
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => setDraft(presetLayout(defaultPreset))} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-slate-600 hover:bg-slate-100">
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> {t('dashboard.customize.reset')}
          </button>
          <button type="button" onClick={() => onSave(draft)} className="min-h-11 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800">
            {t('dashboard.customize.save')}
          </button>
        </div>
      )}
    >
      {onReorder && ids.length > 1 && (
        <button type="button" onClick={() => onReorder(draft)} className={`${SECONDARY_BUTTON} w-full sm:w-auto`}>
          <ArrowUpDown className="h-4 w-4" aria-hidden="true" /> {t('dashboard.customize.reorder')}
        </button>
      )}
      <fieldset>
        <legend className="text-sm font-bold text-slate-900">{t('dashboard.customize.presets')}</legend>
        <div className="mt-2 grid grid-cols-3 gap-2 md:max-w-lg">
          {PRESET_IDS.map(id => {
            const active = draft.preset === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setDraft(presetLayout(id))}
                className={`min-h-11 rounded-xl border px-2 text-sm font-bold transition ${active ? 'border-blue-700 bg-blue-50 text-blue-800' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'}`}
              >
                {t(`dashboard.customize.preset.${id}`)}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-slate-500">{t('dashboard.customize.presetHint')}</p>
      </fieldset>

      {availableWidgets(draft, canAccess).length === 0
        ? <p className="text-sm text-slate-600">{t('dashboard.customize.none')}</p>
        : <WidgetManager t={t} layout={draft} canAccess={canAccess} nameOf={nameOf} onPlace={place} onToggle={toggle} />}
      <p className="sr-only" aria-live="polite">{announcement}</p>
    </Sheet>
  );
}
