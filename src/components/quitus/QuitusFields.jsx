// Champs d'un quitus : saisie (remplissage et aperçu de l'éditeur) et lecture (quitus signé).
import { useEffect, useId, useRef, useState } from 'react';
import { Camera, Check, Loader2, X } from 'lucide-react';
import SignaturePad from '../../modules/rehab/SignaturePad';
import { CANCEL_BUTTON, FOCUS, SECONDARY_BUTTON } from '../ui/focus';
import { photoToJpeg, shrinkSignature } from './quitusImages';
import { LIMITS, newId } from './quitusModel';
import { answerText } from './quitusPdf';

export const INPUT = `app-field min-h-11 w-full px-3 py-2 text-base md:min-h-10 md:text-sm ${FOCUS}`;

function Photo({ photo, api, label, onRemove, removeLabel }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const { blob, path } = photo;
  useEffect(() => {
    let current = true;
    let created = '';
    (blob ? Promise.resolve(blob) : api.readPhoto(path)).then(data => {
      if (!current) return;
      created = URL.createObjectURL(data);
      setUrl(created);
    }).catch(error => { console.error('Photo de quitus illisible :', error); if (current) setFailed(true); });
    return () => { current = false; if (created) URL.revokeObjectURL(created); };
  }, [api, blob, path]);
  return (
    <div className="relative h-28 w-28 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
      {url
        ? <a href={url} target="_blank" rel="noreferrer" className={FOCUS}><img src={url} alt={label} className="h-full w-full object-cover" /></a>
        : <span className="flex h-full items-center justify-center text-slate-500">{failed ? <X className="h-5 w-5" aria-label={label} /> : <Loader2 className="h-5 w-5 animate-spin" aria-label={label} />}</span>}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={removeLabel} title={removeLabel} className={`absolute right-0 top-0 flex h-10 w-10 items-center justify-center rounded-bl-lg bg-white/90 text-red-700 ${FOCUS}`}>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function PhotoInput({ t, item, value = [], api, onChange, labelId, disabled }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const add = async files => {
    setBusy(true);
    setError('');
    const added = [];
    for (const file of files.slice(0, LIMITS.photos - value.length)) {
      try { added.push({ id: newId(), blob: await photoToJpeg(file) }); } catch (failure) {
        console.error('Photo refusée :', failure);
        setError(t('quitus.errors.photo'));
      }
    }
    setBusy(false);
    if (added.length) onChange(current => [...(current || []), ...added]);
  };
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((photo, index) => (
            <Photo key={photo.id} photo={photo} api={api} label={`${item.label} ${index + 1}`} removeLabel={t('quitus.removePhoto')} onRemove={() => onChange(current => current.filter(entry => entry.id !== photo.id))} />
          ))}
        </div>
      )}
      <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={event => { add([...event.target.files]); event.target.value = ''; }} />
      <button type="button" aria-describedby={labelId} disabled={disabled || busy || value.length >= LIMITS.photos} onClick={() => inputRef.current.click()} className={SECONDARY_BUTTON}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
        {t('quitus.addPhoto')}
      </button>
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}

// Signature au doigt : `onChange` reçoit l'image réduite, ou '' après « Effacer ».
export function SignatureInput({ t, value, label, onChange, disabled = false }) {
  const padRef = useRef(null);
  const [stored, setStored] = useState(value || ''); // signature déjà enregistrée : affichée en image
  if (disabled) return <div className="h-24 rounded-lg border-2 border-dashed border-slate-300 bg-white" />;
  return (
    <div role="group" aria-label={label} className="space-y-2">
      {stored
        ? <img src={stored} alt={label} className="h-40 w-full rounded-lg border border-slate-200 bg-white object-contain" />
        : <SignaturePad ref={padRef} onStrokeEnd={dataUrl => { shrinkSignature(dataUrl).then(onChange).catch(error => console.error('Signature illisible :', error)); }} />}
      <button type="button" className={CANCEL_BUTTON} onClick={() => { padRef.current?.clear(); setStored(''); onChange(''); }}>{t('quitus.clearSignature')}</button>
    </div>
  );
}

export function FieldInput({ t, item, value, api, onChange, disabled = false, missing = false }) {
  const id = useId();
  const label = item.label || t(`quitus.types.${item.type}`);
  const mark = item.required && <span className="text-red-700"> *<span className="sr-only"> {t('quitus.required')}</span></span>;
  const set = event => onChange(event.target.value);
  const common = { id, disabled, value: value ?? '', onChange: set, 'aria-required': item.required || undefined, 'aria-invalid': missing || undefined, className: INPUT };
  const native = ['text', 'textarea', 'number', 'datetime'].includes(item.type);
  return (
    <div data-quitus-field={item.id} className={missing ? 'rounded-lg border-l-4 border-red-500 pl-3' : ''}>
      {item.type !== 'check' && (native
        ? <label htmlFor={id} className="mb-1 block text-sm font-semibold text-slate-800">{label}{mark}</label>
        : <p id={id} className="mb-1 text-sm font-semibold text-slate-800">{label}{mark}</p>)}
      {item.type === 'text' && <input type="text" maxLength={500} {...common} />}
      {item.type === 'textarea' && <textarea rows={3} maxLength={5000} {...common} />}
      {item.type === 'number' && <input type="number" step="any" inputMode="decimal" {...common} />}
      {item.type === 'datetime' && <input type="datetime-local" {...common} />}
      {item.type === 'check' && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-slate-800">
          <input type="checkbox" className={`h-5 w-5 shrink-0 accent-blue-600 ${FOCUS}`} disabled={disabled} checked={value === true} onChange={event => onChange(event.target.checked)} />
          <span>{label}{mark}</span>
        </label>
      )}
      {item.type === 'choice' && (
        <div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
          {(item.options || []).map((option, index) => (
            <button
              key={index}
              type="button"
              disabled={disabled}
              aria-pressed={value === option}
              onClick={() => onChange(value === option ? '' : option)}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-semibold md:min-h-10 ${FOCUS} ${value === option ? 'rounded-lg border border-blue-600 bg-blue-600 text-white' : 'app-choice text-slate-800'}`}
            >
              {value === option && <Check className="h-4 w-4" aria-hidden="true" />}{option}
            </button>
          ))}
        </div>
      )}
      {item.type === 'photo' && <PhotoInput t={t} item={item} value={value} api={api} onChange={onChange} labelId={id} disabled={disabled} />}
      {item.type === 'signature' && <SignatureInput t={t} value={value} label={label} onChange={onChange} disabled={disabled} />}
      {missing && <p className="mt-1 text-sm font-semibold text-red-700">{t('quitus.missing')}</p>}
    </div>
  );
}

export function FieldAnswer({ t, locale, item, value, api }) {
  const empty = <span className="text-slate-500">{t('quitus.noAnswer')}</span>;
  return (
    <div>
      <dt className="text-[13px] text-slate-600">{item.label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm font-semibold text-slate-950">
        {item.type === 'photo'
          ? (value?.length ? <span className="flex flex-wrap gap-2">{value.map((photo, index) => <Photo key={photo.id} photo={photo} api={api} label={`${item.label} ${index + 1}`} />)}</span> : empty)
          : item.type === 'signature'
            ? (value ? <img src={value} alt={item.label} className="h-24 max-w-full object-contain" /> : empty)
            : answerText(item, value, t, locale)}
      </dd>
    </div>
  );
}
