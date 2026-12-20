import { useId, useState } from 'react';
import { CheckCircle2, Info, MapPin, UserCheck, Wrench } from 'lucide-react';
import { EQUIPMENT_MODES, MODE_CHOICES } from './equipmentMode';

const MODE_ICONS = { [EQUIPMENT_MODES.PROJECT]: MapPin, [EQUIPMENT_MODES.ASSIGNEE]: UserCheck };

// Premier accès à l'onglet Outillage, administrateur d'entreprise seulement (décidé par le serveur).
export default function EquipmentOnboarding({ t, busy = false, error = '', onChoose, onLater }) {
  const [choice, setChoice] = useState(EQUIPMENT_MODES.PROJECT);
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-8">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <Wrench className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-black text-slate-900 md:text-xl">{t('tools.mode.onboarding.title')}</h2>
          <p className="mt-1 text-sm text-slate-600">{t('tools.mode.onboarding.subtitle')}</p>
        </div>
      </div>

      <div role="radiogroup" aria-labelledby={titleId} className="mt-5 grid gap-3 sm:grid-cols-2">
        {MODE_CHOICES.map(mode => {
          const Icon = MODE_ICONS[mode];
          const selected = choice === mode;
          return (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={selected}
              data-mode={mode}
              disabled={busy}
              onClick={() => setChoice(mode)}
              className={`flex min-w-0 flex-col gap-2 rounded-2xl border p-4 text-left transition hover:border-indigo-300 disabled:opacity-60 ${selected ? 'border-indigo-500 bg-indigo-50/60 ring-2 ring-indigo-100' : 'border-slate-200 bg-white'}`}
            >
              <span className="flex items-center gap-2">
                <Icon className={`h-5 w-5 shrink-0 ${selected ? 'text-indigo-600' : 'text-slate-400'}`} aria-hidden="true" />
                <span className="font-bold text-slate-900">{t(`tools.mode.onboarding.${mode}.title`)}</span>
                {selected && (
                  <span className="ml-auto inline-flex items-center gap-1 text-xs font-bold text-indigo-700">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />{t('tools.mode.onboarding.selected')}
                  </span>
                )}
              </span>
              <span className="text-sm text-slate-600">{t(`tools.mode.onboarding.${mode}.description`)}</span>
            </button>
          );
        })}
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onLater}
          disabled={busy}
          className="rounded-xl px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
        >
          {t('tools.mode.onboarding.later')}
        </button>
        <button
          type="button"
          onClick={() => onChoose(choice)}
          disabled={busy}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
        >
          {busy ? t('tools.mode.onboarding.saving') : t('tools.mode.onboarding.confirm')}
        </button>
      </div>
    </section>
  );
}

// Bandeau discret pour les rôles de pilotage : ancien chantier, choix d'entreprise en attente, mode enregistré.
export function EquipmentModeNotice({ t, notice }) {
  if (!notice || notice === 'onboarding') return null;
  return (
    <p role="status" data-notice={notice} className="mb-3 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      <span>{t(`tools.mode.notice.${notice}`)}</span>
    </p>
  );
}
