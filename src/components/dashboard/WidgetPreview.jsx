import { dashboardWidget } from '../../utils/dashboardLayout';
import { WIDGET_ICONS } from './widgetStyle';

// Teintes neutres : l'aperçu montre la forme de la carte, pas un statut.
const TONE = { mark: 'bg-slate-500', soft: 'bg-slate-300', tile: 'bg-slate-100', icon: 'text-slate-500' };

const line = (width, tone = 'bg-slate-200') => <span className={`block h-1 rounded-full ${width} ${tone}`} />;
const rows = (marker, widths) => widths.map(width => (
  <span key={width} className="flex items-center gap-1">{marker}{line(width)}</span>
));

// Silhouettes des cartes réelles : ni donnée, ni photo, ni image à télécharger.
const SKETCHES = {
  reclamationsOpen: ({ Icon, icon, mark }) => (
    <span className="flex items-center gap-2">
      <span className="flex flex-col items-center gap-1.5">
        <span className={`flex h-5 w-5 items-center justify-center ${icon}`}><Icon className="h-3 w-3" /></span>
        <span className="block h-2 w-4 rounded-xs bg-slate-800" />
      </span>
      <span className="flex flex-col gap-1.5 border-l border-slate-200 pl-2">
        {rows(<span className={`h-1.5 w-2.5 shrink-0 rounded-xs ${mark}`} />, ['w-7', 'w-5', 'w-6'])}
      </span>
    </span>
  ),
  hoursWeek: ({ mark, soft }) => (
    <span className="flex h-full items-end gap-1">
      {['h-3/5', 'h-4/5', 'h-full', 'h-2/3'].map((height, index) => (
        <span key={height} className={`flex-1 rounded-t-xs ${height} ${index === 2 ? mark : soft}`} />
      ))}
    </span>
  ),
  fieldTeam: ({ soft }) => rows(<span className={`h-2.5 w-2.5 shrink-0 rounded-full ${soft}`} />, ['w-6', 'w-4', 'w-5']),
  today: ({ mark }) => rows(<span className={`h-2.5 w-2.5 shrink-0 rounded-xs ${mark}`} />, ['w-14', 'w-10', 'w-12']),
  activity: ({ mark }) => rows(<span className={`h-1.5 w-1.5 shrink-0 rounded-full ${mark}`} />, ['w-7', 'w-5', 'w-6']),
  planning: ({ mark, soft, tile }) => (
    <>
      <span className={`flex flex-col gap-1 rounded-sm p-1 ${tile}`}>{line('w-4', soft)}{line('w-full')}</span>
      <span className={`block h-2 rounded-xs ${mark}`} />
    </>
  ),
};
const kpiSketch = ({ Icon, icon }) => (
  <>
    <span className={`flex h-5 w-5 items-center justify-center ${icon}`}><Icon className="h-3 w-3" /></span>
    {line('w-8', 'bg-slate-400')}
    <span className="block h-2 w-4 rounded-xs bg-slate-800" />
  </>
);

// Aperçu au format du widget : 2×1 deux fois plus large que 1×1.
export default function WidgetPreview({ id }) {
  const { wide } = dashboardWidget(id);
  return (
    <span aria-hidden="true" className="flex w-24 shrink-0 justify-center">
      <span className={`flex h-14 flex-col justify-center gap-1.5 overflow-hidden rounded-lg border p-2 border-slate-200 bg-white ${wide ? 'w-24' : 'w-14'}`}>
        {(SKETCHES[id] || kpiSketch)({ ...TONE, Icon: WIDGET_ICONS[id] })}
      </span>
    </span>
  );
}
