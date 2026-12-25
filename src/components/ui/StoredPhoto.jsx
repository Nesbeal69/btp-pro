import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { FOCUS } from './focus';

// Vignette d'une photo choisie (`blob`) ou enregistrée (`path`, lue par `read` à l'affichage). Un clic l'ouvre en grand.
export default function StoredPhoto({ blob, path, read, label, onRemove, removeLabel }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    let created = '';
    (blob ? Promise.resolve(blob) : read(path)).then(data => {
      if (!current) return;
      created = URL.createObjectURL(data);
      setUrl(created);
    }).catch(error => { console.error('Photo illisible :', error); if (current) setFailed(true); });
    return () => { current = false; if (created) URL.revokeObjectURL(created); };
  }, [read, blob, path]);
  return (
    <span className="relative block h-28 w-28 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
      {url
        ? <a href={url} target="_blank" rel="noreferrer" className={FOCUS}><img src={url} alt={label} className="h-full w-full object-cover" /></a>
        : <span className="flex h-full items-center justify-center text-slate-500">{failed ? <X className="h-5 w-5" aria-label={label} /> : <Loader2 className="h-5 w-5 animate-spin" aria-label={label} />}</span>}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={removeLabel} title={removeLabel} className={`absolute right-0 top-0 flex h-10 w-10 items-center justify-center rounded-bl-lg bg-white/90 text-red-700 ${FOCUS}`}>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </span>
  );
}
