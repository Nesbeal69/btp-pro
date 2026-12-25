import { ArrowDown, ArrowUp } from 'lucide-react';

// Monter (-1) ou descendre (1) un widget. aria-disabled plutôt que disabled : le focus clavier reste
// sur le bouton en bout de liste.
export default function MoveButton({ t, name, direction, blocked, onMove }) {
  const Icon = direction < 0 ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => { if (!blocked) onMove(); }}
      aria-disabled={blocked}
      aria-label={t(direction < 0 ? 'dashboard.customize.moveUp' : 'dashboard.customize.moveDown', { name })}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${blocked ? 'cursor-default text-slate-300' : 'text-slate-600 hover:bg-slate-100 hover:text-blue-700'}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
