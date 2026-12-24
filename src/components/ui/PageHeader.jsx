// En-tête d'écran : titre, une phrase, puis les actions à droite (l'action principale en dernier).
// Le chemin (chantier / module) est dans la barre du haut : il n'est pas répété ici.
export default function PageHeader({ title, description, actions = null }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h2 className="text-xl font-bold leading-tight text-slate-950 md:text-[22px]">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] leading-5 text-slate-600 md:text-sm">{description}</p>}
      </div>
      {actions && <div className="flex w-full flex-wrap gap-2 *:flex-1 sm:w-auto sm:*:flex-none">{actions}</div>}
    </div>
  );
}
