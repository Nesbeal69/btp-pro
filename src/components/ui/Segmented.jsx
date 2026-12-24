import { FOCUS } from './focus';

// Choix exclusif entre deux ou trois affichages. options : { id, text, Icon }.
export default function Segmented({ label, options, value, onChange, className = '' }) {
  return (
    <div role="group" aria-label={label} className={`app-field flex overflow-hidden ${className}`}>
      {options.map(({ id, text, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap border-l border-slate-300 px-3 text-[13px] font-semibold transition-colors first:border-l-0 focus-visible:-outline-offset-2! ${FOCUS} ${value === id ? 'bg-slate-200 text-slate-950' : 'bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-950'}`}
        >
          {Icon && <Icon className="h-4 w-4" aria-hidden="true" />} {text}
        </button>
      ))}
    </div>
  );
}
