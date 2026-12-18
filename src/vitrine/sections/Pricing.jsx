// Tarifs : les 2 formules (limites de src/utils/billingPlans.js). Aucun montant en dur : les tarifs
// facturés viennent de Stripe et sont affichés dans l'espace (modale Abonnement).
import { Check } from 'lucide-react';
import { CtaArrow, SectionHeading } from './ui';
import { buttonPrimary, container, stagger } from './theme';

const PLANS = [
  { id: 'essentiel', featured: false },
  { id: 'pro', featured: true },
];

export default function Pricing({ t, onCreate }) {
  return (
    <section id="tarifs" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className={container}>
        <SectionHeading eyebrow={t('landing.pricingEyebrow')} title={t('landing.pricingTitle')} text={t('landing.pricingText')} centered />

        <div className="mx-auto mt-10 grid max-w-4xl gap-5 md:grid-cols-2">
          {PLANS.map(({ id, featured }, index) => (
            <div key={id} data-reveal style={stagger(index)}>
              <article className={`vitrine-lift flex h-full flex-col rounded-3xl border p-7 ${featured ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-900'}`}>
                <p className={`text-[11px] font-black uppercase tracking-[0.16em] ${featured ? 'text-steel-soft' : 'text-steel'}`}>{t(`landing.${id}Eyebrow`)}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-2xl font-black">{t(`billing.plans.${id}.name`)}</h3>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${featured ? 'bg-white/15 text-white' : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'}`}>
                    {t(`landing.${id}Badge`)}
                  </span>
                </div>
                <p className={`mt-2 text-sm leading-6 ${featured ? 'text-blue-100' : 'text-slate-600'}`}>{t(`landing.${id}Description`)}</p>
                <ul className="mt-6 flex-1 space-y-3">
                  {[1, 2, 3, 4].map(item => (
                    <li key={item} className={`flex gap-2 text-sm font-semibold leading-5 ${featured ? 'text-white' : 'text-slate-700'}`}>
                      <Check size={16} className={`mt-0.5 shrink-0 ${featured ? 'text-steel-soft' : 'text-steel'}`} aria-hidden="true" /> {t(`landing.${id}Item${item}`)}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={onCreate}
                  className={featured
                    ? 'group mt-8 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-black text-brand transition-colors hover:bg-steel-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40'
                    : `${buttonPrimary} mt-8`}
                >
                  {t('landing.planAction')} <CtaArrow />
                </button>
              </article>
            </div>
          ))}
        </div>
        <p data-reveal className="mx-auto mt-6 max-w-3xl text-center text-sm leading-6 text-slate-600">{t('landing.offersTools')}</p>
        <p data-reveal className="mx-auto mt-2 max-w-3xl text-center text-xs text-slate-500">{t('landing.pricingNote')}</p>
      </div>
    </section>
  );
}
