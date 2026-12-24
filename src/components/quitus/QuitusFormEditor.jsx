// Éditeur de formulaire : formulaire au centre, champs et aperçu téléphone à droite.
// Un champ s'ajoute au clic ou par glisser (souris) ; il se déplace par sa poignée (souris ou doigt) ou par ses flèches.
import { useEffect, useRef, useState } from 'react';
import {
  AlignLeft, ArrowDown, ArrowLeft, ArrowUp, CalendarClock, Camera, CircleDot, Copy, GripVertical, Hash, LayoutTemplate, Loader2, PanelTop, PenLine, Plus, Redo2,
  Smartphone, SquareCheck, Trash2, Type, Undo2, X,
} from 'lucide-react';
import ConfirmSheet from '../ConfirmSheet';
import { CANCEL_BUTTON, FOCUS, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../ui/focus';
import Segmented from '../ui/Segmented';
import { FieldInput, INPUT } from './QuitusFields';
import { errorKey } from './QuitusFill';
import { HeaderEditor, HeaderPreview } from './QuitusHeader';
import {
  allFields, companyHeader, createField, createSection, duplicateField, FIELD_TYPES, formError, insertField, LIMITS, logoPath, moveField,
  newId, patchField, patchSection,
  pushHistory, redo, removeField, startHistory, stepField, stepSection, undo,
} from './quitusModel';

const ICONS = { text: Type, textarea: AlignLeft, choice: CircleDot, check: SquareCheck, number: Hash, datetime: CalendarClock, photo: Camera, signature: PenLine };
const ICON_BUTTON = `app-icon ${FOCUS}`;

function Palette({ t, onAdd, dragProps, columns = 'grid-cols-2', children }) {
  return (
    <div className={`grid gap-2 ${columns}`}>
      {FIELD_TYPES.map(type => {
        const Icon = ICONS[type];
        return (
          <button key={type} type="button" data-add-field={type} onClick={() => onAdd(type)} {...dragProps?.(type)} className={`app-choice flex min-h-11 items-center gap-2 px-2.5 text-left text-[13px] font-semibold text-slate-800 ${FOCUS}`}>
            <Icon className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />{t(`quitus.types.${type}`)}
          </button>
        );
      })}
      {children}
    </div>
  );
}

// Place visée sous le pointeur, d'après les sections et champs affichés : { sectionId, index } ou null.
function dropTarget(canvas, x, y) {
  const area = canvas.getBoundingClientRect();
  if (x < area.left || x > area.right) return null;
  const sections = [...canvas.querySelectorAll('[data-section]')];
  const section = sections.find(node => y <= node.getBoundingClientRect().bottom) || sections.at(-1);
  if (!section) return null;
  const fields = [...section.querySelectorAll('[data-field]')];
  const before = fields.findIndex(node => { const { top, height } = node.getBoundingClientRect(); return y < top + height / 2; });
  return { sectionId: section.dataset.section, index: before < 0 ? fields.length : before };
}

// source : { type } (palette) ou { id } (champ existant). Échap annule.
function useFieldDrag(canvasRef, onDrop) {
  const [drag, setDrag] = useState(null);
  const gesture = useRef(null);
  const stop = () => { gesture.current?.cleanup(); gesture.current = null; setDrag(null); };
  useEffect(() => () => { gesture.current?.cleanup(); gesture.current = null; }, []);

  const start = (event, source, label) => {
    if (event.button !== 0 || gesture.current) return;
    const { pointerId, clientX: startX, clientY: startY } = event;
    const current = { target: null, moved: false, x: startX, y: startY };
    const update = () => {
      current.target = dropTarget(canvasRef.current, current.x, current.y);
      setDrag({ source, label, target: current.target, x: current.x, y: current.y });
    };
    const move = moveEvent => {
      if (moveEvent.pointerId !== pointerId) return;
      Object.assign(current, { x: moveEvent.clientX, y: moveEvent.clientY });
      if (!current.moved && Math.hypot(current.x - startX, current.y - startY) < 6) return;
      current.moved = true;
      update();
    };
    const end = endEvent => {
      if (endEvent.pointerId !== pointerId) return;
      const { moved, target } = current;
      stop();
      if (!moved) return;
      // Le clic qui suit un glisser ne doit pas ajouter le champ une seconde fois.
      const swallow = clickEvent => { clickEvent.preventDefault(); clickEvent.stopPropagation(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, true), 0);
      if (target && endEvent.type === 'pointerup') onDrop(source, target);
    };
    const key = keyEvent => { if (keyEvent.key === 'Escape') { keyEvent.preventDefault(); keyEvent.stopPropagation(); stop(); } };
    // Défilement de la page près des bords.
    const timer = setInterval(() => {
      if (!current.moved) return;
      const step = current.y < 110 ? -12 : current.y > window.innerHeight - 90 ? 12 : 0;
      if (step) { window.scrollBy(0, step); update(); }
    }, 16);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('keydown', key, true);
    current.cleanup = () => {
      clearInterval(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('keydown', key, true);
    };
    gesture.current = current;
  };
  return { drag, start };
}

function FieldCard({ t, item, number, first, last, dragging, handleProps, onPatch, onStep, onDuplicate, onRemove }) {
  const Icon = ICONS[item.type];
  const name = item.label || `${t(`quitus.types.${item.type}`)} ${number}`;
  return (
    <div data-field={item.id} className={`rounded-lg border border-slate-200 bg-white p-2.5 ${dragging ? 'opacity-40' : ''}`}>
      <div className="flex items-center gap-1.5">
        <button type="button" {...handleProps} tabIndex={-1} aria-hidden="true" title={t('quitus.editor.drag')} className="flex h-10 w-7 shrink-0 cursor-grab touch-none items-center justify-center text-slate-500 active:cursor-grabbing"><GripVertical className="h-4 w-4" aria-hidden="true" /></button>
        <Icon className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <input
          data-field-label
          aria-label={`${t('quitus.editor.fieldLabel')} (${t(`quitus.types.${item.type}`)} ${number})`}
          placeholder={t(`quitus.types.${item.type}`)}
          maxLength={LIMITS.label}
          value={item.label}
          onChange={event => onPatch({ label: event.target.value }, 'label')}
          className={`${INPUT} min-w-0 flex-1`}
        />
      </div>
      {item.type === 'choice' && (
        <label className="mt-2 block text-[13px] text-slate-600">{t('quitus.editor.options')}
          <textarea rows={Math.max(3, item.options.length)} value={item.options.join('\n')} onChange={event => onPatch({ options: event.target.value.split('\n').slice(0, LIMITS.options) }, 'options')} className={`${INPUT} mt-1 text-slate-900`} />
        </label>
      )}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1">
        <label className="flex min-h-10 cursor-pointer items-center gap-2 pl-1 text-[13px] text-slate-700">
          <input type="checkbox" checked={item.required} onChange={event => onPatch({ required: event.target.checked })} className={`h-4 w-4 accent-blue-600 ${FOCUS}`} />{t('quitus.required')}
        </label>
        <div className="flex">
          <button type="button" disabled={first} onClick={() => onStep(-1)} aria-label={t('quitus.editor.up', { name })} title={t('quitus.editor.up', { name })} className={`${ICON_BUTTON} disabled:opacity-40`}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
          <button type="button" disabled={last} onClick={() => onStep(1)} aria-label={t('quitus.editor.down', { name })} title={t('quitus.editor.down', { name })} className={`${ICON_BUTTON} disabled:opacity-40`}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
          <button type="button" onClick={onDuplicate} aria-label={t('quitus.editor.copy', { name })} title={t('quitus.editor.copy', { name })} className={ICON_BUTTON}><Copy className="h-4 w-4" aria-hidden="true" /></button>
          <button type="button" onClick={onRemove} aria-label={t('quitus.editor.remove', { name })} title={t('quitus.editor.remove', { name })} className={ICON_BUTTON}><Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" /></button>
        </div>
      </div>
    </div>
  );
}

export function FormPreview({ t, api, form }) {
  return (
    <div className="mx-auto max-w-80 rounded-xl border-4 border-slate-800 bg-(--app-surface) p-2.5" data-quitus-preview>
      <div className="space-y-2.5">
        <HeaderPreview t={t} api={api} header={form.header} folderName={form.name} />
        {form.sections.map(section => (
          <div key={section.id} className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
            <p className="break-words text-sm font-bold text-slate-950">{section.title}</p>
            {section.fields.map(item => <FieldInput key={item.id} t={t} item={item} disabled onChange={() => {}} />)}
          </div>
        ))}
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="mb-2 text-sm font-bold text-slate-950">{t('quitus.sign.title')}</p>
          <div className="h-16 rounded-lg border-2 border-dashed border-slate-300" />
        </div>
        {form.header?.hideFooter !== true && form.header?.footer?.trim() && <p className="whitespace-pre-line break-words px-1 text-center text-[11px] text-slate-600">{form.header.footer.trim()}</p>}
        {form.header?.hideFooter !== true && <p className="flex items-center justify-center gap-1 px-1 text-[11px] text-slate-600"><img src="/icons/favicon-64.png" alt="" className="h-3.5 w-3.5" />{t('quitus.pdf.generatedBy')}</p>}
      </div>
    </div>
  );
}

// `onDraft(form | null)` : formulaire non enregistré, gardé en mémoire si l'on change d'onglet ; `restored` : on le reprend.
export default function QuitusFormEditor({ t, api, projectCode, forms = [], initial, restored = false, onSave, onSaveTemplate, onClose, onDraft }) {
  const [history, setHistory] = useState(() => startHistory(initial));
  const form = history.present;
  const [side, setSide] = useState('fields');
  const [adding, setAdding] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const focusId = useRef('');
  const canvasRef = useRef(null);
  const dirty = restored || history.past.length > 0;

  const update = (change, group) => setHistory(current => pushHistory(current, change(current.present), group));
  const updateSections = (change, group) => update(current => {
    const sections = change(current.sections);
    return sections === current.sections ? current : { ...current, sections };
  }, group);

  useEffect(() => { onDraft(dirty ? form : null); }, [dirty, form, onDraft]);
  // Champ ajouté : le curseur va directement dans son libellé.
  useEffect(() => {
    if (!focusId.current) return;
    canvasRef.current?.querySelector(`[data-field="${focusId.current}"] [data-field-label]`)?.focus();
    focusId.current = '';
  }, [form]);

  const add = (type, sectionId, index) => {
    const item = createField(type, t);
    updateSections(sections => insertField(sections, sectionId, index, item));
    setAdding(null);
    focusId.current = item.id;
  };
  const addToLast = type => {
    const last = form.sections.at(-1);
    if (last) { add(type, last.id, last.fields.length); return; }
    const item = createField(type, t);
    updateSections(() => [{ ...createSection(t('quitus.editor.sectionName', { number: 1 })), fields: [item] }]);
    focusId.current = item.id;
  };
  const { drag, start } = useFieldDrag(canvasRef, (source, target) => {
    if (source.type) add(source.type, target.sectionId, target.index);
    else updateSections(sections => moveField(sections, source.id, target.sectionId, target.index));
  });
  // Au doigt, la palette garde son défilement : on touche un champ pour l'ajouter.
  const paletteDrag = type => ({ onPointerDown: event => { if (event.pointerType === 'mouse') start(event, { type }, t(`quitus.types.${type}`)); } });

  const submit = async action => {
    const code = formError(form);
    if (code) { setError(t(`quitus.errors.${code}`)); return; }
    setBusy(true);
    setError('');
    try { await action(form); } catch (failure) {
      console.error('Formulaire de quitus non enregistré :', failure);
      setError(t(errorKey(failure)));
      setBusy(false);
    }
  };
  // Un modèle est une copie : on reste dans l'éditeur pour créer aussi le dossier si besoin.
  const saveTemplate = () => submit(async current => { await onSaveTemplate(current); setBusy(false); });
  // En-tête au choix : ajouté, il reprend les informations d'entreprise déjà saisies sur ce chantier.
  const addHeader = () => {
    update(current => ({ ...current, header: companyHeader(forms, current.id) || {} }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const removeSection = id => { updateSections(sections => sections.filter(section => section.id !== id)); setRemoving(null); };
  const marker = (sectionId, index) => drag?.target?.sectionId === sectionId && drag.target.index === index
    && <div className="h-1 rounded-full bg-blue-600" data-drop-marker />;
  const numbers = new Map(allFields(form.sections).map((item, index) => [item.id, index + 1]));

  return (
    <section className="space-y-4" data-quitus-editor>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => (dirty ? setLeaving(true) : onClose())} className={CANCEL_BUTTON}><ArrowLeft className="h-4 w-4" aria-hidden="true" />{t('quitus.back')}</button>
        <div className="flex">
          <button type="button" disabled={!history.past.length} onClick={() => setHistory(undo)} aria-label={t('quitus.editor.undo')} title={t('quitus.editor.undo')} className={`${ICON_BUTTON} disabled:opacity-40`}><Undo2 className="h-4 w-4" aria-hidden="true" /></button>
          <button type="button" disabled={!history.future.length} onClick={() => setHistory(redo)} aria-label={t('quitus.editor.redo')} title={t('quitus.editor.redo')} className={`${ICON_BUTTON} disabled:opacity-40`}><Redo2 className="h-4 w-4" aria-hidden="true" /></button>
        </div>
        <button type="button" disabled={busy} onClick={saveTemplate} className={`${CANCEL_BUTTON} ml-auto`}><LayoutTemplate className="h-4 w-4" aria-hidden="true" />{t('quitus.ownTemplates.save')}</button>
        <button type="button" disabled={busy} onClick={() => submit(onSave)} className={PRIMARY_BUTTON}>{busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{t('quitus.editor.save')}</button>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-4">
          <label className="app-panel block p-4 text-sm font-semibold text-slate-800">{t('quitus.editor.name')}
            <input maxLength={LIMITS.formName} value={form.name} placeholder={t('quitus.editor.namePlaceholder')} onChange={event => { const { value } = event.target; update(current => ({ ...current, name: value }), 'name'); }} className={`${INPUT} mt-1 font-normal`} />
          </label>
          {form.header && <HeaderEditor
            t={t} api={api} header={form.header} folderName={form.name} makeLogoPath={() => logoPath(projectCode, form.id, newId())}
            onChange={(changes, key) => update(current => ({ ...current, header: { ...current.header, ...changes } }), key ? `header-${key}` : '')}
            onRemove={() => update(({ header: _header, ...current }) => current)}
          />}
          <div ref={canvasRef} className="space-y-4">
            {form.sections.map((section, at) => (
              <div key={section.id} data-section={section.id} className="app-panel space-y-2.5 p-3 md:p-4">
                <div className="flex items-center gap-1">
                  <input aria-label={t('quitus.editor.sectionTitle')} maxLength={LIMITS.label} value={section.title} placeholder={t('quitus.editor.sectionTitle')} onChange={event => { const { value } = event.target; updateSections(sections => patchSection(sections, section.id, { title: value }), `section-${section.id}`); }} className={`${INPUT} min-w-0 flex-1 font-bold`} />
                  <button type="button" disabled={at === 0} onClick={() => updateSections(sections => stepSection(sections, section.id, -1))} aria-label={t('quitus.editor.up', { name: section.title })} title={t('quitus.editor.up', { name: section.title })} className={`${ICON_BUTTON} disabled:opacity-40`}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
                  <button type="button" disabled={at === form.sections.length - 1} onClick={() => updateSections(sections => stepSection(sections, section.id, 1))} aria-label={t('quitus.editor.down', { name: section.title })} title={t('quitus.editor.down', { name: section.title })} className={`${ICON_BUTTON} disabled:opacity-40`}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
                  <button type="button" onClick={() => (section.fields.length ? setRemoving(section) : removeSection(section.id))} aria-label={t('quitus.editor.remove', { name: section.title })} title={t('quitus.editor.remove', { name: section.title })} className={ICON_BUTTON}><Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" /></button>
                </div>
                {section.fields.map((item, index) => (
                    <div key={item.id} className="space-y-2.5">
                      {marker(section.id, index)}
                      <FieldCard
                        t={t} item={item} number={numbers.get(item.id)} dragging={drag?.source.id === item.id}
                        first={at === 0 && index === 0} last={at === form.sections.length - 1 && index === section.fields.length - 1}
                        handleProps={{ onPointerDown: event => { event.preventDefault(); start(event, { id: item.id }, item.label || t(`quitus.types.${item.type}`)); } }}
                        onPatch={(changes, key) => updateSections(sections => patchField(sections, item.id, changes), key ? `${key}-${item.id}` : '')}
                        onStep={step => updateSections(sections => stepField(sections, item.id, step))}
                        onDuplicate={() => updateSections(sections => duplicateField(sections, item.id))}
                        onRemove={() => updateSections(sections => removeField(sections, item.id))}
                      />
                    </div>
                ))}
                {marker(section.id, section.fields.length)}
                {adding === section.id ? (
                  <div className="space-y-2 rounded-lg border border-dashed border-blue-600 p-2.5">
                    <Palette t={t} columns="grid-cols-2 sm:grid-cols-4" onAdd={type => add(type, section.id, section.fields.length)} />
                    <button type="button" onClick={() => setAdding(null)} className={CANCEL_BUTTON}><X className="h-4 w-4" aria-hidden="true" />{t('common.cancel')}</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setAdding(section.id)} className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-400 text-sm font-semibold text-blue-600 transition-colors hover:border-blue-600 hover:bg-blue-50 ${FOCUS}`}><Plus className="h-4 w-4" aria-hidden="true" />{t('quitus.editor.addField')}</button>
                )}
              </div>
            ))}
          </div>
          <button type="button" disabled={form.sections.length >= LIMITS.sections} onClick={() => updateSections(sections => [...sections, createSection(t('quitus.editor.sectionName', { number: sections.length + 1 }))])} className={SECONDARY_BUTTON}><Plus className="h-4 w-4" aria-hidden="true" />{t('quitus.editor.addSection')}</button>
        </div>

        <aside className="app-panel space-y-3 p-3 lg:sticky lg:top-[calc(var(--app-header)+1rem)] lg:max-h-[calc(100dvh-var(--app-header)-2rem)] lg:overflow-y-auto">
          <div className="hidden lg:block">
            <Segmented quiet label={t('quitus.editor.panel')} value={side} onChange={setSide} options={[{ id: 'fields', text: t('quitus.editor.fields'), Icon: Plus }, { id: 'preview', text: t('quitus.editor.preview'), Icon: Smartphone }]} />
          </div>
          <h3 className="text-base font-bold text-slate-950 lg:hidden">{t('quitus.editor.preview')}</h3>
          <div className={side === 'fields' ? 'hidden space-y-2 lg:block' : 'hidden'}>
            <p className="text-[13px] text-slate-600">{t('quitus.editor.fieldsHint')}</p>
            <Palette t={t} onAdd={addToLast} dragProps={paletteDrag}>
              {!form.header && (
                <button type="button" data-add-header onClick={addHeader} className={`app-choice col-span-2 flex min-h-11 items-center gap-2 px-2.5 text-left text-[13px] font-semibold text-slate-800 ${FOCUS}`}>
                  <PanelTop className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />{t('quitus.header.card')}
                </button>
              )}
            </Palette>
          </div>
          <div className={side === 'preview' ? '' : 'lg:hidden'}><FormPreview t={t} api={api} form={form} /></div>
        </aside>
      </div>

      {drag && <div aria-hidden="true" className="pointer-events-none fixed z-50 max-w-60 truncate rounded-lg border border-blue-600 bg-white px-3 py-2 text-sm font-semibold text-blue-700 shadow-lg" style={{ left: drag.x + 12, top: drag.y + 12 }}>{drag.label}</div>}
      {leaving && <ConfirmSheet t={t} danger title={t('quitus.editor.leaveTitle')} body={t('quitus.editor.leaveBody')} confirmLabel={t('quitus.editor.leave')} onConfirm={() => { onDraft(null); onClose(); }} onCancel={() => setLeaving(false)} />}
      {removing && <ConfirmSheet t={t} danger title={t('quitus.editor.remove', { name: removing.title })} body={t('quitus.editor.removeSectionBody', { count: removing.fields.length })} confirmLabel={t('quitus.delete')} onConfirm={() => removeSection(removing.id)} onCancel={() => setRemoving(null)} />}
    </section>
  );
}
