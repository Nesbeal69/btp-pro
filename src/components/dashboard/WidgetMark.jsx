import { WIDGET_ICONS } from './widgetStyle';

// Icône devant le titre d'un widget (décorative).
export default function WidgetMark({ id }) {
  const Icon = WIDGET_ICONS[id];
  return <Icon aria-hidden="true" data-widget-mark={id} className="h-4 w-4 shrink-0 text-slate-500" />;
}
