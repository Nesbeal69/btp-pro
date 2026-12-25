// Valeur en lecture seule dans une liste de définitions (<dl>). `empty` : texte affiché quand la valeur manque.
export function InfoValue({ label, value, empty, wrap = false }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-600">{label}</dt>
      <dd className={`text-sm ${wrap ? 'whitespace-pre-line break-words' : 'truncate'} ${value ? 'font-semibold text-slate-950' : 'text-slate-500'}`}>{value || empty}</dd>
    </div>
  );
}

// Logo de l'entreprise, sinon ses initiales.
export function Logo({ logo, initials, size = 'h-14 w-14' }) {
  return logo
    ? <img src={logo} alt="" className={`${size} shrink-0 rounded-lg border border-slate-200 bg-white object-contain`} />
    : <span className={`${size} flex shrink-0 items-center justify-center rounded-lg bg-slate-900 text-base font-bold text-white`} aria-hidden="true">{initials}</span>;
}
