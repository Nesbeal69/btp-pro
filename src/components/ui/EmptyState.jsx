// État vide d'une liste : ce qu'il en est, puis quoi faire. Pas d'illustration.
export default function EmptyState({ title, description, action = null }) {
  return (
    <div className="app-panel px-4 py-10 text-center">
      <p className="text-sm font-semibold text-slate-950">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-md text-[13px] leading-5 text-slate-600">{description}</p>}
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  );
}
