import { useId, useMemo, useState } from 'react';
import {
  AlertTriangle, Archive, ArchiveRestore, ArrowRightLeft, Camera, Check, EyeOff, History, ImagePlus, Loader2, PackageCheck, Pencil,
  Search, Trash2, Undo2, UserCheck, Users, Warehouse, Wrench,
} from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import {
  CONDITIONS, HOLDER_KINDS, MAX_NOTE_LENGTH, PROBLEM_CONDITIONS, commonValue, memberName, memberUid, normalizeText,
  sameHolder, toolHistory, validateToolDraft,
} from './equipmentModel';
import { CONDITION_STYLES, describeChange, describeEvent, formatEventDate, holderLabel, holderTeamLabel } from './equipmentDisplay';
import { compressToolPhoto } from './equipmentPhoto';

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50';

export function ConditionBadge({ t, condition, className = '' }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${CONDITION_STYLES[condition]} ${className}`}>
      {t(`tools.condition.${condition}`)}
    </span>
  );
}

export function SheetButton({ tone = 'primary', busy = false, disabled = false, onClick, type = 'button', children, Icon }) {
  const tones = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-500',
    danger: 'bg-red-600 text-white hover:bg-red-500',
    ghost: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${tones[tone]}`}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
      {children}
    </button>
  );
}

function NoteField({ t, value, onChange, label, placeholder }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-bold text-slate-700">{label}</label>
      <textarea
        id={id}
        rows={2}
        maxLength={MAX_NOTE_LENGTH}
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        className={`${inputClass} resize-none`}
      />
      <p className="mt-1 text-right text-[10px] text-slate-400">{t('tools.form.length', { count: value.length, max: MAX_NOTE_LENGTH })}</p>
    </div>
  );
}

function Footer({ children }) {
  return <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{children}</div>;
}

// ---------- Fiche et historique d'une unité ----------

