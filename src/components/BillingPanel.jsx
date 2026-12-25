import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, CreditCard, FileText, Loader2, Lock, Receipt } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import {
  BILLING_INTERVALS, annualSavings, billingErrorKey, findOffer, formatAmount, subscriptionView,
} from '../utils/billingSubscription';

// Essentiel : gratuit, sans abonnement (aucun prix ni bouton). Une formule payante sans tarif Stripe n'est
// pas affichée, sauf Pro (tarif indispensable au paiement en ligne).
const PLANS = Object.freeze([
  { id: 'essentiel', paid: false, scope: ['s1', 's2', 's3', 's4', 's5'] },
  { id: 'equipe', paid: true, scope: ['s1', 's2', 's3', 's4'] },
  { id: 'pro', paid: true, scope: ['s1', 's2', 's3', 's4', 's5'] },
  { id: 'entreprise', paid: true, scope: ['s1', 's2', 's3', 's4'] },
]);

const TONES = {
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  danger: 'bg-red-50 text-red-700 ring-red-600/20',
  warning: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  neutral: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

// Adresse « Sur devis / BDC » (mailto: ou formulaire), hors Stripe ; facultative.
const QUOTE_URL = String(import.meta.env?.VITE_BILLING_QUOTE_URL || '').trim();

// Abonnement Stripe de l'entreprise : formule en cours, portail client, souscription (Checkout) et
// offre « Sur devis / BDC ». Les tarifs affichés sont ceux de Stripe (getBillingOffers).
// `company` : document companies/{companyId} à jour (null si l'entreprise n'existe pas encore).
// `callBilling(name, payload)` : appel d'une Cloud Function ; renvoie `data`.
export default function BillingPanel({ t, locale, language, company, reason = '', highlightPlan = '', welcome = false, callBilling, onClose }) {
  const view = subscriptionView(company);
  const [interval, setBillingInterval] = useState('month');
  const [offers, setOffers] = useState({ loading: true, configured: true, list: [], failed: false });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const callRef = useRef(callBilling);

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

  // Redirection vers une page Stripe (Checkout ou portail) ; le bouton reste occupé jusqu'au départ.
  const redirect = async (key, name, payload) => {
    if (busy) return;
    setBusy(key);
    setError('');
    try {
      const { url } = await callBilling(name, { ...payload, returnOrigin: window.location.origin, language });
      if (!url) throw new Error('Missing Stripe URL');
      window.location.assign(url);
    } catch (callError) {
      console.error(`Stripe (${name}) :`, callError);
      setError(t(billingErrorKey(callError)));
      setBusy('');
    }
  };

  const dateText = date => (date ? date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  // Formule conseillée pas encore en vente : Pro à la place.
  const suggested = highlightPlan && !findOffer(offers.list, highlightPlan, interval) ? 'pro' : highlightPlan;
  const canSubscribe = offers.configured && !offers.failed && !offers.loading;

  return (
    <Sheet
      placement="wide"
      icon={CreditCard}
      title={t('billing.subscription.title')}
      subtitle={t('billing.subscription.subtitle')}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className="flex items-center gap-3">
          <p className="flex min-w-0 flex-1 items-start gap-1.5 text-[11px] leading-snug text-slate-500">
            <Lock className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            {t('billing.subscription.secure')}
          </p>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={onClose}
            className="min-h-11 shrink-0 app-cancel px-3.5 py-2 text-sm font-semibold disabled:opacity-60"
          >
            {t('common.close')}
          </button>
        </div>
      )}
    >
      {welcome && !view?.paid && (
        <p className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs leading-relaxed text-blue-900">{t('billing.subscription.welcome')}</p>
      )}
      {reason && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">{reason}</p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{error}</p>
      )}

      {view && (
        <section className="space-y-3 app-panel p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500">{t('billing.subscription.current')}</p>
              <p className="mt-0.5 text-base font-black text-slate-900">
                {view.plan ? t(`billing.plans.${view.plan}.name`) : '—'}
                {view.interval && (
                  <span className="ml-1.5 text-sm font-semibold text-slate-500">
                    · {t(view.interval === 'year' ? 'billing.subscription.yearly' : 'billing.subscription.monthly')}
                  </span>
                )}
              </p>
              {view.paid && !view.failing && view.periodEnd && (
                <p className="mt-0.5 text-xs text-slate-500">
                  {t(view.cancelAtPeriodEnd ? 'billing.subscription.endsOn' : 'billing.subscription.renewsOn', { date: dateText(view.periodEnd) })}
                </p>
              )}
            </div>
            <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${TONES[view.tone]}`}>
              {t(`billing.subscription.status.${view.status}`)}
            </span>
          </div>

          {view.failing && (
            <p role="alert" className={`rounded-xl px-3 py-2 text-xs font-semibold ${view.graceUntil ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-800'}`}>
              {view.graceUntil
                ? t('billing.subscription.graceHint', { date: dateText(view.graceUntil) })
                : t('billing.subscription.failingHint')}
            </p>
          )}
          {view.status === 'incomplete' && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{t('billing.subscription.pendingHint')}</p>
          )}
          {!view.open && <p className="text-xs text-slate-600">{t('billing.subscription.endedHint')}</p>}

          {company?.stripeCustomerId && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => redirect('portal', 'createPortalSession', {})}
                className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition disabled:opacity-60 ${
                  view.open
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50'
                }`}
              >
                {busy === 'portal'
                  ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  : view.open ? <ArrowUpRight className="h-4 w-4" aria-hidden="true" /> : <Receipt className="h-4 w-4 text-blue-600" aria-hidden="true" />}
                {busy === 'portal' ? t('billing.subscription.redirecting') : t(view.open ? 'billing.subscription.manage' : 'billing.subscription.invoices')}
              </button>
              {view.open && <p className="min-w-0 flex-1 basis-56 text-[11px] leading-snug text-slate-500">{t('billing.subscription.changeHint')}</p>}
            </div>
          )}
        </section>
      )}

      {!view?.open && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900">{t('billing.subscription.chooseTitle')}</h4>
            <div role="radiogroup" aria-label={t('billing.subscription.chooseTitle')} className="inline-flex rounded-xl bg-slate-100 p-1">
              {BILLING_INTERVALS.map(option => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={interval === option}
                  onClick={() => setBillingInterval(option)}
                  className={`min-h-9 rounded-lg px-3 text-xs font-bold transition-colors ${
                    interval === option ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t(option === 'year' ? 'billing.subscription.yearly' : 'billing.subscription.monthly')}
                </button>
              ))}
            </div>
          </div>

          {offers.loading && (
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t('billing.subscription.loadingOffers')}
            </p>
          )}
          {!offers.loading && !offers.configured && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">{t('billing.subscription.notConfigured')}</p>
          )}
          {offers.failed && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">{t('billing.subscription.offersFailed')}</p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {PLANS.filter(plan => !plan.paid || plan.id === 'pro' || findOffer(offers.list, plan.id, interval)).map(plan => {
              const offer = findOffer(offers.list, plan.id, interval);
              const saving = interval === 'year' ? annualSavings(offers.list, plan.id) : null;
              const highlighted = suggested === plan.id;
              const planName = t(`billing.plans.${plan.id}.name`);
              return (
                <article
                  key={plan.id}
                  className={`flex flex-col rounded-2xl border p-4 transition-colors ${
                    highlighted ? 'border-blue-300 bg-blue-50/40 ring-2 ring-blue-500/20' : 'border-slate-200 bg-white'
                  }`}
                >
                  <h5 className="text-sm font-black text-slate-900">{planName}</h5>
                  <p className="mt-1 min-h-8 text-slate-900">
                    {!plan.paid ? (
                      <span className="text-2xl font-black tracking-tight">{t('billing.subscription.free')}</span>
                    ) : offer ? (
                      <>
                        <span className="text-2xl font-black tracking-tight tabular-nums">{formatAmount(offer.amount, offer.currency, locale)}</span>
                        <span className="ml-1 text-xs font-semibold text-slate-500">
                          {t(interval === 'year' ? 'billing.subscription.perYear' : 'billing.subscription.perMonth')}
                        </span>
                      </>
                    ) : <span className="text-sm text-slate-500">—</span>}
                  </p>
                  <p className="min-h-4 text-[11px] font-bold text-emerald-700">
                    {!plan.paid ? '' : saving ? t('billing.subscription.savings', { amount: formatAmount(saving.amount, saving.currency, locale) }) : ''}
                  </p>
                  <ul className="mt-3 flex-1 space-y-1.5">
                    {plan.scope.map(key => (
                      <li key={key} className="flex items-center gap-2 text-xs text-slate-600">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                        {t(`billing.plans.${plan.id}.scope.${key}`)}
                      </li>
                    ))}
                  </ul>
                  {!plan.paid ? (
                    <p className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-50 px-4 py-2 text-center text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                      {t('billing.subscription.freeHint')}
                    </p>
                  ) : (
                  <button
                    type="button"
                    disabled={!canSubscribe || !offer || Boolean(busy)}
                    onClick={() => redirect(plan.id, 'createCheckoutSession', { plan: plan.id, interval })}
                    className={`mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      plan.id === (suggested || 'pro')
                        ? 'app-cta'
                        : 'app-key'
                    }`}
                  >
                    {busy === plan.id && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {busy === plan.id ? t('billing.subscription.redirecting') : t('billing.subscription.choose', { plan: planName })}
                  </button>
                  )}
                </article>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500">{t('billing.plans.allTools')} {t('billing.subscription.vatNote')}</p>
        </section>
      )}

      <section className="flex flex-wrap items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-slate-600 ring-1 ring-inset ring-slate-200">
          <FileText className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <h4 className="text-sm font-bold text-slate-900">{t('billing.subscription.quoteTitle')}</h4>
          <p className="mt-0.5 text-xs leading-snug text-slate-600">{t('billing.subscription.quoteBody')}</p>
          {!QUOTE_URL && <p className="mt-1 text-xs font-semibold text-slate-700">{t('billing.subscription.quoteContact')}</p>}
        </div>
        {QUOTE_URL && (
          <a
            href={QUOTE_URL}
            target={QUOTE_URL.startsWith('mailto:') ? undefined : '_blank'}
            rel="noreferrer"
            className="app-key inline-flex min-h-11 shrink-0 items-center gap-2 px-4 py-2 text-sm font-semibold"
          >
            {t('billing.subscription.quoteCta')}
          </a>
        )}
      </section>
    </Sheet>
  );
}
