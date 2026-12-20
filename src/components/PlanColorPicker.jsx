import { Check } from 'lucide-react';
import { PLAN_COLORS, autoPlanColor, normalizePlanColor, planColor } from '../utils/planColors';

// Couleur / catégorie optionnelle d'une tâche. « Auto » = couleur déterministe calculée depuis le titre.
export default function PlanColorPicker({ t, task, onChange }) {
  const chosen = normalizePlanColor(task?.color);
  const auto = planColor(autoPlanColor(task));
  const swatch = (selected, className, label, onClick, key) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex h-7 w-7 items-center justify-center rounded-full ${className} ring-offset-2 transition ${selected ? 'ring-2 ring-slate-900' : 'hover:ring-2 hover:ring-slate-300'}`}
    >
      {selected && <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />}
    </button>
  );
  return (
    <div>
      <span className="mb-1 block text-[10px] font-bold uppercase text-slate-500">{t('planning.colors.label')}</span>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t('planning.colors.label')}>
        <button
          type="button"
          role="radio"
          aria-checked={!chosen}
          onClick={() => onChange(null)}
          title={t('planning.colors.autoHint')}
          className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold transition ${!chosen ? 'border-slate-900 bg-white text-slate-900' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'}`}
        >
          <span className={`h-3 w-3 rounded-full ${auto.swatch}`} aria-hidden="true" />
          {t('planning.colors.auto')}
        </button>
        {PLAN_COLORS.map(color => swatch(
          chosen === color.id,
          color.swatch,
          t(`planning.colors.names.${color.id}`),
          () => onChange(color.id),
          color.id,
        ))}
      </div>
    </div>
  );
}
