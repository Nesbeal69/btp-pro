import { useState } from 'react';
import { Check, ChevronDown, EyeOff, Plus, RotateCcw, Tag, X } from 'lucide-react';
import { PLAN_COLORS, autoPlanColor, normalizePlanColor, planColor } from '../utils/planColors';
import {
  CATEGORY_NAME_MAX, archivedCategories, categoryKey, findTaskCategory, visibleCategories,
} from '../utils/planCategories';

// Catégorie facultative d'une tâche (repliée par défaut). Choisir une catégorie existante, en créer
// une à la volée (nom + couleur) ou masquer celles qui ne servent plus. Sans catégorie : « Auto ».
export default function PlanCategoryField({ t, task, categories, onSelect, onCreate, onArchive }) {
  const current = findTaskCategory(categories, task);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(null);
  const [error, setError] = useState('');
  const visible = visibleCategories(categories);
  const archived = archivedCategories(categories);
  const draftColor = normalizePlanColor(color) || autoPlanColor({ title: name });

  const resetDraft = () => { setCreating(false); setName(''); setColor(null); setError(''); };
  const submit = () => {
    const result = onCreate({ name, color: draftColor });
    if (!result?.category) { setError(t('planning.categories.nameRequired')); return; }
    onSelect(result.category);
    resetDraft();
  };

  const chip = (category, selected) => (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => onSelect(selected ? null : category)}
      className={`inline-flex h-7 max-w-[12rem] items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold transition ${selected ? 'border-slate-900 bg-white text-slate-900' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'}`}
    >
      <span className={`h-3 w-3 shrink-0 rounded-full ${planColor(category.color).swatch}`} aria-hidden="true" />
      <span className="truncate">{category.name}</span>
      {selected && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
    </button>
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen(value => !value)}
          aria-expanded={open}
          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500 hover:text-slate-800"
        >
          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
          {t('planning.categories.label')}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {current ? (
          <span className="inline-flex max-w-[14rem] items-center gap-1.5 rounded-full bg-slate-100 py-0.5 pl-2 pr-1 text-[11px] font-bold text-slate-800">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${planColor(current.color).swatch}`} aria-hidden="true" />
            <span className="truncate">{current.name}</span>
            <button
              type="button"
              onClick={() => onSelect(null)}
              aria-label={t('planning.categories.clear')}
              title={t('planning.categories.clear')}
              className="rounded-full p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">{t('planning.categories.none')}</span>
        )}
      </div>

      {open && (
        <div className="mt-2 space-y-2">
          {visible.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={t('planning.categories.label')}>
              {visible.map(category => (
                <span key={category.id} className="inline-flex items-center gap-0.5">
                  {chip(category, current?.id === category.id)}
                  <button
                    type="button"
                    onClick={() => onArchive(category.id, true)}
                    aria-label={t('planning.categories.archive', { name: category.name })}
                    title={t('planning.categories.archive', { name: category.name })}
                    className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">{t('planning.categories.empty')}</p>
          )}

          {creating ? (
            <div className="space-y-2 rounded-lg bg-slate-50 p-2">
              <input
                type="text"
                value={name}
                maxLength={CATEGORY_NAME_MAX}
                autoFocus
                onChange={event => { setName(event.target.value); setError(''); }}
                onKeyDown={event => {
                  if (event.key === 'Enter') { event.preventDefault(); submit(); }
                  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); resetDraft(); }
                }}
                placeholder={t('planning.categories.namePlaceholder')}
                aria-label={t('planning.categories.nameLabel')}
                aria-invalid={Boolean(error)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-slate-400"
              />
              {categories.some(item => item.id === categoryKey(name)) && (
                <p className="text-[10px] text-slate-500">{t('planning.categories.reuseHint')}</p>
              )}
              <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={t('planning.colors.label')}>
                {PLAN_COLORS.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={draftColor === item.id}
                    aria-label={t(`planning.colors.names.${item.id}`)}
                    title={t(`planning.colors.names.${item.id}`)}
                    onClick={() => setColor(item.id)}
                    className={`flex h-6 w-6 items-center justify-center rounded-full ${item.swatch} ring-offset-2 transition ${draftColor === item.id ? 'ring-2 ring-slate-900' : 'hover:ring-2 hover:ring-slate-300'}`}
                  >
                    {draftColor === item.id && <Check className="h-3 w-3 text-white" aria-hidden="true" />}
                  </button>
                ))}
              </div>
              {error && <p className="text-[10px] font-bold text-red-600" role="alert">{error}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={submit} className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-700">
                  {t('planning.categories.add')}
                </button>
                <button type="button" onClick={resetDraft} className="rounded-lg px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100">
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-cyan-700 hover:bg-cyan-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {t('planning.categories.create')}
            </button>
          )}

          <p className="text-[10px] text-slate-400">{t('planning.categories.localNote')}</p>

          {archived.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowArchived(value => !value)}
                aria-expanded={showArchived}
                className="text-[10px] font-bold text-slate-500 hover:text-slate-800"
              >
                {t('planning.categories.archived', { count: archived.length })}
              </button>
              {showArchived && (
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {archived.map(category => (
                    <li key={category.id} className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 py-0.5 pl-2 pr-1 text-[11px] text-slate-500">
                      <span className={`h-2.5 w-2.5 rounded-full ${planColor(category.color).swatch} opacity-60`} aria-hidden="true" />
                      {category.name}
                      <button
                        type="button"
                        onClick={() => onArchive(category.id, false)}
                        aria-label={t('planning.categories.restore', { name: category.name })}
                        title={t('planning.categories.restore', { name: category.name })}
                        className="rounded-full p-0.5 hover:bg-slate-100 hover:text-slate-800"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
