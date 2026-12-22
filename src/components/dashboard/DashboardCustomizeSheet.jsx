import { useState } from 'react';
import { ArrowDown, ArrowUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { PRESET_IDS, availableWidgets, moveWidget, presetLayout, toggleWidget } from '../../utils/dashboardLayout';

// Les changements restent dans le panneau jusqu'à « Enregistrer » : une seule écriture Firestore.
export default function DashboardCustomizeSheet({ t, layout, defaultPreset, canAccess, onSave, onClose }) {
  const [draft, setDraft] = useState(layout);
  const [announcement, setAnnouncement] = useState('');
  const ids = availableWidgets(draft, canAccess);

  const move = (id, direction) => {
    const next = moveWidget(draft, id, direction, canAccess);
    setDraft(next);
    setAnnouncement(t('dashboard.customize.moved', {
      name: t(`dashboard.widgets.${id}`), position: availableWidgets(next, canAccess).indexOf(id) + 1, total: ids.length,
    }));
  };
  // aria-disabled plutôt que disabled : le focus clavier reste sur le bouton en bout de liste.
  const moveButton = (id, direction, blocked) => {
    const Icon = direction < 0 ? ArrowUp : ArrowDown;
    return (
      <button
        type="button"
        onClick={() => { if (!blocked) move(id, direction); }}
        aria-disabled={blocked}
        aria-label={t(direction < 0 ? 'dashboard.customize.moveUp' : 'dashboard.customize.moveDown', { name: t(`dashboard.widgets.${id}`) })}
        className={`flex h-10 w-10 items-center justify-center rounded-lg ${blocked ? 'cursor-default text-slate-300' : 'text-slate-600 hover:bg-slate-100 hover:text-blue-700'}`}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </button>
    );
  };

  return (
    <Sheet
      title={t('dashboard.customize.title')}
      subtitle={t('dashboard.customize.subtitle')}
      icon={SlidersHorizontal}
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
      <fieldset>
        <legend className="text-sm font-bold text-slate-900">{t('dashboard.customize.presets')}</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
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

      <div>
        <h4 className="text-sm font-bold text-slate-900">{t('dashboard.customize.widgets')}</h4>
        {ids.length === 0 && <p className="mt-2 text-sm text-slate-600">{t('dashboard.customize.none')}</p>}
        <ul className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-200">
          {ids.map((id, index) => {
            const visible = !draft.hidden.includes(id);
            return (
              <li key={id} className="flex items-center gap-1 py-1 pl-3 pr-1">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={visible} onChange={() => setDraft(toggleWidget(draft, id))} className="h-5 w-5 shrink-0 accent-blue-700" />
                  <span className={`min-w-0 text-sm font-semibold ${visible ? 'text-slate-900' : 'text-slate-500'}`}>{t(`dashboard.widgets.${id}`)}</span>
                </label>
                {moveButton(id, -1, index === 0)}
                {moveButton(id, 1, index === ids.length - 1)}
              </li>
            );
          })}
        </ul>
        <p className="sr-only" aria-live="polite">{announcement}</p>
      </div>
    </Sheet>
  );
}
