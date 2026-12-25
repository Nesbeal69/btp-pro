// Mise à jour d'une réclamation : statut, note, photo facultative et choix de clôture quand un quitus existe.
// `draft` ({ id, status, details, photo }) appartient à App.jsx : il est gardé pendant la signature du quitus.
// `quitusAction` : 'none' (pas d'accès), 'create' ou 'open'.
import { useId, useRef, useState } from 'react';
import { Camera, CheckCircle2, ClipboardSignature, Loader2, PenLine, TriangleAlert } from 'lucide-react';
import { placeName, shortTitle } from '../../utils/reclamationText';
import { quitusState } from '../../utils/reclamationQuitus';
import { photoToJpeg } from '../quitus/quitusImages';
import { CANCEL_BUTTON, FOCUS, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../ui/focus';
import { Sheet } from '../ui/Sheet';
import StoredPhoto from '../ui/StoredPhoto';

const LABEL = 'mb-1.5 block text-sm font-semibold text-slate-800';
const FIELD = `app-field w-full px-3 py-2 text-base md:text-sm ${FOCUS}`;

export default function ReclamationUpdateSheet({ t, item, draft, onChange, quitusAction, onSave, onQuitus, onCancel, onClose }) {
  const id = useId();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(''); // 'photo' ou 'save'
  const [error, setError] = useState('');
  const state = quitusState(item);
  const done = draft.status === 'Fait';
  const askSignature = done && state === 'draft';
  const canQuitus = done && state !== 'signed' && quitusAction !== 'none';
  const spinner = <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />;

  const pick = async file => {
    if (!file) return;
    setBusy('photo');
    setError('');
    try { onChange({ photo: { id: globalThis.crypto.randomUUID(), blob: await photoToJpeg(file) } }); } catch (failure) {
      console.error('Photo refusée :', failure);
      setError(t('complaints.photoError'));
    } finally { setBusy(''); }
  };
  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    if (!draft.details.trim()) { setError(t('complaints.noteRequired')); return; }
    setBusy('save');
    setError('');
    const failure = await onSave();
    if (failure) { setError(failure); setBusy(''); }
  };

  return (
    <Sheet
      placement="center"
      title={t('complaints.updateTitle')}
      subtitle={[placeName(item), shortTitle(item.observation)].filter(Boolean).join(' · ')}
      closeLabel={t('common.close')}
      onClose={() => { if (busy !== 'save') onClose(); }}
      footer={(
        <div className="flex flex-wrap justify-end gap-2" data-complaint-closing={askSignature ? 'choice' : 'save'}>
          {!askSignature && <button type="button" disabled={busy === 'save'} onClick={onCancel} className={CANCEL_BUTTON}>{t('common.cancel')}</button>}
          {canQuitus && (
            <button type="button" disabled={Boolean(busy)} onClick={onQuitus} className={`${askSignature ? PRIMARY_BUTTON : CANCEL_BUTTON} max-sm:order-last max-sm:w-full`}>
              {askSignature ? <PenLine className="h-4 w-4" aria-hidden="true" /> : <ClipboardSignature className="h-4 w-4" aria-hidden="true" />}
              {t(askSignature ? 'complaints.signFirst' : 'complaints.closeWithQuitus')}
            </button>
          )}
          <button type="submit" form={id} disabled={Boolean(busy)} className={`${askSignature ? CANCEL_BUTTON : PRIMARY_BUTTON} max-sm:flex-1`}>
            {busy === 'save' && spinner}{t(busy === 'save' ? 'common.saving' : askSignature ? 'complaints.closeAnyway' : 'complaints.saveUpdate')}
          </button>
        </div>
      )}
    >
      <form id={id} noValidate onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor={`${id}-status`} className={LABEL}>{t('complaints.updateStatus')}</label>
          <select id={`${id}-status`} value={draft.status} onChange={event => onChange({ status: event.target.value })} className={FIELD}>
            <option value="Fait">{t('complaints.optionDone')}</option>
            <option value="Occupant absent">{t('complaints.optionAbsent')}</option>
            <option value="Réintervenir">{t('complaints.revisit')}</option>
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-note`} className={LABEL}>{t('complaints.note')} <span className="text-red-700" aria-hidden="true">*</span></label>
          <textarea id={`${id}-note`} rows={4} aria-required="true" value={draft.details} placeholder={t('complaints.noteHint')} onChange={event => onChange({ details: event.target.value })} className={`${FIELD} resize-none`} />
        </div>
        <div className="space-y-2">
          <p id={`${id}-photo`} className={`${LABEL} mb-0`}>{t('complaints.photoOptional')}</p>
          {draft.photo && <StoredPhoto blob={draft.photo.blob} label={t('complaints.photo')} removeLabel={t('complaints.removePhoto')} onRemove={() => onChange({ photo: null })} />}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={event => { pick(event.target.files[0]); event.target.value = ''; }} />
          <button type="button" aria-describedby={`${id}-photo`} disabled={Boolean(busy)} onClick={() => fileRef.current.click()} className={draft.photo ? CANCEL_BUTTON : SECONDARY_BUTTON}>
            {busy === 'photo' ? spinner : <Camera className="h-4 w-4" aria-hidden="true" />}{t(draft.photo ? 'complaints.replacePhoto' : 'complaints.addPhoto')}
          </button>
        </div>
        {askSignature && (
          <div role="status" className="flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p><strong className="block">{t('complaints.quitusUnsigned')}</strong>{t('complaints.quitusUnsignedHint')}</p>
          </div>
        )}
        {done && state === 'signed' && (
          <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />{t('complaints.quitusReady')}
          </p>
        )}
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      </form>
    </Sheet>
  );
}
