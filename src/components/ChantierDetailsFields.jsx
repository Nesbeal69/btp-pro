import { useId } from 'react';
import { Lock } from 'lucide-react';
import { DETAIL_LIMITS, PROJECT_TYPES, detailErrorText as errorText } from '../utils/chantierDetails';

// Champs des informations d'un chantier, communs à la création et à la modification.
// text-base sur mobile : évite le zoom automatique d'iOS à la saisie.
export const inputClass = 'block min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none aria-[invalid=true]:border-red-400 sm:text-sm';

export function Field({ label, hint, error, required = false, children }) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}{required && <span aria-hidden="true"> *</span>}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? errorId : undefined })}
      {hint && !error && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
      {error && <p id={errorId} className="mt-1 text-[11px] font-semibold text-red-700">{error}</p>}
    </div>
  );
}

// Nom, ville, adresse, type ; puis client / référence (administrateur uniquement).
export function ChantierIdentityFields({ t, values, onChange, errors = {}, autoFocus = false }) {
  const set = key => event => onChange({ ...values, [key]: event.target.value });
  return (
    <div className="space-y-4">
      <Field label={t('projectForm.fields.name')} required error={errorText(t, errors.name)}>
        {props => (
          <input
            {...props}
            type="text"
            required
            autoFocus={autoFocus}
            maxLength={DETAIL_LIMITS.name}
            autoComplete="off"
            placeholder={t('projectForm.fields.namePlaceholder')}
            value={values.name}
            onChange={set('name')}
            className={inputClass}
          />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Field label={t('projectForm.fields.city')} error={errorText(t, errors.city)}>
          {props => (
            <input {...props} type="text" maxLength={DETAIL_LIMITS.city} autoComplete="address-level2"
              placeholder={t('projectForm.fields.cityPlaceholder')} value={values.city} onChange={set('city')} className={inputClass} />
          )}
        </Field>
        <Field label={t('projectForm.fields.address')} error={errorText(t, errors.address)}>
          {props => (
            <input {...props} type="text" maxLength={DETAIL_LIMITS.address} autoComplete="street-address"
              placeholder={t('projectForm.fields.addressPlaceholder')} value={values.address} onChange={set('address')} className={inputClass} />
          )}
        </Field>
      </div>
      <Field label={t('projectForm.fields.projectType')} error={errorText(t, errors.projectType)}>
        {props => (
          <select {...props} value={values.projectType} onChange={set('projectType')} className={inputClass}>
            <option value="">{t('projectForm.fields.projectTypeNone')}</option>
            {PROJECT_TYPES.map(type => <option key={type} value={type}>{t(`projectForm.types.${type}`)}</option>)}
          </select>
        )}
      </Field>

      <fieldset className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-3">
        <legend className="flex items-center gap-1.5 px-1 text-[11px] font-semibold text-slate-600">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" /> {t('projectForm.adminOnly')}
        </legend>
        <Field label={t('projectForm.fields.clientName')} error={errorText(t, errors.clientName)}>
          {props => (
            <input {...props} type="text" maxLength={DETAIL_LIMITS.clientName} autoComplete="organization"
              placeholder={t('projectForm.fields.clientPlaceholder')} value={values.clientName} onChange={set('clientName')} className={inputClass} />
          )}
        </Field>
        <Field label={t('projectForm.fields.reference')} error={errorText(t, errors.reference)}>
          {props => (
            <input {...props} type="text" maxLength={DETAIL_LIMITS.reference} autoComplete="off"
              placeholder={t('projectForm.fields.referencePlaceholder')} value={values.reference} onChange={set('reference')} className={inputClass} />
          )}
        </Field>
      </fieldset>
    </div>
  );
}

export function ChantierDateFields({ t, values, onChange, errors = {} }) {
  const set = key => event => onChange({ ...values, [key]: event.target.value });
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label={t('projectForm.fields.startDate')} error={errorText(t, errors.plannedStartDate)}>
        {props => <input {...props} type="date" min="2000-01-01" max="2100-12-31" value={values.plannedStartDate} onChange={set('plannedStartDate')} className={inputClass} />}
      </Field>
      <Field label={t('projectForm.fields.endDate')} error={errorText(t, errors.plannedEndDate)}>
        {props => (
          <input {...props} type="date" min={values.plannedStartDate || '2000-01-01'} max="2100-12-31"
            value={values.plannedEndDate} onChange={set('plannedEndDate')} className={inputClass} />
        )}
      </Field>
    </div>
  );
}
