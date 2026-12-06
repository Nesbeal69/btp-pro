import { useState } from 'react';
import { DEFAULT_CASE_LABELS, DEFAULT_CHOICES } from './quitus';
import { moveModelField } from './quitusCatalogData';
import { newId, type QuitusField, type QuitusModele } from './types';

const fieldTypes: { type: QuitusField['type']; label: string }[] = [
  { type: 'texte', label: 'Champ de saisie' },
  { type: 'commentaire', label: 'Zone de texte' },
  { type: 'case', label: 'Case à cocher' },
  { type: 'choix', label: 'Choix' },
  { type: 'nombre', label: 'Nombre / Compteur' },
  { type: 'datetime', label: 'Date et Heure' },
  { type: 'photo', label: 'Photo' },
  { type: 'signature', label: 'Signature' },
];
const button = 'min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40';
const input = 'min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800';

type Sections = QuitusModele['sections'];

function FieldPreview({ champ }: { champ: Sections[number]['champs'][number] }) {
  const label = champ.libelle || 'Champ sans libellé';
  if (champ.type === 'case') return <fieldset><legend className="text-xs font-bold text-slate-800">{label}</legend><div className="mt-2 flex flex-wrap gap-4">{(champ.caseLabels ?? DEFAULT_CASE_LABELS).map((option, index) => <label key={index} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled />{option || `Option ${index + 1}`}</label>)}</div></fieldset>;
  return <div><p className="text-xs font-bold text-slate-800">{label}</p>
    {champ.type === 'choix' ? <select disabled className={`${input} mt-2 w-full`}><option>Choisir une réponse</option>{(champ.options ?? DEFAULT_CHOICES).filter(Boolean).map((option, index) => <option key={`${option}:${index}`}>{option}</option>)}</select>
      : champ.type === 'commentaire' ? <textarea disabled rows={3} className={`${input} mt-2 w-full py-2`} />
        : champ.type === 'signature' ? <div className="mt-2 h-24 rounded-lg border-2 border-dashed border-slate-300 bg-white p-2 text-xs text-slate-500">Cadre de signature</div>
          : champ.type === 'photo' ? <div className={`${button} mt-2 inline-flex items-center text-slate-500`}>Ajouter des photos</div>
            : <input disabled type={champ.type === 'datetime' ? 'datetime-local' : champ.type === 'nombre' ? 'number' : 'text'} className={`${input} mt-2 w-full`} />}
  </div>;
}

