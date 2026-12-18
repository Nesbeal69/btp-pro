// Encart contrasté intermédiaire (bleu cassé profond) avec CTA de création d'espace.
import { CtaArrow } from './ui';
import { container } from './theme';

export default function CtaBand({ t, onCreate }) {
  return (
    <section className="bg-white py-16 sm:py-20">
      <div className={container}>
        <div data-reveal className="relative isolate overflow-hidden rounded-3xl bg-brand px-6 py-12 text-center shadow-xl shadow-brand/20 sm:px-12 sm:py-14">
          <div className="absolute -right-24 -top-24 -z-10 h-72 w-72 rounded-full bg-steel/30 blur-3xl" aria-hidden="true" />
          <div className="absolute -bottom-28 -left-20 -z-10 h-72 w-72 rounded-full bg-brand-hover/50 blur-3xl" aria-hidden="true" />
          <h2 className="mx-auto max-w-2xl text-2xl font-black tracking-tight text-white sm:text-3xl">{t('landing.bandTitle')}</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-blue-100 sm:text-base">{t('landing.bandText')}</p>
          <button
            type="button"
            onClick={onCreate}
            className="group mt-7 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-6 py-2.5 text-sm font-black text-brand shadow-md transition-colors hover:bg-steel-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
          >
            {t('landing.bandCta')} <CtaArrow />
          </button>
        </div>
      </div>
    </section>
  );
}
