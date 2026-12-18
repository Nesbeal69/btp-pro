import { useId, useState } from 'react';
import { CheckCircle2, Copy, Share2, Users } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import WorkScheduleSettings from './WorkScheduleSettings';
import { ChantierDateFields, ChantierIdentityFields, Field, inputClass } from './ChantierDetailsFields';
import {
  DETAIL_LIMITS, EMPTY_CHANTIER_DETAILS, detailErrorText as errorText, fieldErrors, parseChantierDetails, parseFirstTeam,
} from '../utils/chantierDetails';

const STEP_ONE_FIELDS = new Set(['name', 'city', 'address', 'projectType', 'clientName', 'reference']);

// Création d'un chantier en 2 étapes (le chantier, puis l'organisation, facultative) et carte de
// confirmation avec le code d'accès à partager. `onCreate(payload)` renvoie { code } ou null si
// l'action a été interrompue (limite de formule : la fenêtre « Passer en Pro » a pris le relais).
export default function CreateChantierSheet({ t, locale, onCreate, onOpenProject, onClose }) {
  const formId = useId();
  const [step, setStep] = useState(1);
  const [values, setValues] = useState({ ...EMPTY_CHANTIER_DETAILS });
  const [schedule, setSchedule] = useState(null);
  const [withTeam, setWithTeam] = useState(false);
  const [team, setTeam] = useState({ name: '', specialty: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);

  const submit = async event => {
    event?.preventDefault();
    if (busy) return;
    const details = parseChantierDetails(values);
    const firstTeam = withTeam ? parseFirstTeam(team) : null;
    const allErrors = fieldErrors([...details.errors, ...(firstTeam?.errors || [])]);
    setErrors(allErrors);
    setFormError('');
    if (Object.keys(allErrors).length) {
      if (Object.keys(allErrors).some(key => STEP_ONE_FIELDS.has(key))) setStep(1);
      return;
    }
    setBusy(true);
    try {
      const result = await onCreate({
        ...details.values,
        ...(schedule ? { workSchedule: schedule } : {}),
        ...(firstTeam ? { firstTeam: firstTeam.values } : {}),
      });
      if (result?.code) setCreated({ code: result.code, name: details.values.name, city: details.values.city });
    } catch (error) {
      console.error('Erreur création chantier :', error);
      const serverErrors = fieldErrors(error?.details?.errors);
      if (Object.keys(serverErrors).length) {
        setErrors(serverErrors);
        if (Object.keys(serverErrors).some(key => STEP_ONE_FIELDS.has(key))) setStep(1);
      } else {
        setFormError(t('projectForm.errors.createFailed'));
      }
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return <CreatedCard t={t} created={created} onOpenProject={onOpenProject} onClose={onClose} />;
  }

  const secondary = 'min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-60';
  const primary = 'min-h-11 rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60';

  return (
    <Sheet
      placement="center"
      title={t('projectForm.createTitle')}
      subtitle={`${t('projectForm.step', { current: step, total: 2 })} · ${t(step === 1 ? 'projectForm.steps.identity' : 'projectForm.steps.organisation')}`}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-2">
          {step === 1
            // Sur mobile, la croix ferme déjà : « Annuler » est masqué pour garder les boutons sur une ligne.
            ? <button type="button" disabled={busy} onClick={onClose} className={`${secondary} hidden sm:inline-flex sm:items-center`}>{t('common.cancel')}</button>
            : <button type="button" disabled={busy} onClick={() => setStep(1)} className={secondary}>{t('common.previous')}</button>}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {step === 1 && (
              <button type="button" disabled={busy} onClick={() => setStep(2)} className={`${secondary} border border-slate-200 bg-white`}>
                {t('projectForm.organise')}
              </button>
            )}
            <button type="submit" form={formId} disabled={busy} className={primary}>
              {busy ? t('projectForm.creating') : t('projectForm.create')}
            </button>
          </div>
        </div>
      )}
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
        <ol className="flex gap-1.5" aria-hidden="true">
          {[1, 2].map(index => (
            <li key={index} className={`h-1 flex-1 rounded-full ${index <= step ? 'bg-slate-900' : 'bg-slate-200'}`} />
          ))}
        </ol>

        {step === 1 ? (
          <>
            <ChantierIdentityFields t={t} values={values} onChange={setValues} errors={errors} autoFocus />
            <p className="rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-900">{t('projectForm.codeHint')}</p>
          </>
        ) : (
          <>
            <ChantierDateFields t={t} values={values} onChange={setValues} errors={errors} />

            <section className="space-y-3 rounded-2xl border border-slate-200 p-3">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={withTeam}
                  onChange={event => setWithTeam(event.target.checked)}
                  className="h-5 w-5 shrink-0 rounded text-emerald-600"
                />
                <Users className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                {t('projectForm.firstTeam.toggle')}
              </label>
              {withTeam && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('projectForm.firstTeam.name')} required error={errorText(t, errors.teamName)}>
                    {props => (
                      <input {...props} type="text" maxLength={DETAIL_LIMITS.teamName} autoComplete="off"
                        placeholder={t('projectForm.firstTeam.namePlaceholder')} value={team.name}
                        onChange={event => setTeam(current => ({ ...current, name: event.target.value }))} className={inputClass} />
                    )}
                  </Field>
                  <Field label={t('projectForm.firstTeam.specialty')} error={errorText(t, errors.teamSpecialty)}>
                    {props => (
                      <input {...props} type="text" maxLength={DETAIL_LIMITS.teamSpecialty} autoComplete="off"
                        placeholder={t('projectForm.firstTeam.specialtyPlaceholder')} value={team.specialty}
                        onChange={event => setTeam(current => ({ ...current, specialty: event.target.value }))} className={inputClass} />
                    )}
                  </Field>
                  <p className="text-[11px] text-slate-500 sm:col-span-2">{t('projectForm.firstTeam.hint')}</p>
                </div>
              )}
            </section>
          </>
        )}

        {formError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{formError}</p>}
      </form>

      {step === 2 && (
        // Hors du formulaire : l'éditeur d'horaires ouvre sa propre fenêtre avec son propre formulaire.
        <section className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('projectForm.scheduleTitle')}</h4>
          <div className="flex flex-wrap items-center gap-2">
            <WorkScheduleSettings
              t={t}
              locale={locale}
              schedule={schedule}
              isCustom={Boolean(schedule)}
              onSave={async next => setSchedule(next)}
              onReset={async () => setSchedule(null)}
            />
            <span className="text-[11px] text-slate-500">
              {t(schedule ? 'projectForm.scheduleCustom' : 'projectForm.scheduleStandard')}
            </span>
          </div>
        </section>
      )}
    </Sheet>
  );
}