export default function QuitusModels({ initial, onSave, onCancel }: {
  initial: QuitusModele;
  onSave: (model: QuitusModele) => boolean;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<QuitusModele>(() => ({ ...initial, sections: initial.sections.map((section) => ({ ...section, champs: section.champs.map((champ) => ({ ...champ, options: champ.options ? [...champ.options] : undefined, caseLabels: champ.caseLabels ? [...champ.caseLabels] : undefined })) })) }));
  const [selected, setSelected] = useState(initial.sections[0]?.id ?? '');
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const updateSections = (fn: (sections: Sections) => Sections) => setDraft((current) => ({ ...current, sections: fn(current.sections) }));
  const save = () => {
    if (!draft.nom.trim()) { setError('Saisissez le titre du formulaire.'); return; }
    if (draft.sections.some((section) => !section.titre.trim() || section.champs.some((champ) => !champ.libelle.trim()))) { setError('Renseignez le titre de chaque section et le libellé de chaque champ.'); return; }
    if (draft.sections.some((section) => section.champs.some((champ) => champ.type === 'case' && champ.caseLabels && (!champ.caseLabels[0].trim() || !champ.caseLabels[1].trim() || champ.caseLabels[0].trim().toLocaleLowerCase('fr') === champ.caseLabels[1].trim().toLocaleLowerCase('fr'))))) { setError('Renseignez deux libellés de case distincts.'); return; }
    if (draft.sections.some((section) => section.champs.some((champ) => champ.type === 'choix' && champ.options && (!champ.options.some((option) => option.trim()) || new Set(champ.options.map((option) => option.trim()).filter(Boolean)).size !== champ.options.filter((option) => option.trim()).length)))) { setError('Chaque choix doit avoir au moins une option et les options doivent être distinctes.'); return; }
    const model: QuitusModele = { ...draft, nom: draft.nom.trim(), sections: draft.sections.map((section) => ({ ...section, titre: section.titre.trim(), champs: section.champs.map((champ) => ({ ...champ, libelle: champ.libelle.trim(), options: champ.options?.map((option) => option.trim()).filter(Boolean), caseLabels: champ.caseLabels ? [champ.caseLabels[0].trim(), champ.caseLabels[1].trim()] : undefined })) })) };
    try {
      if (!onSave(model)) { setError('Impossible d’enregistrer le modèle. Vérifiez le stockage local.'); return; }
      onCancel();
    } catch (error) { setError(error instanceof Error ? error.message : 'Impossible d’enregistrer le modèle.'); }
  };
  const addSection = () => {
    const section = { id: newId(), titre: `Section ${draft.sections.length + 1}`, champs: [] };
    updateSections((sections) => [...sections, section]);
    setSelected(section.id);
  };
  const addField = (type: QuitusField['type']) => {
    const id = selected && draft.sections.some((section) => section.id === selected) ? selected : draft.sections[0]?.id;
    const field = { id: newId(), type, libelle: '', ...(type === 'choix' ? { options: [...DEFAULT_CHOICES] } : {}) };
    if (!id) {
      const sectionId = newId();
      updateSections((sections) => [...sections, { id: sectionId, titre: 'Section 1', champs: [field] }]);
      setSelected(sectionId);
    } else updateSections((sections) => sections.map((section) => section.id === id ? { ...section, champs: [...section.champs, field] } : section));
  };
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-black text-slate-900">{preview ? 'Aperçu du formulaire' : 'Éditeur de formulaire'}</h2><p className="text-xs text-slate-500">Les modèles déjà assignés restent inchangés.</p></div><div className="flex gap-2"><button type="button" className={button} onClick={() => setPreview(!preview)}>{preview ? 'Retour à l’éditeur' : 'Aperçu'}</button><button type="button" className="min-h-10 rounded-lg bg-blue-700 px-4 text-xs font-bold text-white" onClick={save}>Enregistrer</button><button type="button" className={button} onClick={() => { if (window.confirm('Abandonner les modifications du modèle ?')) onCancel(); }}>Annuler</button></div></div>
    <label className="block text-xs font-bold text-slate-700">Titre du formulaire<input className={`${input} mt-1 w-full font-normal`} value={draft.nom} onChange={(event) => setDraft({ ...draft, nom: event.target.value })} /></label>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-700">{error}</p>}
    <div className={preview ? '' : 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_230px]'}>
      <div className="space-y-3 rounded-xl bg-slate-50 p-3">
        <h3 className="text-sm font-bold text-slate-800">{preview ? 'Aperçu sans enregistrement de réponse' : 'Canevas du formulaire'}</h3>
        {!draft.sections.length && <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500">Ajoutez une section ou un champ depuis la palette.</p>}
        {draft.sections.map((section, index) => <section key={section.id} className={`space-y-2 rounded-xl border bg-white p-3 ${!preview && selected === section.id ? 'border-blue-400' : 'border-slate-200'}`}>
          {preview ? <h4 className="font-bold text-slate-900">{section.titre || 'Section sans titre'}</h4> : <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={button} onClick={() => setSelected(section.id)}>{selected === section.id ? 'Section sélectionnée' : 'Sélectionner'}</button>
            <input aria-label={`Titre section modèle ${index + 1}`} value={section.titre} onChange={(event) => updateSections((sections) => sections.map((item) => item.id === section.id ? { ...item, titre: event.target.value } : item))} className={`${input} min-w-0 flex-1`} />
            <button type="button" aria-label={`Monter section ${index + 1}`} disabled={index === 0} className={button} onClick={() => updateSections((sections) => { const copy = [...sections]; [copy[index - 1], copy[index]] = [copy[index], copy[index - 1]]; return copy; })}>↑</button>
            <button type="button" aria-label={`Descendre section ${index + 1}`} disabled={index === draft.sections.length - 1} className={button} onClick={() => updateSections((sections) => { const copy = [...sections]; [copy[index], copy[index + 1]] = [copy[index + 1], copy[index]]; return copy; })}>↓</button>
            <button type="button" className={button} onClick={() => { const copy: Sections[number] = { ...section, id: newId(), champs: section.champs.map((champ) => ({ ...champ, id: newId(), options: champ.options ? [...champ.options] : undefined, caseLabels: champ.caseLabels ? [...champ.caseLabels] : undefined })) }; updateSections((sections) => [...sections.slice(0, index + 1), copy, ...sections.slice(index + 1)]); setSelected(copy.id); }}>Dupliquer</button>
            <button type="button" className={`${button} text-red-700`} onClick={() => { if (window.confirm('Supprimer cette section et ses champs ?')) { updateSections((sections) => sections.filter((item) => item.id !== section.id)); if (selected === section.id) setSelected(''); } }}>Supprimer</button>
          </div>}
          {section.champs.map((champ, fieldIndex) => <div key={champ.id} className="space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3">
            {preview ? <FieldPreview champ={champ} /> : <>
              <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold text-blue-700">{fieldTypes.find((item) => item.type === champ.type)?.label}</span>
                <input aria-label={`Section modèle ${index + 1} : libellé champ ${fieldIndex + 1}`} placeholder="Libellé du champ" value={champ.libelle} onChange={(event) => updateSections((sections) => sections.map((item) => item.id === section.id ? { ...item, champs: item.champs.map((field) => field.id === champ.id ? { ...field, libelle: event.target.value } : field) } : item))} className={`${input} min-w-0 flex-1`} />
                <button type="button" aria-label={`Monter champ ${fieldIndex + 1} section ${index + 1}`} disabled={index === 0 && fieldIndex === 0} className={button} onClick={() => updateSections((sections) => moveModelField(sections, index, fieldIndex, -1))}>↑</button>
                <button type="button" aria-label={`Descendre champ ${fieldIndex + 1} section ${index + 1}`} disabled={index === draft.sections.length - 1 && fieldIndex === section.champs.length - 1} className={button} onClick={() => updateSections((sections) => moveModelField(sections, index, fieldIndex, 1))}>↓</button>
                <button type="button" aria-label={`Dupliquer champ ${fieldIndex + 1} section ${index + 1}`} className={button} onClick={() => updateSections((sections) => sections.map((item) => item.id === section.id ? { ...item, champs: [...item.champs.slice(0, fieldIndex + 1), { ...champ, id: newId(), options: champ.options ? [...champ.options] : undefined, caseLabels: champ.caseLabels ? [...champ.caseLabels] : undefined }, ...item.champs.slice(fieldIndex + 1)] } : item))}>Dupliquer</button>
                <button type="button" aria-label={`Supprimer champ ${fieldIndex + 1} section ${index + 1}`} className={`${button} text-red-700`} onClick={() => updateSections((sections) => sections.map((item) => item.id === section.id ? { ...item, champs: item.champs.filter((field) => field.id !== champ.id) } : item))}>Supprimer</button>
              </div>
              {champ.type === 'choix' && <label className="block text-xs font-bold text-slate-700">Options (une par ligne)<textarea value={(champ.options ?? DEFAULT_CHOICES).join('\n')} onChange={(event) => updateSections((sections) => sections.map((item) => item.id === section.id ? { ...item, champs: item.champs.map((field) => field.id === champ.id ? { ...field, options: event.target.value.split('\n') } : field) } : item))} rows={3} className={`${input} mt-1 w-full py-2 font-normal`} /></label>}
              {champ.type === 'case' && <div className="grid gap-2 sm:grid-cols-2">{([0, 1] as const).map((optionIndex) => <label key={optionIndex} className="text-xs font-bold text-slate-700">Libellé case {optionIndex + 1}<input value={(champ.caseLabels ?? DEFAULT_CASE_LABELS)[optionIndex]} onChange={(event) => {
                const value = event.target.value;
                updateSections((sections) => sections.map((item) => item.id === section.id ? { ...item, champs: item.champs.map((field) => { if (field.id !== champ.id) return field; const labels: [string, string] = [...(field.caseLabels ?? DEFAULT_CASE_LABELS)]; labels[optionIndex] = value; return { ...field, caseLabels: labels }; }) } : item));
              }} className={`${input} mt-1 w-full font-normal`} /></label>)}</div>}
            </>}
          </div>)}
        </section>)}
      </div>
      {!preview && <aside className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-3 lg:mt-0"><h3 className="text-sm font-bold text-blue-900">Palette d’éléments</h3><p className="mt-1 text-xs text-blue-800">Les champs sont ajoutés à la section sélectionnée.</p><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1"><button type="button" className={button} onClick={addSection}>+ Séparateur / section</button>{fieldTypes.map(({ type, label }) => <button key={type} type="button" className={button} onClick={() => addField(type)}>+ {label}</button>)}</div></aside>}
    </div>
  </section>;
}
