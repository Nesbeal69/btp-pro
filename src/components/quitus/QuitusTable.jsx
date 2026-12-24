// Tableau des quitus d'un dossier (ou d'une recherche) et choix des colonnes. Aucune photo n'est téléchargée ici.
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CANCEL_BUTTON, FOCUS, PRIMARY_BUTTON } from '../ui/focus';
import { Sheet } from '../ui/Sheet';
import { StatusBadge } from './QuitusFill';
import { canDeleteQuitus, columnAnswer, isColumnShown, PLACE_FIELDS, shortId, toggleColumn, toMillis } from './quitusModel';

const LABELS = { title: 'quitus.titleLabel', signerName: 'quitus.sign.name', status: 'quitus.statusLabel' };
const columnLabel = (column, t) => column.label
  || t(LABELS[column.key] || (PLACE_FIELDS.includes(column.key) ? `quitus.place.${column.key}` : `quitus.columns.${column.key}`));

const dateTime = (value, locale) => (toMillis(value) ? new Date(toMillis(value)).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : '');

function cellText(column, quitus, { t, locale, folderName }) {
  if (column.key === 'folder') return folderName(quitus);
  if (column.key === 'createdBy') return quitus.createdByName;
  if (column.key === 'createdAt' || column.key === 'signedAt') return dateTime(quitus[column.key], locale);
  if (PLACE_FIELDS.includes(column.key)) return quitus.place?.[column.key];
  if (!column.key.startsWith('f:')) return quitus[column.key];
  const found = columnAnswer(quitus, column);
  if (!found) return '';
  const { item, answer } = found;
  if (item.type === 'photo') return answer?.length ? String(answer.length) : '';
  if (item.type === 'check') return t(answer ? 'quitus.checked' : 'quitus.unchecked');
  if (item.type === 'signature') return answer ? t('quitus.status.signed') : '';
  if (item.type === 'datetime') return dateTime(answer, locale);
  return answer === undefined ? '' : String(answer);
}

export function QuitusTable({ t, locale, caption, items, columns, context, folderName, onOpen, onDelete }) {
  const deletable = items.some(item => canDeleteQuitus(item, context));
  return (
    <div className="app-panel overflow-x-auto" data-quitus-table>
      <table className="app-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map(column => <th key={column.key} scope="col" data-quitus-column={column.key}><span className="block max-w-56 truncate" title={columnLabel(column, t)}>{columnLabel(column, t)}</span></th>)}
            {deletable && <th scope="col"><span className="sr-only">{t('quitus.columns.actions')}</span></th>}
          </tr>
        </thead>
        <tbody>
          {items.map(item => (
            <tr key={item.id} data-quitus-row={item.id} onClick={() => onOpen(item)} className="cursor-pointer">
              {columns.map(column => {
                if (column.key === 'id') {
                  return (
                    <td key="id">
                      <button type="button" title={item.id} aria-label={t('quitus.columns.open', { id: shortId(item.id) })} onClick={event => { event.stopPropagation(); onOpen(item); }} className={`min-h-9 whitespace-nowrap rounded font-semibold tabular-nums text-blue-600 hover:underline pointer-coarse:min-h-11 ${FOCUS}`}>{shortId(item.id)}</button>
                    </td>
                  );
                }
                if (column.key === 'status') return <td key="status"><StatusBadge t={t} status={item.status} /></td>;
                const text = cellText(column, item, { t, locale, folderName });
                return <td key={column.key} className="tabular-nums">{text ? <span className="block max-w-56 truncate" title={text}>{text}</span> : <span className="text-slate-500">—</span>}</td>;
              })}
              {deletable && (
                <td className="text-right">
                  {canDeleteQuitus(item, context) && <button type="button" onClick={event => { event.stopPropagation(); onDelete(item); }} aria-label={t('quitus.deleteNamed', { name: shortId(item.id) })} title={t('quitus.delete')} className={`app-icon ${FOCUS}`}><Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" /></button>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Une seule écriture, à la validation.
export function ColumnSheet({ t, columns, toggled, onApply, onClose }) {
  const [draft, setDraft] = useState(toggled);
  const group = (title, entries) => entries.length > 0 && (
    <fieldset className="space-y-1">
      <legend className="pb-1 text-[13px] font-semibold text-slate-600">{title}</legend>
      {entries.map(column => (
        <label key={column.key} className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-slate-900">
          <input type="checkbox" checked={isColumnShown(column, draft)} disabled={column.key === 'id'} onChange={() => setDraft(current => toggleColumn(current, column.key))} className={`h-4 w-4 shrink-0 accent-blue-600 ${FOCUS}`} />
          <span className="min-w-0 break-words">{columnLabel(column, t)}</span>
        </label>
      ))}
    </fieldset>
  );
  return (
    <Sheet
      title={t('quitus.columns.title')} subtitle={t('quitus.columns.hint')} closeLabel={t('common.close')} onClose={onClose}
      footer={(
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={!draft.length} onClick={() => setDraft([])} className={CANCEL_BUTTON}>{t('quitus.columns.reset')}</button>
          <button type="button" onClick={() => onApply(draft)} className={PRIMARY_BUTTON}>{t('quitus.columns.apply')}</button>
        </div>
      )}
    >
      {group(t('quitus.columns.general'), columns.filter(column => !column.key.startsWith('f:')))}
      {group(t('quitus.columns.fields'), columns.filter(column => column.key.startsWith('f:')))}
    </Sheet>
  );
}
