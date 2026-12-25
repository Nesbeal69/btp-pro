import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { FOCUS } from './focus';

// placement 'side' : panneau latéral (bas d'écran sur mobile) ; 'center' : fenêtre centrée.
const PLACEMENTS = {
  side: {
    overlay: 'items-end justify-center md:items-stretch md:justify-end',
    panel: 'max-h-[92dvh] w-full rounded-t-xl md:max-h-none md:h-full md:max-w-md md:rounded-none md:border-l md:border-slate-200',
  },
  center: {
    overlay: 'items-end justify-center md:items-center md:p-6',
    panel: 'max-h-[92dvh] w-full rounded-t-xl md:max-h-[85dvh] md:max-w-lg md:rounded-xl',
  },
  // Grande fenêtre centrée (listes à gérer) ; sur mobile, panneau en bas d'écran. Le contenu défile dedans.
  large: {
    overlay: 'items-end justify-center md:items-center md:p-6',
    panel: 'max-h-[92dvh] w-full rounded-t-xl md:max-h-[88dvh] md:max-w-4xl md:rounded-xl',
  },
  // Fiche à lire, avec plusieurs actions en bas sur une seule ligne.
  detail: {
    overlay: 'items-end justify-center md:items-center md:p-6',
    panel: 'max-h-[92dvh] w-full rounded-t-xl md:max-h-[90dvh] md:max-w-2xl md:rounded-xl',
  },
  // Fenêtre centrée plus large et plus haute sur PC (formulaires) : moins de défilement.
  wide: {
    overlay: 'items-end justify-center md:items-center md:p-6',
    panel: 'max-h-[92dvh] w-full rounded-t-xl md:max-h-[90dvh] md:max-w-xl md:rounded-xl',
  },
};

// Fenêtres ouvertes, de la plus ancienne à la plus récente : Échap ne ferme que celle du dessus.
const openSheets = [];

// `headerExtra` : zone sous le titre (étapes, choix d'un mode).
export function Sheet({
  title, subtitle, onClose, closeLabel, children, footer, placement = 'side', icon: Icon, headerExtra,
  lightBackdrop = false,
}) {
  const layout = PLACEMENTS[placement] || PLACEMENTS.side;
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
      className={`-mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 md:h-9 md:w-9 ${FOCUS}`}
      aria-label={closeLabel}
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  );

  return (
    <div
      className={`fixed inset-0 z-50 flex ${lightBackdrop ? 'bg-slate-900/25' : 'bg-slate-900/45'} ${layout.overlay}`}
      onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex flex-col overflow-hidden bg-white shadow-xl outline-none ${layout.panel}`}
      >
        <div className="shrink-0 border-b border-slate-200 px-4 py-3 md:px-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5 pt-1">
              {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />}
              <div className="min-w-0">
                <h3 id={titleId} className="text-base font-bold leading-tight text-slate-950">{title}</h3>
                {subtitle && <p className="mt-0.5 text-[13px] leading-snug text-slate-600">{subtitle}</p>}
              </div>
            </div>
            {closeButton}
          </div>
          {headerExtra && <div className="mt-3">{headerExtra}</div>}
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5">{children}</div>
        {footer && (
          <div className="border-t border-slate-200 bg-slate-50 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
