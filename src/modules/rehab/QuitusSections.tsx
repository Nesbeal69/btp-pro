import { useRef, useState } from 'react';
import { newId, type Logement, type QuitusField, type QuitusSection, type RehabContext } from './types';
import { caseOptions, DEFAULT_CASE_LABELS, DEFAULT_CHOICES } from './quitus';
import SignaturePad, { type SignaturePadHandle } from './SignaturePad';
import { stampPhoto } from './watermark';

type FieldType = QuitusField['type'];
const fieldTypes: { type: FieldType; label: string }[] = [
  { type: 'case', label: 'Case à cocher' },
  { type: 'texte', label: 'Texte court' },
  { type: 'commentaire', label: 'Commentaire / réserve' },
  { type: 'choix', label: 'Choix rapide' },
  { type: 'nombre', label: 'Nombre' },
  { type: 'photo', label: 'Photo' },
  { type: 'datetime', label: 'Date et heure' },
  { type: 'signature', label: 'Signature' },
];
const inputClass = 'min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm';
const buttonClass = 'min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50';

function createField(type: FieldType): QuitusField {
  const base = { id: newId(), libelle: '' };
  switch (type) {
    case 'case': return { ...base, type, valeur: [false, false], caseLabels: [...DEFAULT_CASE_LABELS] };
    case 'texte': return { ...base, type, valeur: '' };
    case 'commentaire': return { ...base, type, valeur: '' };
    case 'choix': return { ...base, type, valeur: '' };
    case 'nombre': return { ...base, type, valeur: null };
    case 'photo': return { ...base, type, valeur: [] };
    case 'datetime': return { ...base, type, valeur: '' };
    case 'signature': return { ...base, type, valeur: '' };
  }
}

interface Props {
  sections: QuitusSection[];
  onChange: (fn: (sections: QuitusSection[]) => QuitusSection[]) => void;
  mode: 'config' | 'signer';
  logement: Logement;
  ctx: RehabContext;
}

export default function QuitusSections({ sections, onChange, mode, logement, ctx }: Props) {
  return (
    <div className="space-y-3">
      {sections.map((section, index) => (
        <Section key={section.id} section={section} index={index} mode={mode} logement={logement} ctx={ctx}
          onChange={(fn) => onChange((current) => current.map((item) => item.id === section.id ? fn(item) : item))}
          onDelete={() => onChange((current) => current.filter((item) => item.id !== section.id))} />
      ))}
      {mode === 'config' && <button type="button" onClick={() => onChange((current) => [...current, { id: newId(), titre: '', champs: [], photos: [] }])} className={buttonClass}>+ Ajouter une section</button>}
      {mode !== 'config' && !sections.length && <p className="text-sm text-slate-500">Aucune section personnalisée.</p>}
    </div>
  );
}

