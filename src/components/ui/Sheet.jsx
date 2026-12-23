import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

// placement 'side' : panneau latéral (bas d'écran sur mobile) ; 'center' : fenêtre centrée.
const PLACEMENTS = {
  side: {
    overlay: 'items-end justify-center md:items-stretch md:justify-end',
    panel: 'max-h-[92vh] w-full rounded-t-3xl md:max-h-none md:h-full md:max-w-md md:rounded-none md:rounded-l-3xl',
  },
  center: {
    overlay: 'items-end justify-center md:items-center md:p-6',
    panel: 'max-h-[92vh] w-full rounded-t-3xl md:max-h-[85vh] md:max-w-lg md:rounded-3xl',
  },
  // Grande fenêtre centrée (listes à gérer) ; sur mobile, panneau en bas d'écran. Le contenu défile dedans.
  large: {
    overlay: 'items-end justify-center md:items-center md:p-6',
    panel: 'max-h-[92dvh] w-full rounded-t-3xl md:max-h-[88dvh] md:max-w-4xl md:rounded-3xl',
  },
  // Fenêtre centrée plus large et plus haute sur PC (formulaires) : moins de défilement.
  wide: {
    overlay: 'items-end justify-center md:items-center md:p-6',
    panel: 'max-h-[92vh] w-full rounded-t-3xl md:max-h-[90vh] md:max-w-xl md:rounded-3xl',
  },
};

// Fenêtres ouvertes, de la plus ancienne à la plus récente : Échap ne ferme que celle du dessus.
const openSheets = [];

// tone 'brand' : en-tête au dégradé du tableau de bord (bleu nuit / indigo), icône dans un badge
// translucide, zone `headerExtra` sous le titre (étapes…) et pied de fenêtre légèrement teinté.
export function Sheet({
  title, subtitle, onClose, closeLabel, children, footer, placement = 'side', tone = 'default', icon: Icon, headerExtra,
  lightBackdrop = false,
}) {
  const layout = PLACEMENTS[placement] || PLACEMENTS.side;
  const brand = tone === 'brand';
  const titleId = useId();
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const previousFocus = document.activeElement;
    const token = {};
    openSheets.push(token);
    panelRef.current?.focus();
    const onKeyDown = event => {
      if (event.key === 'Escape' && openSheets[openSheets.length - 1] === token) onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      openSheets.splice(openSheets.indexOf(token), 1);
      document.removeEventListener('keydown', onKeyDown);
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    };
  }, []);

  const closeButton = (
    <button
      type="button"
      onClick={onClose}
      className={brand
        ? 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/60'
        : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200'}
      aria-label={closeLabel}
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  );

  return (
    <div
      className={`fixed inset-0 z-50 flex ${lightBackdrop ? 'bg-slate-900/25' : 'bg-slate-900/50 backdrop-blur-xs'} ${layout.overlay}`}
      onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex flex-col overflow-hidden bg-white shadow-2xl outline-none ${brand ? 'ring-1 ring-slate-900/10' : ''} ${layout.panel}`}
      >
        {brand ? (
          <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 px-5 pb-4 pt-5 text-white">
            <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-indigo-400/20 blur-2xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 left-10 h-32 w-32 rounded-full bg-emerald-400/10 blur-2xl" />
            <div className="relative flex items-start gap-3">
              {Icon && (
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-inset ring-white/20">
                  <Icon className="h-5 w-5 text-white" aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0 flex-1 pt-0.5">
                <h3 id={titleId} className="text-lg font-black leading-tight tracking-tight text-white">{title}</h3>
                {subtitle && <p className="mt-1 text-xs leading-snug text-blue-100/80">{subtitle}</p>}
              </div>
              {closeButton}
            </div>
            {headerExtra && <div className="relative mt-4">{headerExtra}</div>}
          </div>
        ) : (
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="flex min-w-0 items-start gap-3">
              {Icon && <Icon className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />}
              <div className="min-w-0">
                <h3 id={titleId} className="text-base font-black text-slate-900">{title}</h3>
                {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
              </div>
            </div>
            {closeButton}
          </div>
        )}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className={brand
            ? 'border-t border-slate-200 bg-slate-50/80 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3'
            : 'border-t border-slate-100 bg-slate-50 px-5 py-3'}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
