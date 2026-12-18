// Composants partagés par les sections de la vitrine : titres de section, flèche des CTA.
import { ArrowRight } from 'lucide-react';

// Flèche des CTA : glisse légèrement au survol du bouton (classe « group » sur le bouton).
export function CtaArrow() {
  return <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />;
}

export function SectionHeading({ eyebrow, title, text, centered = false, light = false, id }) {
  return (
    <div data-reveal className={`max-w-2xl ${centered ? 'mx-auto text-center' : ''}`}>
      {eyebrow && (
        <p className={`inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] ${light ? 'text-steel-soft' : 'text-steel'}`}>
          <span className={`h-px w-6 ${light ? 'bg-steel-soft/60' : 'bg-steel/60'}`} aria-hidden="true" />
          {eyebrow}
        </p>
      )}
      <h2 id={id} className={`mt-3 text-3xl font-black tracking-tight sm:text-4xl ${light ? 'text-white' : 'text-slate-900'}`}>{title}</h2>
      {text && <p className={`mt-4 text-base leading-7 ${light ? 'text-blue-100' : 'text-slate-600'}`}>{text}</p>}
    </div>
  );
}
