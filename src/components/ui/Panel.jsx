// Panneau d'une page à cartes (Entreprise, Projet) : titre, précision, action à droite, puis contenu.
export default function Panel({ id, icon: Icon, title, description = '', action = null, className = '', children }) {
  return (
    <section aria-labelledby={id} className={`app-panel min-w-0 p-3.5 md:p-4 ${className}`}>
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={id} className="flex items-center gap-2 text-[15px] font-bold leading-tight text-slate-950">
            {Icon && <Icon className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />} {title}
          </h3>
          {description && <p className="mt-0.5 text-[13px] text-slate-600">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
