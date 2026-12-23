import { WIDGET_STYLES } from './widgetStyle';

// Liseré de couleur devant le titre d'un widget (décoratif).
export default function WidgetMark({ id }) {
  return <span aria-hidden="true" data-widget-mark={id} className={`inline-block h-4 w-1 shrink-0 rounded-full ${WIDGET_STYLES[id].mark}`} />;
}
