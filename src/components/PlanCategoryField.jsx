import { useId, useState } from 'react';
import { Check, EyeOff, Plus, RotateCcw, Settings2, Sparkles, Tag, X } from 'lucide-react';
import { PLAN_COLORS, autoPlanColor, normalizePlanColor, planColor } from '../utils/planColors';
import {
  CATEGORY_NAME_MAX, archivedCategories, categoryKey, findTaskCategory, matchCategories, normalizeCategoryName,
  suggestCategoryForTask, visibleCategories,
} from '../utils/planCategories';

const Dot = ({ color, className = 'h-2.5 w-2.5' }) => (
  <span className={`${className} shrink-0 rounded-full ${planColor(color).swatch}`} aria-hidden="true" />
);

// Catégorie facultative d'une tâche, qui donne aussi sa couleur (sinon couleur « Auto » depuis le titre).
// Saisie avec autocomplétion (« ra » → Radiateurs), création à la volée (nom + couleur), suggestion
// discrète depuis le titre, et gestion (masquer / réafficher) des catégories du chantier.
export default function PlanCategoryField({ t, task, categories, onSelect, onCreate, onArchive }) {
  const listId = useId();
  const current = findTaskCategory(categories, task);
  const [query, setQuery] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [draftColor, setDraftColor] = useState(null);
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState(false);
  const [error, setError] = useState('');

  const name = normalizeCategoryName(query);
  const matches = matchCategories(categories, query, 8);
  // Nom déjà présent parmi les choix : pas d'option « Créer » (une catégorie masquée de même nom est réaffichée).
  const canCreate = Boolean(name) && !matches.some(item => item.id === categoryKey(name));
  const options = [...matches.map(category => ({ type: 'category', category })), ...(canCreate ? [{ type: 'create' }] : [])];
  const suggestion = current ? null : suggestCategoryForTask(categories, task);
  const color = normalizePlanColor(draftColor) || autoPlanColor({ title: name });

  const reset = () => { setQuery(''); setListOpen(false); setActive(0); setCreating(false); setDraftColor(null); setError(''); };
  const choose = category => { onSelect(category); reset(); };
  const create = () => {
    const result = onCreate({ name, color });
    if (!result?.category) { setError(t('planning.categories.nameRequired')); return; }
    choose(result.category);
  };
  const pick = option => {
    if (!option) return;
    if (option.type === 'category') choose(option.category);
    else { setCreating(true); setListOpen(false); }
  };

  const onKeyDown = event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setListOpen(true);
      if (options.length) setActive(index => (index + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (creating) create();
      else if (listOpen && options[active]) pick(options[active]);
      else if (canCreate) setCreating(true);
    } else if (event.key === 'Escape' && (listOpen || creating || query)) {
      event.preventDefault();
      event.stopPropagation();
      reset();
    }
  };

  const visible = visibleCategories(categories);
  const archived = archivedCategories(categories);

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-sm font-bold text-slate-800">
          <Tag className="h-3.5 w-3.5" aria-hidden="true" /> {t('planning.categories.label')}
        </span>
        {categories.length > 0 && (
          <button
            type="button"
            onClick={() => setManaging(value => !value)}
            aria-expanded={managing}
            className="inline-flex items-center gap-1 rounded-md min-h-10 px-2 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:text-slate-800"
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" /> {t('planning.categories.manage')}
          </button>
        )}
      </div>

      {current ? (
        <div className="mt-1.5 flex items-center gap-2">
          <span className="inline-flex max-w-[16rem] items-center gap-1.5 rounded-full bg-slate-100 py-0.5 pl-2.5 pr-0.5 text-sm font-bold text-slate-800">
            <Dot color={current.color} />
            <span className="truncate">{current.name}</span>
            <button
              type="button"
              onClick={() => onSelect(null)}
              aria-label={t('planning.categories.clear')}
              title={t('planning.categories.clear')}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-slate-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </span>
        </div>
      ) : (
        <div className="relative mt-1.5">
          <input
            type="text"
            role="combobox"
            aria-expanded={listOpen && options.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={listOpen && options[active] ? `${listId}-${active}` : undefined}
            aria-label={t('planning.categories.label')}
            aria-invalid={Boolean(error)}
            value={query}
            maxLength={CATEGORY_NAME_MAX}
            onChange={event => { setQuery(event.target.value); setListOpen(true); setActive(0); setCreating(false); setError(''); }}
            onFocus={() => setListOpen(true)}
            onBlur={() => setListOpen(false)}
            onKeyDown={onKeyDown}
            placeholder={t(categories.length ? 'planning.categories.searchPlaceholder' : 'planning.categories.namePlaceholder')}
            className="w-full rounded-xl border border-slate-300 bg-white min-h-11 px-3 text-base font-semibold outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200 sm:text-sm"
          />
          {listOpen && options.length > 0 && (
            <ul id={listId} role="listbox" className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
              {options.map((option, index) => (
                <li
                  key={option.type === 'create' ? '__create' : option.category.id}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  // mousedown : on valide avant que le champ ne perde le focus.
                  onMouseDown={event => { event.preventDefault(); pick(option); }}
                  onMouseEnter={() => setActive(index)}
                  className={`flex cursor-pointer items-center gap-2 min-h-11 px-3 text-sm ${index === active ? 'bg-slate-100' : ''}`}
                >
                  {option.type === 'create' ? (
                    <>
                      <Plus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                      <span className="truncate font-bold text-blue-700">{t('planning.categories.createNamed', { name })}</span>
                    </>
                  ) : (
                    <>
                      <Dot color={option.category.color} />
                      <span className="truncate font-semibold text-slate-800">{option.category.name}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          {creating && (
            <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-2">
              <p className="text-xs font-bold text-slate-700">{t('planning.categories.createNamed', { name })}</p>
              <div className="flex flex-wrap items-center gap-2.5 p-1" role="radiogroup" aria-label={t('planning.colors.label')}>
                {PLAN_COLORS.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={color === item.id}
                    aria-label={t(`planning.colors.names.${item.id}`)}
                    title={t(`planning.colors.names.${item.id}`)}
                    onClick={() => setDraftColor(item.id)}
                    className={`flex h-10 w-10 items-center justify-center rounded-full ${item.swatch} ring-offset-2 transition ${color === item.id ? 'ring-2 ring-slate-900' : 'hover:ring-2 hover:ring-slate-300'}`}
                  >
                    {color === item.id && <Check className="h-5 w-5 text-white" aria-hidden="true" />}
                  </button>
                ))}
              </div>
              {error && <p className="text-xs font-bold text-red-600" role="alert">{error}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={create} className="app-cta min-h-11 px-4 text-sm font-bold">
                  {t('planning.categories.add')}
                </button>
                <button type="button" onClick={reset} className="min-h-11 rounded-lg px-3 text-sm font-bold text-slate-700 hover:bg-slate-100">
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}

          {suggestion && !query && !creating && (
            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
              <Sparkles className="h-3 w-3 text-amber-500" aria-hidden="true" />
              {t('planning.categories.suggestion')}
              <button
                type="button"
                onClick={() => choose(suggestion)}
                title={t('planning.categories.applySuggestion', { name: suggestion.name })}
                className="inline-flex max-w-[12rem] items-center min-h-10 gap-1.5 rounded-lg border border-slate-300 bg-white px-3 font-bold text-slate-700 hover:border-slate-400"
              >
                <Dot color={suggestion.color} className="h-2 w-2" />
                <span className="truncate">{suggestion.name}</span>
              </button>
            </p>
          )}
          {!suggestion && !query && !creating && (
            <p className="mt-1 text-xs text-slate-600">{t('planning.categories.none')}</p>
          )}
        </div>
      )}

      {managing && (
        <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
          {visible.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {visible.map(category => (
                <li key={category.id} className="inline-flex items-center gap-1 rounded-full border border-slate-200 py-0.5 pl-2 pr-1 text-xs text-slate-700">
                  <Dot color={category.color} />
                  {category.name}
                  <button
                    type="button"
                    onClick={() => onArchive(category.id, true)}
                    aria-label={t('planning.categories.archive', { name: category.name })}
                    title={t('planning.categories.archive', { name: category.name })}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-800"
                  >
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-600">{t('planning.categories.empty')}</p>
          )}
          {archived.length > 0 && (
            <>
              <p className="text-xs font-bold text-slate-500">{t('planning.categories.archived', { count: archived.length })}</p>
              <ul className="flex flex-wrap gap-1.5">
                {archived.map(category => (
                  <li key={category.id} className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 py-0.5 pl-2 pr-1 text-xs text-slate-600">
                    <Dot color={category.color} className="h-2.5 w-2.5 opacity-60" />
                    {category.name}
                    <button
                      type="button"
                      onClick={() => onArchive(category.id, false)}
                      aria-label={t('planning.categories.restore', { name: category.name })}
                      title={t('planning.categories.restore', { name: category.name })}
                      className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100 hover:text-slate-800"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="text-xs text-slate-600">{t('planning.categories.localNote')}</p>
        </div>
      )}
    </div>
  );
}
