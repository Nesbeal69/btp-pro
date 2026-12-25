import { ChevronDown, Copy, FileText, Pencil, Trash2 } from 'lucide-react';
import { taskColorStyle } from '../utils/planColors';
import { DANGER_BUTTON, FOCUS, SECONDARY_BUTTON } from './ui/focus';
import { NO_TEAM_TONE } from './workers/workerStyle';

function Lot({ task }) {
  if (!task.place && !task.category) return <span className="text-slate-500">—</span>;
  return (
    <>
      {task.place && <span className="block font-semibold text-slate-950 [overflow-wrap:anywhere]">{task.place}</span>}
      {task.category && (
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-700">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${taskColorStyle(task).swatch}`} aria-hidden="true" />
          <span className="truncate" title={task.category}>{task.category}</span>
        </span>
      )}
    </>
  );
}

function Instruction({ t, task, clamp = false }) {
  const title = task.work || (task.place ? '' : t('planning.untitled'));
  return (
    <>
      {title && <span className="block font-semibold text-slate-950 [overflow-wrap:anywhere]">{title}</span>}
      {task.description && (
        <span className={`whitespace-pre-line text-slate-600 [overflow-wrap:anywhere] ${clamp ? 'line-clamp-3' : 'block'}`} title={clamp ? task.description : undefined}>{task.description}</span>
      )}
      {!title && !task.description && <span className="text-slate-500">—</span>}
    </>
  );
}

function Team({ t, row, teamNames, teamTones }) {
  const team = teamNames.get(row.teamId);
  const people = row.people || t('planning.team');
  return (
    <>
      <span className="line-clamp-2 font-medium text-slate-950" title={people}>{people}</span>
      {team && (
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600">
          <span className={`h-2 w-2 shrink-0 rounded-full ${teamTones.get(row.teamId) || NO_TEAM_TONE}`} aria-hidden="true" />
          <span className="truncate">{team}</span>
        </span>
      )}
    </>
  );
}