function Section({ section, index, mode, logement, ctx, onChange, onDelete }: {
  section: QuitusSection;
  index: number;
  mode: Props['mode'];
  logement: Logement;
  ctx: RehabContext;
  onChange: (fn: (section: QuitusSection) => QuitusSection) => void;
  onDelete: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const updateField = (id: string, fn: (champ: QuitusField) => QuitusField) =>
    onChange((current) => ({ ...current, champs: current.champs.map((champ) => champ.id === id ? fn(champ) : champ) }));
  const addPhotos = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setError('');
    try {
      for (const file of files) {
        const { dataUrl, meta } = await stampPhoto(file, logement, ctx);
        const photo = { id: newId(), dataUrl, meta };
        onChange((current) => ({ ...current, photos: [...current.photos, photo] }));
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Impossible d’ajouter la photo.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        {mode === 'config' ? <input aria-label={`Titre section ${index + 1}`} placeholder="Ex. Chambre 1" value={section.titre} onChange={(event) => onChange((current) => ({ ...current, titre: event.target.value }))} className={`${inputClass} min-w-0 flex-1`} /> : <h3 className="flex-1 text-sm font-bold text-slate-900">{section.titre}</h3>}
        {mode === 'config' && <button type="button" onClick={() => { if (window.confirm('Supprimer cette section et son contenu ?')) onDelete(); }} className="min-h-10 px-2 text-xs font-bold text-red-700">Supprimer la section</button>}
      </div>
      {section.champs.map((champ, fieldIndex) => (
        <div key={champ.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
          {mode === 'config' ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500">{fieldTypes.find((item) => item.type === champ.type)?.label}</span>
              <input aria-label={`Section ${index + 1} : libellé champ ${fieldIndex + 1}`} placeholder="Libellé du champ" value={champ.libelle} onChange={(event) => updateField(champ.id, (current) => ({ ...current, libelle: event.target.value }))} className={`${inputClass} min-w-0 flex-1`} />
              <button type="button" aria-label={`Section ${index + 1} : supprimer champ ${fieldIndex + 1}`} onClick={() => onChange((current) => ({ ...current, champs: current.champs.filter((item) => item.id !== champ.id) }))} className="min-h-10 px-2 text-xs font-bold text-red-700">Supprimer</button>
            </div>
          ) : champ.type === 'photo' ? <PhotoField champ={champ} logement={logement} ctx={ctx} onChange={(next) => updateField(champ.id, () => next)} /> : champ.type === 'signature' ? <SignatureField champ={champ} onChange={(next) => updateField(champ.id, () => next)} /> : <FieldInput champ={champ} onChange={(next) => updateField(champ.id, () => next)} />}
          {mode === 'config' && champ.type === 'case' && <div className="mt-2 grid gap-2 sm:grid-cols-2">{([0, 1] as const).map((optionIndex) => <label key={optionIndex} className="text-xs font-bold text-slate-700">Libellé case {optionIndex + 1}<input value={caseOptions(champ).labels[optionIndex]} onChange={(event) => {
            const value = event.target.value;
            updateField(champ.id, (current) => {
              if (current.type !== 'case') return current;
              const { labels, values } = caseOptions(current);
              const nextLabels: [string, string] = [...labels];
              nextLabels[optionIndex] = value;
              return { ...current, valeur: [...values], caseLabels: nextLabels };
            });
          }} className={`${inputClass} mt-1 font-normal`} /></label>)}</div>}
        </div>
      ))}
      {mode === 'config' && <div className="flex flex-wrap gap-2">{fieldTypes.map(({ type, label }) => <button key={type} type="button" onClick={() => { const champ = createField(type); onChange((current) => ({ ...current, champs: [...current.champs, champ] })); }} className={buttonClass}>+ {label}</button>)}</div>}
      <div>
        <p className="text-xs font-bold text-slate-700">Photos de la section · {section.photos.length}</p>
        <div className="mt-2 flex flex-wrap gap-3">{section.photos.map((photo, photoIndex) => <div key={photo.id}><img src={photo.dataUrl} alt={`Section ${index + 1} : photo ${photoIndex + 1}`} className="h-28 max-w-48 rounded-lg border border-slate-200 object-contain" /><button type="button" onClick={() => onChange((current) => ({ ...current, photos: current.photos.filter((item) => item.id !== photo.id) }))} className="min-h-10 text-xs font-bold text-red-700">Supprimer la photo</button></div>)}</div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(event) => { void addPhotos(Array.from(event.target.files ?? [])); event.target.value = ''; }} /><button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={`${buttonClass} mt-2 disabled:opacity-50`}>{busy ? 'Ajout en cours…' : 'Ajouter des photos à la section'}</button>
        {error && <p role="alert" className="mt-2 text-xs font-semibold text-red-700">{error}</p>}
      </div>
    </section>
  );
}

function PhotoField({ champ, logement, ctx, onChange }: { champ: Extract<QuitusField, { type: 'photo' }>; logement: Logement; ctx: RehabContext; onChange: (champ: QuitusField) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const add = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setError('');
    try {
      const photos = await Promise.all(files.map(async (file) => {
        const { dataUrl, meta } = await stampPhoto(file, logement, ctx);
        return { id: newId(), dataUrl, meta };
      }));
      onChange({ ...champ, valeur: [...champ.valeur, ...photos] });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Impossible d’ajouter la photo.');
    } finally {
      setBusy(false);
    }
  };
  return <div><p className="text-xs font-bold text-slate-700">{champ.libelle}</p>
    <div className="mt-2 flex flex-wrap gap-3">{champ.valeur.map((photo, index) => <div key={photo.id}><img src={photo.dataUrl} alt={`${champ.libelle} : photo ${index + 1}`} className="h-28 max-w-48 rounded-lg border border-slate-200 object-contain" /><button type="button" onClick={() => onChange({ ...champ, valeur: champ.valeur.filter((item) => item.id !== photo.id) })} className="block min-h-10 text-xs font-bold text-red-700">Supprimer la photo</button></div>)}</div>
    <label className={`${buttonClass} mt-2 inline-flex cursor-pointer items-center`}>{busy ? 'Ajout en cours…' : 'Ajouter des photos'}<input type="file" accept="image/*" multiple disabled={busy} className="sr-only" onChange={(event) => { void add(Array.from(event.target.files ?? [])); event.target.value = ''; }} /></label>
    {error && <p role="alert" className="mt-2 text-xs font-semibold text-red-700">{error}</p>}
  </div>;
}

function SignatureField({ champ, onChange }: { champ: Extract<QuitusField, { type: 'signature' }>; onChange: (champ: QuitusField) => void }) {
  const ref = useRef<SignaturePadHandle>(null);
  const [editing, setEditing] = useState(!champ.valeur);
  const [error, setError] = useState('');
  return <div className="space-y-2"><p className="text-xs font-bold text-slate-700">{champ.libelle}</p>
    <p className="text-xs text-slate-500">Signature de ce champ, distincte de la signature finale du locataire.</p>
    {!editing && champ.valeur && <img src={champ.valeur} alt={`Signature : ${champ.libelle}`} className="h-24 max-w-full rounded-lg border border-slate-200 bg-white object-contain" />}
    {editing ? <><SignaturePad ref={ref} height={120} onStrokeEnd={(value) => { onChange({ ...champ, valeur: value }); setError(''); }} /><div className="flex flex-wrap gap-2"><button type="button" className={buttonClass} onClick={() => {
      if (!ref.current) { setError('Cadre de signature indisponible.'); return; }
      if (ref.current.isEmpty() && !champ.valeur) { setError('Signez dans le cadre avant de terminer.'); return; }
      if (!ref.current.isEmpty()) onChange({ ...champ, valeur: ref.current.toDataUrl() });
      setEditing(false);
      setError('');
    }}>Terminer la signature</button><button type="button" className={buttonClass} onClick={() => { ref.current?.clear(); onChange({ ...champ, valeur: '' }); }}>Effacer le cadre</button></div></> : <div className="flex gap-2"><button type="button" className={buttonClass} onClick={() => setEditing(true)}>Modifier la signature</button><button type="button" className={buttonClass} onClick={() => { onChange({ ...champ, valeur: '' }); setEditing(true); }}>Supprimer</button></div>}
    {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}
  </div>;
}

function FieldInput({ champ, onChange }: { champ: Exclude<QuitusField, { type: 'photo' | 'signature' }>; onChange: (champ: QuitusField) => void }) {
  if (champ.type === 'case') {
    const { labels, values } = caseOptions(champ);
    return <fieldset><legend className="text-xs font-bold text-slate-700">{champ.libelle}</legend><div className="flex flex-wrap gap-x-6">{([0, 1] as const).map((index) => <label key={index} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" aria-label={`${champ.libelle} : ${labels[index]}`} checked={values[index]} onChange={(event) => {
      const next: [boolean, boolean] = [...values];
      next[index] = event.target.checked;
      onChange({ ...champ, valeur: next, caseLabels: [...labels] });
    }} className="h-5 w-5 accent-blue-600" />{labels[index]}</label>)}</div></fieldset>;
  }
  if (champ.type === 'choix') return <label className="block text-xs font-bold text-slate-700">{champ.libelle}<select value={champ.valeur} onChange={(event) => {
    const valeur = event.target.value;
    if (valeur === '' || (champ.options ?? DEFAULT_CHOICES).includes(valeur)) onChange({ ...champ, valeur });
  }} className={`${inputClass} mt-1 font-normal`}><option value="">Non renseigné</option>{(champ.options ?? DEFAULT_CHOICES).map((option) => <option key={option} value={option}>{option}</option>)}</select></label>;
  if (champ.type === 'commentaire') return <label className="block text-xs font-bold text-slate-700">{champ.libelle}<textarea value={champ.valeur} onChange={(event) => onChange({ ...champ, valeur: event.target.value })} rows={3} className={`${inputClass} mt-1 py-2 font-normal`} /></label>;
  if (champ.type === 'nombre') return <label className="block text-xs font-bold text-slate-700">{champ.libelle}<input type="number" step="any" value={champ.valeur ?? ''} onChange={(event) => onChange({ ...champ, valeur: event.target.value === '' ? null : event.target.valueAsNumber })} className={`${inputClass} mt-1 font-normal`} /></label>;
  if (champ.type === 'datetime') return <label className="block text-xs font-bold text-slate-700">{champ.libelle}<input type="datetime-local" value={champ.valeur} onChange={(event) => onChange({ ...champ, valeur: event.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>;
  return <label className="block text-xs font-bold text-slate-700">{champ.libelle}<input type="text" value={champ.valeur} onChange={(event) => onChange({ ...champ, valeur: event.target.value })} className={`${inputClass} mt-1 font-normal`} /></label>;
}
