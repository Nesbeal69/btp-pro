import { FOCUS } from './focus';

// Choix exclusif entre deux ou trois affichages. options : { id, text, Icon }.
// `quiet` : choix actif en bleu clair, pour une bascule d'affichage à côté d'une action pleine.
export default function Segmented({ label, options, value, onChange, quiet = false, className = '' }) {
  return (
    <div role="group" aria-label={label} className={`app-field flex overflow-hidden ${className}`}>
      {options.map(({ id, text, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap border-l border-slate-300 px-3 text-sm font-semibold transition-colors first:border-l-0 focus-visible:-outline-offset-2! ${FOCUS} ${value !== id ? 'bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950' : quiet ? 'bg-blue-100/70 text-blue-600' : 'bg-blue-600 text-white'}`}
        >
          {Icon && <Icon className="h-4 w-4" aria-hidden="true" />} {text}
        </button>
      ))}
    </div>
  );
}