function Files({ t, files, onOpen, touch = false }) {
  return (
    <ul className={touch ? 'space-y-1' : ''}>
      {files.map((file, index) => {
        const name = file.name || t('planning.pdfDocument');
        return (
          <li key={index}>
            <button type="button" onClick={() => onOpen(file)} title={`${t('planning.openPdf')} : ${name}`} className={`flex w-full min-w-0 items-center gap-1.5 rounded text-left font-medium text-blue-700 underline-offset-2 hover:underline ${FOCUS} ${touch ? 'min-h-11 text-sm' : 'min-h-7 pointer-coarse:min-h-11'}`}>
              <FileText className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <span className="truncate">{name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// Tableau des feuilles de route : une ligne par tâche, les feuilles séparées par un trait plus fort.
// Il lit les lignes de src/utils/dispatchRows.js, jamais la feuille elle-même.
// Sous la largeur d'un tableau (téléphone), chaque feuille devient un volet qui s'ouvre ; aucun défilement horizontal.
// - `canManage(row)` : droits réels, calculés par App.jsx ; `onDuplicate` absent si le rôle ne crée pas de feuille ;
// - `projectNames` (code → nom) : ajoute la colonne « Chantier », pour une future vue multi-chantiers.
export default function PlanningTable({
  t, locale, rows, today, slotLabel, teamNames = new Map(), teamTones = new Map(), projectNames = null,
  canManage, onOpenPdf, onEdit, onDuplicate = null, onDelete,
}) {
  const managed = rows.some(canManage);
  const day = date => (date ? new Date(`${date}T12:00:00`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }) : '—');
  const timeOf = task => task.time || slotLabel(task.slotType);
  const actions = row => [
    { id: 'edit', Icon: Pencil, text: t('common.edit'), label: t('planning.editRoute'), run: () => onEdit(row.source) },
    onDuplicate && { id: 'duplicate', Icon: Copy, text: t('planning.duplicate.action'), label: t('planning.duplicate.title'), run: () => onDuplicate(row.source) },
    { id: 'delete', Icon: Trash2, text: t('common.delete'), label: t('planning.deleteCard'), run: () => onDelete(row.source), danger: true },
  ].filter(Boolean);

  return (
    <div className="@container">
      <div className="app-panel hidden overflow-hidden @3xl:block">
        <table className="app-table table-fixed">
          <caption className="sr-only">{t('planning.title')}</caption>
          <colgroup>
            <col className="w-32" />
            {projectNames && <col className="w-36" />}
            <col className="w-[19%]" />
            <col className="w-[19%]" />
            <col />
            <col className="w-[14%]" />
            {managed && <col className="w-28 pointer-coarse:w-38" />}
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{t('planning.table.slot')}</th>
              {projectNames && <th scope="col">{t('planning.table.project')}</th>}
              <th scope="col">{t('planning.table.team')}</th>
              <th scope="col">{t('planning.table.lot')}</th>
              <th scope="col">{t('planning.table.instruction')}</th>
              <th scope="col">PDF</th>
              {managed && <th scope="col" className="text-right!">{t('planning.table.actions')}</th>}
            </tr>
          </thead>
          {rows.map((row, rowIndex) => {
            const isToday = row.date === today;
            const newDay = row.date !== rows[rowIndex - 1]?.date;
            const span = row.tasks.length;
            return (
              <tbody key={row.key} data-plan-row={row.key} className={`transition-colors hover:bg-slate-50 ${rowIndex === 0 ? '' : newDay ? 'border-t-2 border-slate-300' : 'border-t border-slate-200'}`}>
                {row.tasks.map((task, index) => (
                  <tr key={index} className={index ? 'border-t border-slate-100' : ''}>
                    <td className={isToday ? 'shadow-[inset_3px_0_0_var(--color-blue-600)]' : ''}>
                      {index === 0 && (
                        <span className={newDay ? `block whitespace-nowrap text-xs first-letter:uppercase ${isToday ? 'font-bold text-blue-700' : 'text-slate-600'}` : 'sr-only'}>
                          {isToday ? `${t('planning.matrix.today')}, ${day(row.date)}` : day(row.date)}
                        </span>
                      )}
                      <span className="block font-semibold text-slate-950">{timeOf(task)}</span>
                      {task.time && task.slotType && <span className="block text-xs text-slate-600">{slotLabel(task.slotType)}</span>}
                    </td>
                    {index === 0 && projectNames && <td rowSpan={span}>{projectNames.get(row.projectCode) || row.projectCode}</td>}
                    {index === 0 && <td rowSpan={span}><Team t={t} row={row} teamNames={teamNames} teamTones={teamTones} /></td>}
                    <td><Lot task={task} /></td>
                    <td><Instruction t={t} task={task} clamp /></td>
                    {index === 0 && <td rowSpan={span}>{row.files.length ? <Files t={t} files={row.files} onOpen={onOpenPdf} /> : <span className="text-slate-500">—</span>}</td>}
                    {index === 0 && managed && (
                      <td rowSpan={span} className="px-1.5!">
                        {canManage(row) && (
                          <span className="flex justify-end">
                            {actions(row).map(({ id, Icon, label, run, danger }) => (
                              <button key={id} type="button" onClick={run} title={label} aria-label={label} className={`app-icon transition-colors ${FOCUS} ${danger ? 'text-red-700!' : ''}`}>
                                <Icon className="h-4 w-4" aria-hidden="true" />
                              </button>
                            ))}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
      </div>

      <ul className="app-panel divide-y divide-slate-200 overflow-hidden @3xl:hidden">
        {rows.map((row, rowIndex) => {
          const isToday = row.date === today;
          return (
            <li key={row.key}>
              {row.date !== rows[rowIndex - 1]?.date && (
                <h3 className={`border-b border-slate-200 px-3 py-1.5 text-xs font-semibold first-letter:uppercase ${isToday ? 'bg-blue-50 text-blue-700' : 'bg-slate-50 text-slate-700'}`}>
                  {isToday ? `${t('planning.matrix.today')}, ${day(row.date)}` : day(row.date)}
                </h3>
              )}
              {/* Le jour même s'ouvre tout seul : la consigne doit se lire sans geste. */}
              <details open={isToday || undefined} className="group">
                <summary className={`flex cursor-pointer list-none items-start gap-3 px-3 py-2.5 focus-visible:-outline-offset-2! [&::-webkit-details-marker]:hidden ${FOCUS}`}>
                  <span className="min-w-0 flex-1 space-y-1">
                    {row.tasks.map((task, index) => (
                      <span key={index} className="block text-sm leading-snug">
                        <span className="font-semibold text-slate-950">{timeOf(task)}</span>
                        <span className="block text-slate-800 [overflow-wrap:anywhere]">{task.title || t('planning.untitled')}</span>
                      </span>
                    ))}
                    <span className="block text-[13px] text-slate-600">
                      {row.people || t('planning.team')}{projectNames && `, ${projectNames.get(row.projectCode) || row.projectCode}`}
                    </span>
                  </span>
                  {row.files.length > 0 && (
                    <span className="flex shrink-0 items-center gap-1 text-xs font-medium tabular-nums text-slate-600">
                      <FileText className="h-4 w-4" aria-hidden="true" />{row.files.length}<span className="sr-only"> PDF</span>
                    </span>
                  )}
                  <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="space-y-3 border-t border-slate-100 bg-slate-50 px-3 py-3 text-sm">
                  {row.tasks.some(task => task.description || task.category) && (
                    <ul className="space-y-2">
                      {row.tasks.filter(task => task.description || task.category).map((task, index) => (
                        <li key={index} className={`border-l-2 pl-2.5 ${task.category ? 'border-slate-400' : 'border-slate-300'}`}>
                          <Lot task={{ ...task, place: task.place || (task.category ? '' : task.title) }} />
                          {task.description && <p className="whitespace-pre-line text-slate-700 [overflow-wrap:anywhere]">{task.description}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {row.files.length ? <Files t={t} files={row.files} onOpen={onOpenPdf} touch /> : <p className="text-[13px] text-slate-600">{t('planning.noDocument')}</p>}
                  {canManage(row) && (
                    <div className="flex flex-wrap gap-2 *:flex-1">
                      {actions(row).map(({ id, Icon, text, label, run, danger }) => (
                        <button key={id} type="button" onClick={run} title={label} className={`${danger ? DANGER_BUTTON : SECONDARY_BUTTON} px-2.5!`}>
                          <Icon className="h-4 w-4" aria-hidden="true" /> {text}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
