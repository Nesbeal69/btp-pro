// Constantes et utilitaires partagés par les sections de la vitrine (pas de composant ici).
import { useEffect, useRef } from 'react';

export const CONTACT_EMAIL = 'contact@batirpluspro.com';

// Ancres des sections (navbar, pied de page). Garder les mêmes id dans les sections.
export const ANCHORS = Object.freeze({
  home: '#accueil',
  features: '#fonctionnalites',
  field: '#terrain',
  pricing: '#tarifs',
  security: '#securite',
});

export const container = 'mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8';

const focusRing = 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-steel/30';
export const buttonPrimary = `group inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-brand/20 transition-colors duration-200 hover:bg-brand-hover ${focusRing}`;
export const buttonSecondary = `group inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-800 transition-colors duration-200 hover:border-steel/40 hover:bg-steel-soft/40 ${focusRing}`;

// Délai d'apparition en cascade pour les cartes d'une même grille (lu par index.css).
export const stagger = index => ({ '--reveal-delay': `${index * 80}ms` });

// Apparition douce des éléments [data-reveal] au scroll (désactivée si « mouvement réduit », voir index.css).
export function useReveal() {
  const rootRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined' || !('IntersectionObserver' in window)) return undefined;

    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

    root.querySelectorAll('[data-reveal]').forEach(element => observer.observe(element));
    root.classList.add('vitrine-reveal-ready');

    return () => observer.disconnect();
  }, []);

  return rootRef;
}
