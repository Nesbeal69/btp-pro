import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BadgeCheck, Building2, Check, CircleCheck, Clock, CreditCard, Hash, Loader2, Lock, LogOut,
  Minus, UserRound,
} from 'lucide-react';
import { ChantierIdentityFields, Field } from '../components/ChantierDetailsFields';
import { chantierDetailsFromProject, fieldErrors, parseChantierDetails } from '../utils/chantierDetails';
import { BILLING_INTERVALS, billingErrorKey, findOffer, formatAmount, annualSavings } from '../utils/billingSubscription';
import {
  COMPANY_LIMITS, DEFAULT_PLAN_BY_PATH, clearDraft, companyErrors, loadDraft, onboardingErrorKey, onboardingSteps,
  paymentSyncState, saveDraft,
} from '../utils/onboarding';

const storage = () => (typeof window === 'undefined' ? null : window.localStorage);

const PATHS = Object.freeze([
  { id: 'solo', icon: UserRound, plan: 'essentiel', features: ['f1', 'f2', 'f3'] },
  { id: 'company', icon: Building2, plan: 'pro', features: ['f1', 'f2', 'f3'] },
]);

// Essentiel (solo) / Entreprise (Pro) en bref : valeurs tirées des limites des formules.
const COMPARISON = Object.freeze([
  { key: 'projects', solo: 'one', company: 'unlimitedPro' },
  { key: 'teams', solo: 'one', company: 'unlimitedPro' },
  { key: 'tools', solo: 'included', company: 'included' },
  { key: 'workspace', solo: null, company: 'included' },
  { key: 'delegation', solo: null, company: 'included' },
]);

const primaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60';
const ghostButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-400/30 disabled:opacity-60';

