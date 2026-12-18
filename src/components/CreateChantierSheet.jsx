import { Fragment, useId, useState } from 'react';
import {
  ArrowRight, Check, CheckCircle2, ChevronLeft, Clock, Copy, HardHat, KeyRound, Loader2, Plus, Share2,
  SlidersHorizontal, Tag, Users, Wrench,
} from 'lucide-react';
import { Sheet } from './ui/Sheet';
import WorkScheduleSettings from './WorkScheduleSettings';
import { ChantierDateFields, ChantierIdentityFields, Field } from './ChantierDetailsFields';
import {
  DETAIL_LIMITS, EMPTY_CHANTIER_DETAILS, detailErrorText as errorText, fieldErrors, parseChantierDetails, parseFirstTeam,
} from '../utils/chantierDetails';

const STEP_ONE_FIELDS = new Set(['name', 'city', 'address', 'projectType', 'clientName', 'reference']);

// Boutons du pied de fenêtre : discret, secondaire, principal (émeraude, mis en valeur).
// Sans classe d'affichage : chaque usage ajoute `inline-flex` (ou `hidden sm:inline-flex`), sinon les deux se contredisent.
const ghostButton = 'min-h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800 disabled:opacity-60';
const secondaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-center text-sm font-semibold leading-tight text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60';
const primaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-5 py-2 text-center text-sm font-bold leading-tight text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-emerald-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30 disabled:opacity-70';