export function UnitSheet({ t, locale, unit, modelPhoto = '', initialShowPhoto = false, permissions, onClose, onAction, onAddNote }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const unitPhoto = unit.tool.imageURL || '';
  const [showPhoto, setShowPhoto] = useState(Boolean(initialShowPhoto && unitPhoto));
  const serialLabel = unit.serial || t('tools.unit.noSerial');
  const history = useMemo(() => toolHistory(unit.tool), [unit.tool]);
  const teamLabel = holderTeamLabel(t, unit.holder);

  const submitNote = async () => {
    if (!note.trim()) return;
    setBusy(true);
    const ok = await onAddNote(unit, note.trim());
    setBusy(false);
    if (ok) setNote('');
  };

  return (
    <Sheet
      title={`${unit.brand || t('tools.group.noBrand')} · ${unit.name || t('tools.group.noName')}`}
      subtitle={`${t('tools.unit.serial')} ${unit.serial || t('tools.unit.noSerial')}`}
      onClose={onClose}
      closeLabel={t('tools.actions.close')}
    >
      {unit.archived && (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">{t('tools.unit.archived')}</p>
      )}
      <div className="flex gap-3">
        {modelPhoto ? (
          <img src={modelPhoto} alt="" className="h-20 w-20 shrink-0 rounded-2xl border border-slate-200 object-cover" />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500"><Wrench className="h-7 w-7" aria-hidden="true" /></div>
        )}
        <dl className="grid min-w-0 flex-1 grid-cols-1 gap-2 text-sm">
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('tools.detail.holder')}</dt>
            <dd className="font-bold text-slate-900">{holderLabel(t, unit.holder)}{teamLabel && <span className="font-medium text-slate-500"> · {teamLabel}</span>}</dd>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ConditionBadge t={t} condition={unit.condition} />
            {unit.category && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{unit.category}</span>}
            {unit.duplicateSerial && <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700">{t('tools.unit.duplicateSerial')}</span>}
          </div>
          {unitPhoto && (
            <div>
              <button
                type="button"
                onClick={() => setShowPhoto(value => !value)}
                aria-expanded={showPhoto}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
              >
                {showPhoto ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Camera className="h-3.5 w-3.5" aria-hidden="true" />}
                {showPhoto ? t('tools.unitPhoto.hide') : t('tools.unitPhoto.show')}
              </button>
            </div>
          )}
        </dl>
      </div>
      {unitPhoto && showPhoto && (
        <figure className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
          <img src={unitPhoto} alt={t('tools.unitPhoto.alt', { serial: serialLabel })} className="mx-auto max-h-[60vh] w-full object-contain" />
          <figcaption className="px-3 py-2 text-xs font-semibold text-slate-500">{t('tools.unitPhoto.title')} · {serialLabel}</figcaption>
        </figure>
      )}

      {!unit.archived && (
        <div className="grid grid-cols-2 gap-2">
          {permissions.assign && (
            <SheetButton tone="ghost" Icon={UserCheck} onClick={() => onAction('assign', unit)}>{t('tools.actions.assign')}</SheetButton>
          )}
          {permissions.assign && unit.holder.kind !== HOLDER_KINDS.DEPOT && (
            <SheetButton tone="ghost" Icon={Undo2} onClick={() => onAction('return', unit)}>{t('tools.actions.return')}</SheetButton>
          )}
          {permissions.report && (
            <SheetButton tone="ghost" Icon={unit.problem ? PackageCheck : AlertTriangle} onClick={() => onAction('report', unit)}>
              {unit.problem ? t('tools.actions.updateCondition') : t('tools.actions.report')}
            </SheetButton>
          )}
          {permissions.edit && (
            <SheetButton tone="ghost" Icon={Pencil} onClick={() => onAction('edit', unit)}>{t('tools.actions.edit')}</SheetButton>
          )}
          {permissions.lend && (
            <SheetButton tone="ghost" Icon={ArrowRightLeft} onClick={() => onAction('lend', unit)}>{t('tools.loan.lend')}</SheetButton>
          )}
          {permissions.lendNoTarget && (
            <SheetButton tone="ghost" Icon={ArrowRightLeft} disabled>{t('tools.loan.lend')}</SheetButton>
          )}
        </div>
      )}
      {!unit.archived && permissions.lendNoTarget && (
        <p data-lend-hint className="text-xs font-semibold text-slate-500">{t('tools.loan.noTarget')}</p>
      )}
      {permissions.edit && (
        <div className="flex justify-end">
          {unit.archived ? (
            <SheetButton tone="ghost" Icon={ArchiveRestore} onClick={() => onAction('restore', unit)}>{t('tools.actions.restore')}</SheetButton>
          ) : (
            <button type="button" onClick={() => onAction('archive', unit)} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-red-600 hover:bg-red-50">
              <Archive className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.actions.archive')}
            </button>
          )}
        </div>
      )}

      {permissions.note && !unit.archived && (
        <div className="space-y-2 rounded-2xl border border-slate-200 p-3">
          <NoteField t={t} value={note} onChange={setNote} label={t('tools.detail.noteLabel')} placeholder={t('tools.detail.notePlaceholder')} />
          <div className="flex justify-end">
            <SheetButton busy={busy} disabled={!note.trim()} onClick={submitNote}>{t('tools.actions.addNote')}</SheetButton>
          </div>
        </div>
      )}

      <section aria-label={t('tools.detail.history')}>
        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-500">
          <History className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.detail.history')} ({history.length})
        </h4>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500">{t('tools.unit.noHistory')}</p>
        ) : (
          <ol className="relative space-y-3 border-l-2 border-slate-100 pl-4">
            {history.map(entry => (
              <li key={entry.key} className="relative">
                <span className="absolute -left-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-400" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-800">{describeEvent(t, entry)}</p>
                {entry.type && entry.note && <p className="mt-0.5 whitespace-pre-line text-sm text-slate-600">{entry.note}</p>}
                {Array.isArray(entry.changes) && entry.changes.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                    {entry.changes.map((change, index) => <li key={`${change.field}-${index}`}>{describeChange(t, change)}</li>)}
                  </ul>
                )}
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {[formatEventDate(entry.time, locale), entry.author ? t('tools.event.by', { author: entry.author }) : ''].filter(Boolean).join(' · ')}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </Sheet>
  );
}

// ---------- Attribution (une ou plusieurs unités) ----------

export function AssignSheet({ t, units, targets, teams, onClose, onConfirm }) {
  const [search, setSearch] = useState('');
  const [choice, setChoice] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const searchId = useId();
  const query = normalizeText(search);
  const options = useMemo(() => {
    const teamName = id => teams.find(team => team.firestoreId === id)?.name || '';
    const list = [];
    if (targets.depot) list.push({ key: 'depot', kind: HOLDER_KINDS.DEPOT, label: t('tools.assign.depot'), section: 'depot' });
    targets.teams.forEach(team => list.push({
      key: `team:${team.firestoreId}`, kind: HOLDER_KINDS.TEAM, teamId: team.firestoreId,
      label: team.name, section: 'teams',
    }));
    targets.members.forEach(member => list.push({
      key: `member:${memberUid(member)}`, kind: HOLDER_KINDS.MEMBER, uid: memberUid(member),
      teamId: member.teamId || null, label: memberName(member), sub: member.teamId ? teamName(member.teamId) : t('tools.assign.noTeam'),
      section: 'members',
    }));
    return list.filter(option => !query || normalizeText(`${option.label} ${option.sub || ''}`).includes(query));
  }, [targets, query, teams, t]);

  const single = units.length === 1 ? units[0] : null;
  const sections = ['depot', 'teams', 'members'].map(section => ({ section, items: options.filter(option => option.section === section) }))
    .filter(group => group.items.length > 0);

  const confirm = async () => {
    if (!choice) return;
    setBusy(true);
    const ok = await onConfirm(units, { kind: choice.kind, uid: choice.uid, teamId: choice.teamId, label: choice.label }, note.trim());
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      title={single ? t('tools.assign.title') : t('tools.assign.titleMany', { count: units.length })}
      subtitle={single ? `${single.brand} · ${single.name} · ${single.serial || t('tools.unit.noSerial')}` : units.map(unit => unit.serial || t('tools.unit.noSerial')).slice(0, 8).join(', ') + (units.length > 8 ? '…' : '')}
      onClose={onClose}
      closeLabel={t('tools.actions.close')}
      footer={(
        <Footer>
          <SheetButton tone="ghost" onClick={onClose}>{t('tools.actions.cancel')}</SheetButton>
          <SheetButton Icon={Check} busy={busy} disabled={!choice} onClick={confirm}>{t('tools.actions.confirmAssign')}</SheetButton>
        </Footer>
      )}
    >
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">{t('tools.assign.search')}</label>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input id={searchId} type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={t('tools.assign.search')} className={`${inputClass} pl-9`} />
      </div>
      {sections.length === 0 && <p className="text-sm text-slate-500">{t('tools.assign.noResult')}</p>}
      {sections.map(({ section, items }) => (
        <fieldset key={section} className="space-y-1.5">
          <legend className="mb-1 text-[10px] font-black uppercase tracking-wider text-slate-400">{t(`tools.assign.${section}`)}</legend>
          {items.map(option => {
            const current = single && sameHolder(single.holder, option);
            const Icon = option.kind === HOLDER_KINDS.DEPOT ? Warehouse : option.kind === HOLDER_KINDS.TEAM ? Users : UserCheck;
            const selected = choice?.key === option.key;
            return (
              <label
                key={option.key}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition ${selected ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'} ${current ? 'opacity-60' : ''}`}
              >
                <input type="radio" name="assign-target" className="sr-only" checked={selected} disabled={current} onChange={() => setChoice(option)} />
                <Icon className={`h-4 w-4 shrink-0 ${selected ? 'text-indigo-600' : 'text-slate-400'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-900">{option.label}</span>
                  {option.sub && <span className="block truncate text-xs text-slate-500">{option.sub}</span>}
                </span>
                {current && <span className="text-[10px] font-bold uppercase text-slate-500">{t('tools.assign.current')}</span>}
                {selected && <Check className="h-4 w-4 text-indigo-600" aria-hidden="true" />}
              </label>
            );
          })}
        </fieldset>
      ))}
      <NoteField t={t} value={note} onChange={setNote} label={t('tools.assign.note')} placeholder={t('tools.detail.notePlaceholder')} />
    </Sheet>
  );
}

// ---------- Signalement / changement d'état ----------

export function ConditionSheet({ t, unit, onClose, onConfirm }) {
  const options = unit.problem ? [CONDITIONS.OK, ...PROBLEM_CONDITIONS] : PROBLEM_CONDITIONS;
  const [condition, setCondition] = useState(unit.problem ? CONDITIONS.OK : CONDITIONS.BROKEN);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    const ok = await onConfirm(unit, condition, note.trim());
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      title={unit.problem ? t('tools.report.updateTitle') : t('tools.report.title')}
      subtitle={`${unit.brand} · ${unit.name} · ${unit.serial || t('tools.unit.noSerial')}`}
      onClose={onClose}
      closeLabel={t('tools.actions.close')}
      footer={(
        <Footer>
          <SheetButton tone="ghost" onClick={onClose}>{t('tools.actions.cancel')}</SheetButton>
          <SheetButton Icon={Check} busy={busy} disabled={condition === unit.condition} onClick={confirm}>{t('tools.actions.confirm')}</SheetButton>
        </Footer>
      )}
    >
      <fieldset className="space-y-2">
        <legend className="mb-1 text-xs font-bold text-slate-700">{t('tools.report.question')}</legend>
        {options.map(value => (
          <label key={value} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition ${condition === value ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}>
            <input type="radio" name="tool-condition" className="mt-1 accent-indigo-600" checked={condition === value} onChange={() => setCondition(value)} />
            <span>
              <span className="block text-sm font-bold text-slate-900">{t(`tools.condition.${value}`)}</span>
              <span className="block text-xs text-slate-500">{t(`tools.report.hint.${value}`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <NoteField t={t} value={note} onChange={setNote} label={t('tools.report.note')} placeholder={t('tools.report.notePlaceholder')} />
    </Sheet>
  );
}

// ---------- Ajout / modification ----------

export function ToolFormSheet({ t, mode, unit, tools, categories, brands, targets, defaultTargetKey, projectField = null, onClose, onSubmit, onError }) {
  const editing = mode === 'edit';
  const [draft, setDraft] = useState(() => ({
    brand: unit?.brand || '',
    name: unit?.name || '',
    serial: unit?.serial || '',
    category: unit?.category || '',
    imageURL: unit?.tool.imageURL || '',
    target: defaultTargetKey || 'depot',
  }));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const ids = { brand: useId(), name: useId(), serial: useId(), category: useId(), target: useId(), photo: useId(), brandList: useId(), categoryList: useId() };
  const update = patch => setDraft(previous => ({ ...previous, ...patch }));

  const targetOptions = useMemo(() => {
    if (editing) return [];
    return [
      ...(targets.depot ? [{ key: 'depot', kind: HOLDER_KINDS.DEPOT, label: t('tools.assign.depot') }] : []),
      ...targets.teams.map(team => ({ key: `team:${team.firestoreId}`, kind: HOLDER_KINDS.TEAM, teamId: team.firestoreId, label: t('tools.holder.team', { name: team.name }) })),
      ...targets.members.map(member => ({ key: `member:${memberUid(member)}`, kind: HOLDER_KINDS.MEMBER, uid: memberUid(member), teamId: member.teamId || null, label: memberName(member) })),
    ];
  }, [editing, targets, t]);

  const pickPhoto = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    try {
      update({ imageURL: await compressToolPhoto(file) });
    } catch (error) {
      onError(error?.message === 'image-too-large' ? 'tools.toast.photoTooLarge' : 'tools.toast.photoUnreadable');
    } finally {
      setPhotoBusy(false);
    }
  };

  const submit = async event => {
    event.preventDefault();
    const nextErrors = validateToolDraft(draft, { tools, editingId: unit?.id || null, originalSerial: unit?.serial || '' });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    const target = targetOptions.find(option => option.key === draft.target) || null;
    setBusy(true);
    const ok = await onSubmit({
      brand: draft.brand.trim(), name: draft.name.trim(), serial: draft.serial.trim(), category: draft.category.trim(),
      imageURL: draft.imageURL, target,
    });
    setBusy(false);
    if (ok) onClose();
  };

  const errorText = field => errors[field] === 'duplicate' ? t('tools.form.duplicate') : t('tools.form.required');
  const field = (key, label, extra = {}) => (
    <div>
      <label htmlFor={ids[key]} className="mb-1 block text-xs font-bold text-slate-700">{label}</label>
      <input
        id={ids[key]}
        value={draft[key]}
        onChange={event => update({ [key]: event.target.value })}
        aria-invalid={Boolean(errors[key])}
        className={`${inputClass} ${errors[key] ? 'border-red-400' : ''} ${key === 'serial' ? 'font-mono' : ''}`}
        {...extra}
      />
      {errors[key] && <p className="mt-1 text-xs font-semibold text-red-600">{errorText(key)}</p>}
    </div>
  );

  return (
    <Sheet
      title={editing ? t('tools.form.editTitle') : t('tools.form.createTitle')}
      subtitle={editing ? `${unit.brand} · ${unit.name}` : undefined}
      onClose={onClose}
      closeLabel={t('tools.actions.close')}
      footer={(
        <Footer>
          <SheetButton tone="ghost" onClick={onClose}>{t('tools.actions.cancel')}</SheetButton>
          <SheetButton Icon={Check} busy={busy} disabled={photoBusy} onClick={submit}>{t('tools.actions.save')}</SheetButton>
        </Footer>
      )}
    >
      <form onSubmit={submit} className="space-y-3" noValidate>
        {!editing && projectField}
        <div className="grid gap-3 sm:grid-cols-2">
          {field('brand', t('tools.form.brand'), { list: ids.brandList, placeholder: t('tools.form.brandPlaceholder'), autoComplete: 'off' })}
          {field('name', t('tools.form.model'), { placeholder: t('tools.form.modelPlaceholder'), autoComplete: 'off' })}
        </div>
        <datalist id={ids.brandList}>{brands.map(option => <option key={option.value} value={option.label} />)}</datalist>
        {field('serial', t('tools.form.serial'), { placeholder: t('tools.form.serialPlaceholder'), autoComplete: 'off' })}
        {field('category', t('tools.form.category'), { list: ids.categoryList, placeholder: t('tools.form.categoryPlaceholder'), autoComplete: 'off' })}
        <datalist id={ids.categoryList}>{categories.map(option => <option key={option.value} value={option.label} />)}</datalist>
        {!editing && targetOptions.length > 0 && (
          <div>
            <label htmlFor={ids.target} className="mb-1 block text-xs font-bold text-slate-700">{t('tools.form.holder')}</label>
            <select id={ids.target} value={draft.target} onChange={event => update({ target: event.target.value })} className={inputClass}>
              {targetOptions.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
            </select>
          </div>
        )}
        <div>
          <span className="mb-1 block text-xs font-bold text-slate-700">{t('tools.form.photo')}</span>
          <div className="flex items-center gap-3">
            {draft.imageURL ? (
              <img src={draft.imageURL} alt="" className="h-16 w-16 rounded-xl border border-slate-200 object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100 text-slate-400"><ImagePlus className="h-6 w-6" aria-hidden="true" /></div>
            )}
            <div className="flex flex-col items-start gap-1">
              <label htmlFor={ids.photo} className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                {photoBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />}
                {photoBusy ? t('tools.form.compressing') : draft.imageURL ? t('tools.form.photoChange') : t('tools.form.photoAdd')}
              </label>
              <input id={ids.photo} type="file" accept="image/*" className="sr-only" onChange={pickPhoto} disabled={photoBusy} />
              {draft.imageURL && (
                <button type="button" onClick={() => update({ imageURL: '' })} className="text-xs font-semibold text-red-600 hover:underline">{t('tools.form.photoRemove')}</button>
              )}
            </div>
          </div>
        </div>
      </form>
    </Sheet>
  );
}

// ---------- Modification groupée (admin) ----------

const BULK_FIELDS = [
  { key: 'brand', field: 'brand', listKey: 'brands', required: true },
  { key: 'name', field: 'name', listKey: null, required: true },
  { key: 'category', field: 'category', listKey: 'categories', required: false },
];

export function BulkEditSheet({ t, units, brands, categories, onClose, onConfirm, onError }) {
  const tools = useMemo(() => units.map(unit => unit.tool), [units]);
  const [enabled, setEnabled] = useState({ brand: false, name: false, category: false, photo: false });
  const [values, setValues] = useState(() => Object.fromEntries(
    BULK_FIELDS.map(({ key, field }) => [key, commonValue(tools, field) ?? ''])
  ));
  const [photo, setPhoto] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const ids = { brand: useId(), name: useId(), category: useId(), brandList: useId(), categoryList: useId(), photo: useId() };
  const lists = { brands, categories };
  const anyEnabled = Object.values(enabled).some(Boolean);

  const pickPhoto = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    try {
      setPhoto(await compressToolPhoto(file));
    } catch (error) {
      onError(error?.message === 'image-too-large' ? 'tools.toast.photoTooLarge' : 'tools.toast.photoUnreadable');
    } finally {
      setPhotoBusy(false);
    }
  };

  const confirm = async () => {
    const nextErrors = {};
    BULK_FIELDS.forEach(({ key, required }) => {
      if (enabled[key] && required && !values[key].trim()) nextErrors[key] = true;
    });
    setErrors(nextErrors);
    if (!anyEnabled || Object.keys(nextErrors).length > 0) return;
    const patch = {};
    BULK_FIELDS.forEach(({ key }) => { if (enabled[key]) patch[key] = values[key].trim(); });
    if (enabled.photo) patch.photo = photo;
    setBusy(true);
    const ok = await onConfirm(units, patch);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      title={t('tools.bulk.title', { count: units.length })}
      subtitle={units.map(unit => unit.serial || t('tools.unit.noSerial')).slice(0, 8).join(', ') + (units.length > 8 ? '…' : '')}
      onClose={onClose}
      closeLabel={t('tools.actions.close')}
      footer={(
        <Footer>
          <SheetButton tone="ghost" onClick={onClose}>{t('tools.actions.cancel')}</SheetButton>
          <SheetButton Icon={Check} busy={busy} disabled={!anyEnabled || photoBusy} onClick={confirm}>{t('tools.bulk.apply', { count: units.length })}</SheetButton>
        </Footer>
      )}
    >
      <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">{t('tools.bulk.hint')}</p>
      {BULK_FIELDS.map(({ key, field, listKey }) => {
        const mixed = commonValue(tools, field) === null;
        return (
          <div key={key} className={`rounded-2xl border p-3 transition ${enabled[key] ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200'}`}>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-800">
              <input
                type="checkbox"
                className="h-4 w-4 accent-indigo-600"
                checked={enabled[key]}
                onChange={event => setEnabled(previous => ({ ...previous, [key]: event.target.checked }))}
              />
              {t('tools.bulk.change', { field: t(`tools.change.field.${key}`) })}
            </label>
            <label htmlFor={ids[key]} className="sr-only">{t(`tools.change.field.${key}`)}</label>
            <input
              id={ids[key]}
              value={values[key]}
              disabled={!enabled[key]}
              list={listKey ? ids[listKey === 'brands' ? 'brandList' : 'categoryList'] : undefined}
              placeholder={mixed ? t('tools.bulk.mixed') : ''}
              autoComplete="off"
              onChange={event => setValues(previous => ({ ...previous, [key]: event.target.value }))}
              aria-invalid={Boolean(errors[key])}
              className={`${inputClass} mt-2 ${errors[key] ? 'border-red-400' : ''}`}
            />
            {errors[key] && <p className="mt-1 text-xs font-semibold text-red-600">{t('tools.form.required')}</p>}
            {listKey && (
              <datalist id={ids[listKey === 'brands' ? 'brandList' : 'categoryList']}>
                {lists[listKey].map(option => <option key={option.value} value={option.label} />)}
              </datalist>
            )}
          </div>
        );
      })}
      <div className={`rounded-2xl border p-3 transition ${enabled.photo ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200'}`}>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-800">
          <input
            type="checkbox"
            className="h-4 w-4 accent-indigo-600"
            checked={enabled.photo}
            onChange={event => setEnabled(previous => ({ ...previous, photo: event.target.checked }))}
          />
          {t('tools.bulk.change', { field: t('tools.change.field.photo') })}
        </label>
        {enabled.photo && (
          <div className="mt-2 flex items-center gap-3">
            {photo ? (
              <img src={photo} alt="" className="h-14 w-14 rounded-xl border border-slate-200 object-cover" />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-slate-100 text-slate-400"><ImagePlus className="h-5 w-5" aria-hidden="true" /></div>
            )}
            <div className="flex flex-col items-start gap-1">
              <label htmlFor={ids.photo} className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                {photoBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />}
                {photoBusy ? t('tools.form.compressing') : photo ? t('tools.form.photoChange') : t('tools.form.photoAdd')}
              </label>
              <input id={ids.photo} type="file" accept="image/*" className="sr-only" onChange={pickPhoto} disabled={photoBusy} />
              <span className="text-[11px] text-slate-500">{photo ? t('tools.bulk.photoReplace') : t('tools.bulk.photoRemove')}</span>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

// ---------- Photo du modèle (regroupement marque + modèle) ----------

export function ModelPhotoSheet({ t, group, onClose, onConfirm, onError }) {
  const [photo, setPhoto] = useState(group.imageURL || '');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  const unitPhotos = useMemo(() => {
    const seen = new Set();
    return group.units
      .filter(unit => unit.tool.imageURL && !seen.has(unit.tool.imageURL) && seen.add(unit.tool.imageURL))
      .slice(0, 8);
  }, [group.units]);
  const label = [group.brand, group.name].filter(Boolean).join(' ') || t('tools.group.noName');

  const pickPhoto = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    try {
      setPhoto(await compressToolPhoto(file));
    } catch (error) {
      onError(error?.message === 'image-too-large' ? 'tools.toast.photoTooLarge' : 'tools.toast.photoUnreadable');
    } finally {
      setPhotoBusy(false);
    }
  };
  const save = async () => {
    setBusy(true);
    const ok = await onConfirm(group, photo);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      title={t('tools.modelPhoto.title')}
      subtitle={label}
      onClose={onClose}
      closeLabel={t('tools.actions.close')}
      footer={(
        <Footer>
          <SheetButton tone="ghost" onClick={onClose}>{t('tools.actions.cancel')}</SheetButton>
          <SheetButton Icon={Check} busy={busy} disabled={photoBusy || photo === (group.imageURL || '')} onClick={save}>{t('tools.actions.save')}</SheetButton>
        </Footer>
      )}
    >
      <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">{t('tools.modelPhoto.hint')}</p>
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 p-4">
        {photo ? (
          <img src={photo} alt={t('tools.modelPhoto.alt', { name: label })} className="h-40 w-40 rounded-2xl border border-slate-200 object-cover" />
        ) : (
          <div className="flex h-40 w-40 flex-col items-center justify-center gap-2 rounded-2xl bg-indigo-50 text-center text-xs font-semibold text-indigo-500">
            <Wrench className="h-8 w-8" aria-hidden="true" />
            {t('tools.modelPhoto.none')}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <label htmlFor={inputId} className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
            {photoBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />}
            {photoBusy ? t('tools.form.compressing') : photo ? t('tools.modelPhoto.change') : t('tools.modelPhoto.add')}
          </label>
          <input id={inputId} type="file" accept="image/*" className="sr-only" onChange={pickPhoto} disabled={photoBusy} />
          {photo && (
            <button type="button" onClick={() => setPhoto('')} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50">
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> {t('tools.modelPhoto.remove')}
            </button>
          )}
        </div>
      </div>
      {unitPhotos.length > 0 && (
        <section aria-label={t('tools.modelPhoto.reuse')}>
          <h4 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500">{t('tools.modelPhoto.reuse')}</h4>
          <ul className="flex flex-wrap gap-2">
            {unitPhotos.map(unit => {
              const serial = unit.serial || t('tools.unit.noSerial');
              const active = photo === unit.tool.imageURL;
              return (
                <li key={unit.id}>
                  <button
                    type="button"
                    onClick={() => setPhoto(unit.tool.imageURL)}
                    aria-pressed={active}
                    title={serial}
                    aria-label={t('tools.modelPhoto.reuseFrom', { serial })}
                    className={`flex w-20 flex-col items-center gap-1 rounded-xl border p-1 text-[10px] font-bold ${active ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-600 hover:border-indigo-300'}`}
                  >
                    <img src={unit.tool.imageURL} alt="" className="h-16 w-16 rounded-lg object-cover" />
                    <span className="w-full truncate text-center font-mono">{serial}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </Sheet>
  );
}

// ---------- Confirmation ----------

export function ConfirmSheet({ t, title, body, confirmLabel, tone = 'danger', onClose, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    const ok = await onConfirm();
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Sheet
      title={title}
      onClose={onClose}
      closeLabel={t('tools.actions.close')}
      footer={(
        <Footer>
          <SheetButton tone="ghost" onClick={onClose}>{t('tools.actions.cancel')}</SheetButton>
          <SheetButton tone={tone} busy={busy} onClick={confirm}>{confirmLabel}</SheetButton>
        </Footer>
      )}
    >
      <p className="text-sm text-slate-700">{body}</p>
    </Sheet>
  );
}

// ---------- Prêt temporaire à un autre chantier de l'entreprise ----------

export function LendSheet({ t, unit, targets, onClose, onConfirm }) {
  const [target, setTarget] = useState(targets[0]?.code || '');
  const [dueAt, setDueAt] = useState('');
  const [busy, setBusy] = useState(false);
  const targetId = useId();
  const dueId = useId();
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const confirm = async () => {
    setBusy(true);
    const ok = await onConfirm(unit, { targetProjectCode: target, dueAt });
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Sheet
      title={t('tools.loan.sheet.title')}
      onClose={onClose}
      closeLabel={t('tools.actions.close')}
      footer={(
        <Footer>
          <SheetButton tone="ghost" onClick={onClose}>{t('tools.actions.cancel')}</SheetButton>
          <SheetButton busy={busy} disabled={!target} onClick={confirm}>{t('tools.loan.sheet.confirm')}</SheetButton>
        </Footer>
      )}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-700">
          {t('tools.loan.sheet.body', { serial: unit.serial || t('tools.unit.noSerial'), name: `${unit.brand} ${unit.name}`.trim() })}
        </p>
        <div>
          <label htmlFor={targetId} className="mb-1 block text-xs font-bold text-slate-700">{t('tools.loan.sheet.target')}</label>
          <select id={targetId} value={target} onChange={event => setTarget(event.target.value)} className={inputClass}>
            {targets.map(option => <option key={option.code} value={option.code}>{option.name || option.code}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={dueId} className="mb-1 block text-xs font-bold text-slate-700">{t('tools.loan.sheet.dueAt')}</label>
          <input id={dueId} type="date" min={today} value={dueAt} onChange={event => setDueAt(event.target.value)} className={inputClass} />
          <p className="mt-1 text-[11px] text-slate-500">{t('tools.loan.sheet.dueAtHint')}</p>
        </div>
      </div>
    </Sheet>
  );
}