function Skeleton({ className = '' }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded-md bg-slate-200 ${className}`} />;
}

function StepPills({ t, steps, current }) {
  const index = steps.indexOf(current);
  return (
    <ol className="flex items-center gap-1.5" aria-label={t('onboarding.stepOf', { current: index + 1, total: steps.length })}>
      {steps.map((step, position) => {
        const done = position < index;
        const active = position === index;
        return (
          <li key={step} className="flex items-center gap-1.5">
            <span
              aria-current={active ? 'step' : undefined}
              className={`flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-bold transition-all duration-300 ${
                active ? 'bg-white text-indigo-900 shadow-sm' : done ? 'bg-emerald-400/20 text-emerald-100' : 'bg-white/10 text-blue-100/70'
              }`}
            >
              {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <span aria-hidden="true">{position + 1}</span>}
              <span className={active ? '' : 'hidden sm:inline'}>{t(`onboarding.stepLabels.${step}`)}</span>
            </span>
            {position < steps.length - 1 && <span aria-hidden="true" className={`h-px w-3 sm:w-5 ${done ? 'bg-emerald-300/60' : 'bg-white/20'}`} />}
          </li>
        );
      })}
    </ol>
  );
}

function PriceFrom({ t, offers, plan, locale }) {
  if (offers.loading) return <Skeleton className="h-4 w-28" />;
  const offer = findOffer(offers.list, plan, 'month');
  if (!offer) return null;
  return (
    <p className="text-xs font-semibold text-slate-500">
      {t('onboarding.fromPrice', { amount: formatAmount(offer.amount, offer.currency, locale) })}
    </p>
  );
}

function PathCard({ t, path, selected, onSelect, offers, locale }) {
  const Icon = path.icon;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`group relative flex h-full flex-col rounded-2xl border-2 bg-white p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/25 motion-reduce:transform-none ${
        selected ? 'border-indigo-600 shadow-lg shadow-indigo-600/10' : 'border-slate-200 hover:border-indigo-300'
      }`}
    >
      <span className="flex items-start justify-between gap-3">
        <span className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
          selected ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-700 group-hover:bg-indigo-100'
        }`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all ${
          selected ? 'scale-100 border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 text-transparent'
        }`}>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sr-only">{selected ? t('onboarding.selected') : ''}</span>
        </span>
      </span>
      <span className="mt-4 block text-base font-black text-slate-900">{t(`onboarding.paths.${path.id}.title`)}</span>
      <span className="mt-1 block text-sm text-slate-600">{t(`onboarding.paths.${path.id}.tagline`)}</span>
      <span className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
        <BadgeCheck className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
        {t(`onboarding.paths.${path.id}.plan`)}
      </span>
      <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
        {path.features.map(feature => (
          <li key={feature} className="flex items-start gap-2 text-xs leading-snug text-slate-600">
            <Check className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            {t(`onboarding.paths.${path.id}.${feature}`)}
          </li>
        ))}
      </ul>
      <span className="mt-auto block pt-4"><PriceFrom t={t} offers={offers} plan={path.plan} locale={locale} /></span>
    </button>
  );
}

function Comparison({ t, selected }) {
  const cell = value => (value
    ? <span className="font-semibold text-slate-800">{t(`onboarding.compare.${value}`)}</span>
    : <Minus className="mx-auto h-4 w-4 text-slate-300" aria-label={t('onboarding.compare.notIncluded')} />);
  const column = id => `px-3 py-2.5 text-center transition-colors ${selected === id ? 'bg-indigo-50/70' : ''}`;
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <table className="w-full text-xs">
        <caption className="border-b border-slate-100 px-4 py-3 text-left text-sm font-black text-slate-900">{t('onboarding.compare.title')}</caption>
        <thead>
          <tr className="text-[11px] uppercase tracking-wide text-slate-500">
            <th scope="col" className="px-4 py-2 text-left font-bold"><span className="sr-only">{t('onboarding.compare.feature')}</span></th>
            <th scope="col" className={`${column('solo')} font-bold`}>{t('onboarding.compare.solo')}</th>
            <th scope="col" className={`${column('company')} font-bold`}>{t('onboarding.compare.company')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {COMPARISON.map(row => (
            <tr key={row.key}>
              <th scope="row" className="px-4 py-2.5 text-left font-medium text-slate-600">{t(`onboarding.compare.rows.${row.key}`)}</th>
              <td className={column('solo')}>{cell(row.solo)}</td>
              <td className={column('company')}>{cell(row.company)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlanOption({ t, plan, interval, offers, locale, selected, recommended, onSelect }) {
  const offer = findOffer(offers.list, plan, interval);
  const savings = interval === 'year' ? annualSavings(offers.list, plan) : null;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`relative flex flex-col rounded-2xl border-2 bg-white p-4 text-left transition-all duration-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/25 ${
        selected ? 'border-indigo-600 shadow-md shadow-indigo-600/10' : 'border-slate-200 hover:border-indigo-300'
      }`}
    >
      {recommended && (
        <span className="absolute -top-2.5 left-4 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
          {t('onboarding.plan.recommended')}
        </span>
      )}
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-black text-slate-900">{t(`billing.plans.${plan}.name`)}</span>
        <span className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${selected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 text-transparent'}`}>
          <Check className="h-3 w-3" aria-hidden="true" />
        </span>
      </span>
      <span className="mt-1 text-xs text-slate-500">{t(`billing.plans.${plan}.summary`)}</span>
      <span className="mt-3 flex items-baseline gap-1">
        {offers.loading ? <Skeleton className="h-6 w-20" /> : offer ? (
          <>
            <span className="text-xl font-black text-slate-900">{formatAmount(offer.amount, offer.currency, locale)}</span>
            <span className="text-xs text-slate-500">{t(interval === 'year' ? 'billing.subscription.perYear' : 'billing.subscription.perMonth')}</span>
          </>
        ) : <span className="text-xs text-slate-400">—</span>}
      </span>
      {savings && (
        <span className="mt-1 text-[11px] font-bold text-emerald-700">
          {t('billing.subscription.savings', { amount: formatAmount(savings.amount, savings.currency, locale) })}
        </span>
      )}
    </button>
  );
}

