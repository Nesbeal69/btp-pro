import { Search } from 'lucide-react';
import { FOCUS } from './focus';

export default function SearchField({ value, onChange, label, className = 'flex-[1_1_12rem]' }) {
  return (
    <label className={`relative min-w-0 ${className}`}>
      <span className="sr-only">{label}</span>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={label}
        className={`app-field w-full pl-8 pr-2.5 text-base placeholder:text-slate-500 md:text-[13px] ${FOCUS}`}
      />
    </label>
  );
}