function CreatedCard({ t, created, onOpenProject, onClose }) {
  const [feedback, setFeedback] = useState('');
  const shareMessage = t('projectForm.success.shareMessage', {
    name: created.name,
    code: created.code,
    url: typeof window !== 'undefined' ? window.location.origin : '',
  });

  const copy = async (text, doneKey) => {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(t(doneKey));
    } catch {
      setFeedback(t('projectForm.success.copyFailed'));
    }
  };

  const share = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t('projectForm.success.shareTitle'), text: shareMessage });
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }
    await copy(shareMessage, 'projectForm.success.messageCopied');
  };

  return (
    <Sheet
      placement="center"
      title={t('projectForm.success.title')}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={(
        <button
          type="button"
          onClick={onOpenProject}
          className="min-h-11 w-full rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700"
        >
          {t('projectForm.success.open')}
        </button>
      )}
    >
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" aria-hidden="true" />
        <div className="min-w-0">
          <p className="break-words text-base font-black text-slate-900">{created.name}</p>
          {created.city && <p className="text-xs text-slate-500">{created.city}</p>}
        </div>
      </div>

      <div className="rounded-2xl bg-slate-900 p-4 text-center text-white">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('projectForm.success.codeLabel')}</p>
        <p className="mt-1 select-all break-all font-mono text-2xl font-black tracking-[0.2em]">{created.code}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => copy(created.code, 'projectForm.success.codeCopied')}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <Copy className="h-4 w-4" aria-hidden="true" /> {t('projectForm.success.copy')}
        </button>
        <button
          type="button"
          onClick={share}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" /> {t('projectForm.success.share')}
        </button>
      </div>
      <p className="min-h-4 text-center text-xs font-semibold text-emerald-700" aria-live="polite">{feedback}</p>
      <p className="text-xs text-slate-500">{t('projectForm.success.approvalHint')}</p>
    </Sheet>
  );
}
