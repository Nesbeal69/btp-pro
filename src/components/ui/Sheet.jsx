import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

// placement 'side' : panneau latéral (bas d'écran sur mobile) ; 'center' : petite fenêtre centrée.
const PLACEMENTS = {
  side: {
    overlay: 'items-end justify-center md:items-stretch md:justify-end',
    panel: 'max-h-[92vh] w-full rounded-t-3xl md:max-h-none md:h-full md:max-w-md md:rounded-none md:rounded-l-3xl',
  },
  center: {
    overlay: 'items-end justify-center md:items-center md:p-6',
    panel: 'max-h-[92vh] w-full rounded-t-3xl md:max-h-[85vh] md:max-w-lg md:rounded-3xl',
  },
};

// Fenêtres ouvertes, de la plus ancienne à la plus récente : Échap ne ferme que celle du dessus.
const openSheets = [];

export function Sheet({ title, subtitle, onClose, closeLabel, children, footer, placement = 'side' }) {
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

  return (
    <div
      className={`fixed inset-0 z-50 flex bg-slate-900/50 backdrop-blur-xs ${layout.overlay}`}
      onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex flex-col overflow-hidden bg-white shadow-2xl outline-none ${layout.panel}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h3 id={titleId} className="text-base font-black text-slate-900">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
            aria-label={closeLabel}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t border-slate-100 bg-slate-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}
