import { useId } from 'react';
import { Briefcase, Building2, CalendarCheck, CalendarDays, FileText, Hash, Layers, Lock, MapPin, Navigation } from 'lucide-react';
import { DETAIL_LIMITS, PROJECT_TYPES, detailErrorText as errorText } from '../utils/chantierDetails';

// Champs des informations d'un chantier, communs à la création et à la modification.
// Fond slate-50 au repos, blanc et anneau indigo au focus. text-base sur mobile : évite le zoom
// automatique d'iOS à la saisie.
const inputBase = 'block min-h-11 w-full rounded-xl border border-slate-200 py-2.5 pr-3.5 text-base text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-red-400 aria-[invalid=true]:focus:ring-red-500/15 sm:text-sm';

function inputClassFor({ icon, surface }) {
  return `${inputBase} ${icon ? 'pl-10' : 'pl-3.5'} ${surface === 'white' ? 'bg-white' : 'bg-slate-50'}`;
}

// `children` reçoit les attributs du champ, dont className (avec la place de l'icône éventuelle).
// surface 'white' : champ posé sur un fond déjà teinté.
export function Field({ label, hint, error, required = false, icon: Icon, surface = 'muted', children }) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-slate-700">
        {label}{required && <span aria-hidden="true" className="text-rose-500"> *</span>}
      </label>
      <div className="group relative">
        {Icon && (
          <Icon
            aria-hidden="true"
            className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors ${
              error ? 'text-red-400' : 'text-slate-400 group-focus-within:text-indigo-600'
            }`}
          />
        )}
        {children({
          id,
          className: inputClassFor({ icon: Icon, surface }),
          'aria-invalid': error ? true : undefined,
          'aria-describedby': error ? errorId : undefined,
        })}
      </div>
      {hint && !error && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
      {error && <p id={errorId} className="mt-1 text-[11px] font-semibold text-red-700">{error}</p>}
    </div>
  );
}

// Nom, ville, adresse, type ; puis client / référence (administrateur uniquement).
export function ChantierIdentityFields({ t, values, onChange, errors = {}, autoFocus = false }) {
  const set = key => event => onChange({ ...values, [key]: event.target.value });
  return (
    <div className="space-y-3.5">
      {/* Sur PC, nom et type partagent une ligne : l'étape 1 tient sans défilement sur un portable. */}
      <div className="grid gap-3.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Field label={t('projectForm.fields.name')} required icon={Building2} error={errorText(t, errors.name)}>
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
            />
          )}
        </Field>
        <Field label={t('projectForm.fields.projectType')} icon={Layers} error={errorText(t, errors.projectType)}>
          {props => (
            <select {...props} value={values.projectType} onChange={set('projectType')}>
              <option value="">{t('projectForm.fields.projectTypeNone')}</option>
              {PROJECT_TYPES.map(type => <option key={type} value={type}>{t(`projectForm.types.${type}`)}</option>)}
            </select>
          )}
        </Field>
      </div>
      <div className="grid gap-3.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Field label={t('projectForm.fields.city')} icon={MapPin} error={errorText(t, errors.city)}>
          {props => (
            <input {...props} type="text" maxLength={DETAIL_LIMITS.city} autoComplete="address-level2"
              placeholder={t('projectForm.fields.cityPlaceholder')} value={values.city} onChange={set('city')} />
          )}
        </Field>
        <Field label={t('projectForm.fields.address')} icon={Navigation} error={errorText(t, errors.address)}>
          {props => (
            <input {...props} type="text" maxLength={DETAIL_LIMITS.address} autoComplete="street-address"
              placeholder={t('projectForm.fields.addressPlaceholder')} value={values.address} onChange={set('address')} />
          )}
        </Field>
      </div>

      <fieldset className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
        <legend className="sr-only">{t('projectForm.adminOnly')}</legend>
        <div aria-hidden="true" className="mb-3 flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 ring-1 ring-inset ring-amber-500/30">
            <Lock className="h-3.5 w-3.5" />
          </span>
          <p className="text-xs font-bold text-amber-900">{t('projectForm.adminOnly')}</p>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label={t('projectForm.fields.clientName')} icon={Briefcase} surface="white" error={errorText(t, errors.clientName)}>
            {props => (
              <input {...props} type="text" maxLength={DETAIL_LIMITS.clientName} autoComplete="organization"
                placeholder={t('projectForm.fields.clientPlaceholder')} value={values.clientName} onChange={set('clientName')} />
            )}
          </Field>
          <Field label={t('projectForm.fields.reference')} icon={Hash} surface="white" error={errorText(t, errors.reference)}>
            {props => (
              <input {...props} type="text" maxLength={DETAIL_LIMITS.reference} autoComplete="off"
                placeholder={t('projectForm.fields.referencePlaceholder')} value={values.reference} onChange={set('reference')} />
            )}
          </Field>
        </div>
      </fieldset>
    </div>
  );
}

export function ChantierDateFields({ t, values, onChange, errors = {} }) {
  const set = key => event => onChange({ ...values, [key]: event.target.value });
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label={t('projectForm.fields.startDate')} icon={CalendarDays} error={errorText(t, errors.plannedStartDate)}>
        {props => <input {...props} type="date" min="2000-01-01" max="2100-12-31" value={values.plannedStartDate} onChange={set('plannedStartDate')} />}
      </Field>
      <Field label={t('projectForm.fields.endDate')} icon={CalendarCheck} error={errorText(t, errors.plannedEndDate)}>
        {props => (
          <input {...props} type="date" min={values.plannedStartDate || '2000-01-01'} max="2100-12-31"
            value={values.plannedEndDate} onChange={set('plannedEndDate')} />
        )}
      </Field>
    </div>
  );
}

// Facultatifs : nom d'opération / groupement (titre des exports s'il est renseigné) et notes du chantier
// (accès, consignes, horaires types), visibles par les membres.
export function ChantierExportFields({ t, values, onChange, errors = {} }) {
  const set = key => event => onChange({ ...values, [key]: event.target.value });
  return (
    <div className="space-y-3.5">
      <Field label={t('projectForm.fields.exportName')} hint={t('projectForm.fields.exportNameHint')} icon={FileText} error={errorText(t, errors.exportName)}>
        {props => (
          <input {...props} type="text" maxLength={DETAIL_LIMITS.exportName} autoComplete="off"
            placeholder={t('projectForm.fields.exportNamePlaceholder')} value={values.exportName || ''} onChange={set('exportName')} />
        )}
      </Field>
      <Field label={t('projectForm.fields.notes')} hint={t('projectForm.fields.notesHint')} error={errorText(t, errors.notes)}>
        {props => (
          <textarea {...props} rows={4} maxLength={DETAIL_LIMITS.notes}
            className={`${props.className} min-h-24 resize-y`}
            placeholder={t('projectForm.fields.notesPlaceholder')} value={values.notes || ''} onChange={set('notes')} />
        )}
      </Field>
    </div>
  );
}
