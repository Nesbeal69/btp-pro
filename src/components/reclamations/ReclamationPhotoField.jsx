// Photo facultative d'une réclamation : à sa création (problème constaté) ou à sa mise à jour (intervention).
// `photo` ({ id, blob }) appartient à l'écran parent, qui l'envoie. `onBusy` : photo en préparation, pas encore choisie.
import { useId, useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { photoToJpeg } from '../quitus/quitusImages';
import { CANCEL_BUTTON, SECONDARY_BUTTON } from '../ui/focus';
import StoredPhoto from '../ui/StoredPhoto';

export default function ReclamationPhotoField({ t, photo, label, labelClass = '', disabled = false, onChange, onBusy }) {
  const id = useId();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pick = async file => {
    if (!file) return;
    setBusy(true);
    onBusy(true);
    setError('');
    try { onChange({ id: globalThis.crypto.randomUUID(), blob: await photoToJpeg(file) }); } catch (failure) {
      console.error('Photo refusée :', failure);
      setError(t('complaints.photoError'));
    } finally { setBusy(false); onBusy(false); }
  };
  return (
    <div className="space-y-2">
      <p id={id} className={labelClass}>{t('complaints.photoOptional')}</p>
      {photo && <StoredPhoto blob={photo.blob} label={label} removeLabel={t('complaints.removePhoto')} onRemove={disabled ? null : () => onChange(null)} />}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={event => { pick(event.target.files[0]); event.target.value = ''; }} />
      <button type="button" aria-describedby={id} disabled={disabled || busy} onClick={() => fileRef.current.click()} className={photo ? CANCEL_BUTTON : SECONDARY_BUTTON}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}{t(photo ? 'complaints.replacePhoto' : 'complaints.addPhoto')}
      </button>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}
