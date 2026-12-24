import { ArrowUpRight } from 'lucide-react';
import { FOCUS } from '../ui/focus';
import WidgetMark from './WidgetMark';
import { PANEL_TITLE } from './widgetStyle';

// Titre d'une carte de l'accueil. Avec `onOpen`, il ouvre l'onglet et sa zone cliquable couvre toute la carte
// (`app-panel app-panel-action`) ; les autres boutons de la carte passent au-dessus avec `relative z-1`.
export default function PanelTitle({ id, mark = null, onOpen = null, children }) {
  return (
    <h2 id={id} className={PANEL_TITLE}>
      {mark && <WidgetMark id={mark} />}
      {onOpen ? (
        <button type="button" data-panel-open onClick={onOpen} className={`inline-flex min-w-0 items-center gap-1.5 rounded-sm text-left after:absolute after:inset-0 ${FOCUS}`}>
          <span className="min-w-0">{children}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        </button>
      ) : children}
    </h2>
  );
}