// Indicateur d'étapes cliquable, posé sur l'en-tête sombre : étape en cours en blanc,
// étape franchie en émeraude (coche), étape à venir en translucide.
function Stepper({ t, step, onStep, disabled }) {
  const steps = [
    { index: 1, label: t('projectForm.steps.identity') },
    { index: 2, label: t('projectForm.steps.organisation') },
  ];
  return (
    <nav aria-label={t('projectForm.step', { current: step, total: steps.length })}>
      <ol className="flex items-center gap-2">
        {steps.map(({ index, label }) => {
          const active = index === step;
          const done = index < step;
          return (
            <Fragment key={index}>
              {index > 1 && (
                <li aria-hidden="true" className={`h-px w-3 shrink-0 sm:w-6 ${step >= index ? 'bg-emerald-300/70' : 'bg-white/25'}`} />
              )}
              <li className="min-w-0 flex-1">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onStep(index)}
                  aria-current={active ? 'step' : undefined}
                  className={`flex min-h-10 w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold transition-colors disabled:cursor-not-allowed ${
                    active
                      ? 'bg-white text-slate-900 shadow-md shadow-slate-950/20'
                      : done
                        ? 'bg-emerald-400/15 text-emerald-50 ring-1 ring-inset ring-emerald-300/35 hover:bg-emerald-400/25'
                        : 'bg-white/5 text-blue-100/85 ring-1 ring-inset ring-white/15 hover:bg-white/10'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                      active ? 'bg-indigo-600 text-white' : done ? 'bg-emerald-400 text-emerald-950' : 'bg-white/15 text-white'
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index}
                  </span>
                  <span className="min-w-0 leading-tight">{label}</span>
                </button>
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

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

  return (
    <Sheet
      placement="wide"
      tone="brand"
      icon={HardHat}
      title={t('projectForm.createTitle')}
      subtitle={t('projectForm.createSubtitle')}
      headerExtra={<Stepper t={t} step={step} onStep={setStep} disabled={busy} />}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className="flex items-center gap-2">
          {step === 1
            // Sur mobile, la croix ferme déjà : « Annuler » est masqué pour garder les boutons sur une ligne.
            ? <button type="button" disabled={busy} onClick={onClose} className={`${ghostButton} hidden sm:inline-flex`}>{t('common.cancel')}</button>
            : (
              <button type="button" disabled={busy} onClick={() => setStep(1)} className={`${ghostButton} inline-flex shrink-0`}>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" /> {t('common.previous')}
              </button>
            )}
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            {step === 1 && (
              <button type="button" disabled={busy} onClick={() => setStep(2)} className={`${secondaryButton} flex-1 sm:flex-none`}>
                <SlidersHorizontal className="hidden h-4 w-4 shrink-0 text-indigo-600 sm:block" aria-hidden="true" />
                {t('projectForm.organise')}
              </button>
            )}
            <button type="submit" form={formId} disabled={busy} className={`${primaryButton} flex-1 sm:flex-none`}>
              {busy
                ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                : <Plus className="h-4 w-4 shrink-0" strokeWidth={2.75} aria-hidden="true" />}
              {busy ? t('projectForm.creating') : t('projectForm.create')}
            </button>
          </div>
        </div>
      )}
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
        {step === 1 ? (
          <>
            <ChantierIdentityFields t={t} values={values} onChange={setValues} errors={errors} autoFocus />
            <p className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2.5 text-xs leading-snug text-emerald-900">
              <KeyRound className="mt-px h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              {t('projectForm.codeHint')}
            </p>
          </>
        ) : (
          <>
            <ChantierDateFields t={t} values={values} onChange={setValues} errors={errors} />

            <section className={`rounded-2xl border p-3.5 transition-colors ${withTeam ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-200 bg-white'}`}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={withTeam}
                  onChange={event => setWithTeam(event.target.checked)}
                  className="h-5 w-5 shrink-0 rounded accent-emerald-600"
                />
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 ring-1 ring-inset ring-emerald-500/20">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </span>
                {t('projectForm.firstTeam.toggle')}
              </label>
              {withTeam && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label={t('projectForm.firstTeam.name')} required icon={Tag} surface="white" error={errorText(t, errors.teamName)}>
                    {props => (
                      <input {...props} type="text" maxLength={DETAIL_LIMITS.teamName} autoComplete="off"
                        placeholder={t('projectForm.firstTeam.namePlaceholder')} value={team.name}
                        onChange={event => setTeam(current => ({ ...current, name: event.target.value }))} />
                    )}
                  </Field>
                  <Field label={t('projectForm.firstTeam.specialty')} icon={Wrench} surface="white" error={errorText(t, errors.teamSpecialty)}>
                    {props => (
                      <input {...props} type="text" maxLength={DETAIL_LIMITS.teamSpecialty} autoComplete="off"
                        placeholder={t('projectForm.firstTeam.specialtyPlaceholder')} value={team.specialty}
                        onChange={event => setTeam(current => ({ ...current, specialty: event.target.value }))} />
                    )}
                  </Field>
                  <p className="text-[11px] text-slate-500 sm:col-span-2">{t('projectForm.firstTeam.hint')}</p>
                </div>
              )}
            </section>
          </>
        )}

        {formError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{formError}</p>}
      </form>

      {step === 2 && (
        // Hors du formulaire : l'éditeur d'horaires ouvre sa propre fenêtre avec son propre formulaire.
        <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-700 ring-1 ring-inset ring-indigo-500/20">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-semibold text-slate-800">{t('projectForm.scheduleTitle')}</h4>
            <p className="text-[11px] text-slate-500">
              {t(schedule ? 'projectForm.scheduleCustom' : 'projectForm.scheduleStandard')}
            </p>
          </div>
          <WorkScheduleSettings
            t={t}
            locale={locale}
            schedule={schedule}
            isCustom={Boolean(schedule)}
            onSave={async next => setSchedule(next)}
            onReset={async () => setSchedule(null)}
          />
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

  const actionButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50';

  return (
    <Sheet
      placement="center"
      tone="brand"
      icon={CheckCircle2}
      title={t('projectForm.success.title')}
      subtitle={[created.name, created.city].filter(Boolean).join(' · ')}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={(
        <button type="button" onClick={onOpenProject} className={`${primaryButton} w-full`}>
          {t('projectForm.success.open')}
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      )}
    >
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 p-4 text-center text-white ring-1 ring-indigo-900/50">
        <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200/70">{t('projectForm.success.codeLabel')}</p>
        <p className="mt-1 select-all break-all font-mono text-2xl font-black tracking-[0.2em]">{created.code}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => copy(created.code, 'projectForm.success.codeCopied')} className={actionButton}>
          <Copy className="h-4 w-4 text-indigo-600" aria-hidden="true" /> {t('projectForm.success.copy')}
        </button>
        <button type="button" onClick={share} className={actionButton}>
          <Share2 className="h-4 w-4 text-indigo-600" aria-hidden="true" /> {t('projectForm.success.share')}
        </button>
      </div>
      <p className="min-h-4 text-center text-xs font-semibold text-emerald-700" aria-live="polite">{feedback}</p>
      <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs leading-snug text-slate-600">{t('projectForm.success.approvalHint')}</p>
    </Sheet>
  );
}