// Attente de la confirmation de l'abonnement (webhook Stripe → companies/{id}), jamais déduite de l'URL.
function PaymentSync({ t, company, onContinue }) {
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const finished = useRef(false);
  const state = paymentSyncState(company, { startedAt, now });

  useEffect(() => {
    if (state === 'paid') return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [state]);

  useEffect(() => {
    if (state !== 'paid' || finished.current) return;
    finished.current = true;
    onContinue();
  }, [state, onContinue]);

  const pending = String(company?.subscriptionStatus || '') === 'incomplete';
  const steps = [
    { key: 'payment', done: true },
    { key: 'confirm', done: state === 'paid' },
    { key: 'space', done: false, active: state === 'paid' },
  ];
  return (
    <div className="mx-auto w-full max-w-md onboarding-step-in">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xl shadow-slate-900/5 sm:p-8">
        <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl transition-colors duration-500 ${state === 'paid' ? 'bg-emerald-100 text-emerald-600' : 'bg-indigo-50 text-indigo-600'}`}>
          {state === 'paid'
            ? <CircleCheck className="h-8 w-8" aria-hidden="true" />
            : <Loader2 className="h-8 w-8 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        </div>
        <h1 className="mt-5 text-lg font-black text-slate-900" aria-live="polite">
          {state === 'paid'
            ? t('onboarding.sync.paid', { plan: t(`billing.plans.${company?.plan === 'pro' ? 'pro' : 'essentiel'}.name`) })
            : t('onboarding.sync.title')}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {state === 'paid' ? t('onboarding.sync.paidHint') : pending ? t('onboarding.sync.pending') : t('onboarding.sync.waiting')}
        </p>
        <ol className="mt-6 space-y-2.5 text-left">
          {steps.map(step => (
            <li key={step.key} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${step.done ? 'bg-emerald-500 text-white' : 'bg-white text-slate-400 ring-1 ring-slate-200'}`}>
                {step.done ? <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  : step.active || (step.key === 'confirm' && state !== 'paid')
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    : <Clock className="h-3.5 w-3.5" aria-hidden="true" />}
              </span>
              <span className={`text-xs font-semibold ${step.done ? 'text-slate-900' : 'text-slate-500'}`}>{t(`onboarding.sync.steps.${step.key}`)}</span>
            </li>
          ))}
        </ol>
        {state === 'slow' && (
          <div className="mt-6 space-y-3 onboarding-step-in">
            <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-left text-xs leading-relaxed text-amber-900 ring-1 ring-amber-200">{t('onboarding.sync.slow')}</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => { setBusy(true); finished.current = true; onContinue(); }}
              className={`${primaryButton} w-full`}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {t('onboarding.sync.continue')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Page plein écran d'accueil d'un compte créateur (jamais une fenêtre modale).
// `company` : companies/{id} à jour (null tant qu'elle n'existe pas) ; `returnState` : retour de Stripe
// sur /onboarding (« success » ou « cancel »), lu une fois au chargement.
export default function Onboarding({
  t, locale, language, user, project, company, returnState, callFunction, onStarted, onFinished, onLogout,
}) {
  const uid = String(user?.uid || user?.firestoreId || '');
  const [draft, setDraft] = useState(() => loadDraft(storage(), uid));
  const [chantierEdited, setChantierEdited] = useState(() => Boolean(draft.chantier.name));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [phase, setPhase] = useState(() => (
    user?.onboarding?.status === 'awaiting_payment' && returnState === 'success' ? 'sync' : 'form'
  ));
  const [offers, setOffers] = useState({ loading: true, configured: true, list: [], failed: false });
  const callRef = useRef(callFunction);
  const finishing = useRef(false);

  useEffect(() => { saveDraft(storage(), uid, draft); }, [uid, draft]);

  useEffect(() => {
    let cancelled = false;
    callRef.current('getBillingOffers', {})
      .then(result => {
        if (!cancelled) setOffers({ loading: false, configured: result?.configured !== false, list: result?.offers || [], failed: false });
      })
      .catch(loadError => {
        console.error('Tarifs Stripe indisponibles :', loadError);
        if (!cancelled) setOffers({ loading: false, configured: true, list: [], failed: true });
      });
    return () => { cancelled = true; };
  }, []);

  // 1er chantier : pré-rempli avec celui créé à l'inscription tant que l'utilisateur n'y a pas touché.
  const chantier = chantierEdited ? draft.chantier : { ...draft.chantier, ...chantierDetailsFromProject(project) };
  const steps = onboardingSteps(draft.path);
  const stepIndex = steps.indexOf(draft.step);
  const plan = draft.plan || DEFAULT_PLAN_BY_PATH[draft.path] || 'essentiel';
  const canPay = offers.configured && !offers.failed && !offers.loading && Boolean(findOffer(offers.list, plan, draft.interval));
  const update = patch => setDraft(current => ({ ...current, ...patch }));
  const goTo = step => { setErrors({}); setError(''); update({ step }); };

  const finish = async () => {
    if (finishing.current) return;
    finishing.current = true;
    try {
      await callFunction('finishOnboarding', {});
      clearDraft(storage(), uid);
      onFinished();
    } catch (finishError) {
      console.error('Fin de l’accueil :', finishError);
      finishing.current = false;
      setPhase('form');
      setError(t(onboardingErrorKey(finishError)));
    }
  };

  const next = () => {
    if (draft.step === 'path') {
      if (!draft.path) { setError(t('onboarding.errors.choosePath')); return; }
    } else if (draft.step === 'company') {
      const found = companyErrors(draft, draft.path);
      if (Object.keys(found).length) { setErrors(found); return; }
    } else if (draft.step === 'chantier') {
      const found = fieldErrors(parseChantierDetails(chantier).errors);
      if (Object.keys(found).length) { setErrors(found); return; }
    }
    goTo(steps[stepIndex + 1]);
  };

  const submit = async payNow => {
    if (busy) return;
    setBusy(payNow ? 'pay' : 'skip');
    setError('');
    let started = null;
    try {
      started = await callFunction('startOnboarding', {
        path: draft.path,
        company: { legalName: draft.legalName, siret: draft.siret },
        chantier,
        payNow,
      });
      onStarted(started);
    } catch (startError) {
      console.error('Accueil :', startError);
      const details = fieldErrors(startError?.details?.errors);
      if (details.name || details.city || details.address) goTo('chantier');
      setErrors(details);
      setError(t(onboardingErrorKey(startError)));
      setBusy('');
      return;
    }
    if (!payNow) {
      clearDraft(storage(), uid);
      onFinished();
      return;
    }
    try {
      const { url } = await callFunction('createCheckoutSession', {
        plan, interval: draft.interval, returnPath: '/onboarding', returnOrigin: window.location.origin, language,
      });
      if (!url) throw new Error('Missing Stripe URL');
      window.location.assign(url);
    } catch (checkoutError) {
      console.error('Stripe (createCheckoutSession) :', checkoutError);
      // Abonnement déjà en place pour cette entreprise : rien à payer, l'accueil se termine.
      if (checkoutError?.details?.reason === 'subscription-exists') {
        await finish();
        return;
      }
      setError(t(billingErrorKey(checkoutError)));
      setBusy('');
    }
  };

  const companyName = draft.legalName || company?.name || '';
  const firstName = String(user?.firstName || '').trim();

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900">
      <header className="relative overflow-hidden bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <img src="/logo-off.png" alt="" className="h-9 w-9 rounded-lg bg-white/90 object-contain p-0.5" />
            <span className="text-base font-black tracking-tight">BÂTIR+ <span className="font-light text-blue-300">PRO</span></span>
          </div>
          <button type="button" onClick={onLogout} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-blue-100 transition hover:bg-white/10 hover:text-white">
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> {t('common.logout')}
          </button>
        </div>
        {phase === 'form' && (
          <div className="relative mx-auto w-full max-w-5xl px-4 pb-5 sm:px-6">
            <StepPills t={t} steps={steps} current={draft.step} />
          </div>
        )}
      </header>

      <main className="flex flex-1 flex-col px-4 py-6 sm:px-6 sm:py-10">
        {phase === 'sync' ? (
          <PaymentSync t={t} company={company} onContinue={finish} />
        ) : (
          <div key={draft.step} className="mx-auto w-full max-w-5xl onboarding-step-in">
            {returnState === 'cancel' && draft.step === 'plan' && (
              <p role="status" className="mx-auto mb-5 max-w-2xl rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-900 ring-1 ring-sky-200">{t('onboarding.cancelled')}</p>
            )}

            {draft.step === 'path' && (
              <section aria-labelledby="onboarding-path-title">
                <p className="text-sm font-semibold text-indigo-700">{t('onboarding.welcome', { name: firstName })}</p>
                <h1 id="onboarding-path-title" className="mt-1 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">{t('onboarding.pathTitle')}</h1>
                <p className="mt-2 max-w-2xl text-sm text-slate-600">{t('onboarding.intro')}</p>
                <div className="mt-6 grid gap-4 md:grid-cols-2">
                  {PATHS.map(path => (
                    <PathCard
                      key={path.id}
                      t={t}
                      path={path}
                      locale={locale}
                      offers={offers}
                      selected={draft.path === path.id}
                      onSelect={() => { setError(''); update({ path: path.id, plan: DEFAULT_PLAN_BY_PATH[path.id] }); }}
                    />
                  ))}
                </div>
                <div className="mt-6"><Comparison t={t} selected={draft.path} /></div>
              </section>
            )}

            {draft.step === 'company' && (
              <section aria-labelledby="onboarding-company-title" className="mx-auto max-w-xl">
                <h1 id="onboarding-company-title" className="text-2xl font-black tracking-tight text-slate-900">{t('onboarding.company.title')}</h1>
                <p className="mt-2 text-sm text-slate-600">{t('onboarding.company.subtitle')}</p>
                <div className="mt-6 space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <Field label={t('onboarding.company.legalName')} required icon={Building2}
                    error={errors.legalName ? t(`onboarding.company.errors.${errors.legalName}`) : ''}>
                    {props => (
                      <input {...props} type="text" autoFocus required maxLength={COMPANY_LIMITS.legalName} autoComplete="organization"
                        placeholder={t('onboarding.company.legalNamePlaceholder')} value={draft.legalName}
                        onChange={event => update({ legalName: event.target.value })} />
                    )}
                  </Field>
                  <Field label={t('onboarding.company.siret')} icon={Hash} hint={t('onboarding.company.siretHint')}
                    error={errors.siret ? t(`onboarding.company.errors.${errors.siret}`) : ''}>
                    {props => (
                      <input {...props} type="text" inputMode="numeric" maxLength={20} autoComplete="off"
                        placeholder={t('onboarding.company.siretPlaceholder')} value={draft.siret}
                        onChange={event => update({ siret: event.target.value })} />
                    )}
                  </Field>
                </div>
              </section>
            )}

            {draft.step === 'chantier' && (
              <section aria-labelledby="onboarding-chantier-title" className="mx-auto max-w-2xl">
                <h1 id="onboarding-chantier-title" className="text-2xl font-black tracking-tight text-slate-900">{t('onboarding.chantier.title')}</h1>
                <p className="mt-2 text-sm text-slate-600">
                  {t('onboarding.chantier.subtitle')}
                  {draft.path === 'company' && companyName ? ` ${t('onboarding.chantier.companyHint', { company: companyName })}` : ''}
                </p>
                <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  {project || chantierEdited ? (
                    <ChantierIdentityFields
                      t={t}
                      values={chantier}
                      errors={errors}
                      autoFocus
                      onChange={values => { setChantierEdited(true); update({ chantier: values }); }}
                    />
                  ) : (
                    <div className="space-y-4" aria-busy="true">
                      <Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-full" /><Skeleton className="h-28 w-full" />
                    </div>
                  )}
                </div>
              </section>
            )}

            {draft.step === 'plan' && (
              <section aria-labelledby="onboarding-plan-title" className="mx-auto max-w-2xl">
                <h1 id="onboarding-plan-title" className="text-2xl font-black tracking-tight text-slate-900">{t('onboarding.plan.title')}</h1>
                <p className="mt-2 text-sm text-slate-600">{t('onboarding.plan.subtitle')}</p>
                <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div role="radiogroup" aria-label={t('billing.subscription.chooseTitle')} className="mx-auto mb-5 flex w-fit rounded-xl bg-slate-100 p-1">
                    {BILLING_INTERVALS.map(value => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={draft.interval === value}
                        onClick={() => update({ interval: value })}
                        className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${draft.interval === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                      >
                        {t(value === 'year' ? 'billing.subscription.yearly' : 'billing.subscription.monthly')}
                      </button>
                    ))}
                  </div>
                  <div className="grid gap-3 pt-1 sm:grid-cols-2">
                    {['essentiel', 'pro'].map(id => (
                      <PlanOption
                        key={id}
                        t={t}
                        plan={id}
                        interval={draft.interval}
                        offers={offers}
                        locale={locale}
                        selected={plan === id}
                        recommended={DEFAULT_PLAN_BY_PATH[draft.path] === id}
                        onSelect={() => update({ plan: id })}
                      />
                    ))}
                  </div>
                  {!offers.loading && !canPay && (
                    <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600 ring-1 ring-slate-200">{t('onboarding.plan.unavailable')}</p>
                  )}
                  <div className="mt-5 space-y-3 border-t border-slate-100 pt-5">
                    {canPay && (
                      <button type="button" onClick={() => submit(true)} disabled={Boolean(busy)} className={`${primaryButton} w-full`}>
                        {busy === 'pay' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CreditCard className="h-4 w-4" aria-hidden="true" />}
                        {busy === 'pay' ? t('billing.subscription.redirecting') : t('onboarding.plan.pay', { plan: t(`billing.plans.${plan}.name`) })}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => submit(false)}
                      disabled={Boolean(busy)}
                      className={`${canPay ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50' : 'bg-indigo-600 text-white hover:bg-indigo-700'} inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/25 disabled:opacity-60`}
                    >
                      {busy === 'skip' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      {t('onboarding.plan.skip')}
                    </button>
                    <p className="text-center text-[11px] text-slate-500">{t('onboarding.plan.skipHint')}</p>
                  </div>
                </div>
                <p className="mt-4 flex items-start justify-center gap-1.5 text-center text-[11px] text-slate-500">
                  <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  {t('billing.subscription.secure')}
                </p>
              </section>
            )}

            {error && <p role="alert" className="mx-auto mt-5 max-w-2xl rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 ring-1 ring-red-200">{error}</p>}

            <div className={`mx-auto mt-6 flex items-center justify-between gap-3 ${draft.step === 'path' ? 'max-w-5xl' : 'max-w-2xl'}`}>
              {stepIndex > 0 ? (
                <button type="button" onClick={() => goTo(steps[stepIndex - 1])} disabled={Boolean(busy)} className={ghostButton}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {t('onboarding.back')}
                </button>
              ) : <span />}
              {draft.step !== 'plan' && (
                <button type="button" onClick={next} className={primaryButton}>
                  {t('onboarding.next')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
