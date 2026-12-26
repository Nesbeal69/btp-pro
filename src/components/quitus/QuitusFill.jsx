// Remplir, faire signer ou consulter un quitus. Quitter l'écran enregistre le brouillon s'il a changé.
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, Camera, Download, Loader2, PenLine, Save } from 'lucide-react';
import ConfirmSheet from '../ConfirmSheet';
import { CANCEL_BUTTON, FOCUS, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../ui/focus';
import { FieldAnswer, FieldInput, INPUT, SignatureInput } from './QuitusFields';
import { blobToDataUrl, readAppLogo } from './quitusImages';
import { cleanHeader, LIMITS, missingFields, newId, photoField, photoPath, photosOf, PLACE_FIELDS, quitusTitle, savedQuitus, shortId, toMillis } from './quitusModel';
import { buildQuitusPdf } from './quitusPdf';

export const errorKey = error => (error?.quitusCode ? `quitus.errors.${error.quitusCode}` : error?.code === 'permission-denied' ? 'quitus.errors.denied' : 'quitus.errors.generic');

export function StatusBadge({ t, status }) {
  const signed = status === 'signed';
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${signed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{t(`quitus.status.${signed ? 'signed' : 'draft'}`)}</span>;
}

export default function QuitusFill({ t, locale, api, db, projectCode, projectName, uid, userName, initial, header = null, headerKnown = true, buildings = [], readOnly, origin = null, onClose, onSaved, onNotify }) {
  const [quitus, setQuitus] = useState(initial);
  const [signerName, setSignerName] = useState(initial.place?.client || '');
  const [signerTouched, setSignerTouched] = useState(false);
  const [signature, setSignature] = useState('');
  const [showMissing, setShowMissing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [photosTaken, setPhotosTaken] = useState([]);
  const buildingsId = useId();
  const latest = useRef(initial);
  const dirty = useRef(false);
  const saving = useRef(null);
  const progress = useRef(null);
  progress.current ||= { revision: initial.revision, uploaded: new Set(), photos: photosOf(initial).map(photo => photo.path) };
  const locked = readOnly || quitus.status === 'signed';

  // `prefill` : contenu proposé d'office, qui ne suffit pas à enregistrer un brouillon.
  const change = (update, prefill = false) => {
    const next = update(latest.current);
    latest.current = next;
    if (!prefill) dirty.current = true;
    setQuitus(next);
  };
  const setAnswer = (id, value, prefill) => change(current => {
    const answer = typeof value === 'function' ? value(current.answers[id]) : value;
    return {
      ...current,
      answers: { ...current.answers, [id]: Array.isArray(answer) ? answer.map(photo => (photo.path ? photo : { ...photo, path: photoPath(projectCode, current.id, photo.id) })) : answer },
    };
  }, prefill);

  // Un enregistrement à la fois : le suivant attend, sinon la révision serait dépassée.
  const save = useCallback(signing => {
    const run = async () => {
      if (!signing && !dirty.current) return;
      dirty.current = false;
      const sent = latest.current;
      const before = progress.current.revision;
      try {
        await api.saveQuitus(db, { projectCode, quitus: sent, progress: progress.current, uid, userName, signing });
        onSaved(savedQuitus(sent, progress.current.revision, signing ? { status: 'signed', signerName: signing.signerName.trim(), signature: signing.signature, signedAt: new Date(), signedBy: uid, ...(signing.header ? { header: signing.header } : {}) } : {}));
      } catch (failure) {
        dirty.current = true;
        // Coupure en cours d'envoi : la première étape a pu être enregistrée.
        if (progress.current.revision > before) onSaved(savedQuitus(sent, progress.current.revision));
        throw failure;
      }
    };
    saving.current = (saving.current || Promise.resolve()).catch(() => {}).then(run);
    return saving.current;
  }, [api, db, projectCode, uid, userName, onSaved]);

  // Changement d'onglet sans passer par « Retour » : le brouillon part quand même.
  const leave = useRef(null);
  useEffect(() => {
    leave.current = () => {
      if (!dirty.current || locked) return;
      save(null).then(() => onNotify(t('quitus.draftSaved'), 'success'), failure => {
        console.error('Brouillon de quitus non enregistré :', failure);
        onNotify(t(errorKey(failure)), 'error');
      });
    };
  });
  useEffect(() => {
    const warn = event => { if (dirty.current) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); leave.current(); };
  }, []);

  const act = async (kind, action) => {
    setBusy(kind);
    setError('');
    try { await action(); } catch (failure) {
      console.error('Quitus :', failure);
      setError(t(errorKey(failure)));
    } finally { setBusy(''); }
  };
  // Jamais enregistré (pré-rempli ou vierge) : le bouton l'enregistre même sans modification.
  const saveDraft = () => act('save', async () => { if (!progress.current.revision) dirty.current = true; await save(null); onNotify(t('quitus.draftSaved'), 'success'); });
  const close = () => {
    if (locked || !dirty.current) { onClose(); return; }
    act('save', async () => { await save(null); onNotify(t('quitus.draftSaved'), 'success'); onClose(); });
  };
  const askSignature = () => {
    setShowMissing(true);
    const missing = missingFields(latest.current);
    if (missing.length) {
      setError(t('quitus.errors.missing', { count: missing.length }));
      document.querySelector(`[data-quitus-field="${missing[0].id}"]`)?.scrollIntoView({ block: 'center' });
      return;
    }
    if (!signerName.trim()) { setError(t('quitus.errors.signerName')); return; }
    if (!signature) { setError(t('quitus.errors.signature')); return; }
    // Dossier non chargé : l'en-tête à figer est inconnu.
    if (!headerKnown) { setError(t('quitus.errors.load')); return; }
    setError('');
    setConfirming(true);
  };
  const sign = () => act('sign', async () => {
    try {
      const snapshot = cleanHeader(header);
      await save({ signerName, signature, header: snapshot });
      onNotify(t('quitus.signedDone'), 'success');
      setQuitus({ ...latest.current, status: 'signed', signerName: signerName.trim(), signature, signedAt: new Date(), ...(snapshot ? { header: snapshot } : {}) });
      window.scrollTo(0, 0);
    } finally { setConfirming(false); }
  });
  const download = () => act('pdf', async () => {
    // Signé : en-tête figé à la signature. Brouillon : en-tête actuel du dossier.
    const pdfHeader = quitus.status === 'signed' ? quitus.header : header;
    const doc = await buildQuitusPdf({
      quitus, header: pdfHeader, logo: pdfHeader?.logo ? await api.readLogo(pdfHeader.logo) : null, appLogo: pdfHeader?.hideFooter === true ? null : await readAppLogo(), projectName, t, locale, readImage: async photo => blobToDataUrl(photo.blob || await api.readPhoto(photo.path)),
    });
    const name = quitusTitle(quitus).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60);
    doc.save(`quitus-${name || 'document'}.pdf`);
  });

  // Copie des photos de la réclamation dans ce quitus : elles sont figées avec lui à la signature.
  const originPhotos = locked || !origin ? [] : [
    { id: 'report', label: 'quitus.takePhoto', photo: origin.reportPhoto },
    { id: 'visit', label: 'quitus.takeVisitPhoto', photo: origin.photo },
  ].flatMap(source => {
    const target = source.photo && photoField(quitus, source.photo.after);
    return target ? [{ ...source, target, taken: photosTaken.includes(source.id) }] : [];
  })
    // Brouillon repris : la photo du signalement y est sans doute déjà si « Photos avant » est rempli.
    .filter(source => source.id !== 'report' || source.taken || !quitus.answers?.[source.target.id]?.length);
  const copyPhoto = async ({ id, photo, target }, prefill) => {
    const blob = photo.blob || await api.readPhoto(photo.path);
    setAnswer(target.id, current => [...(current || []), { id: newId(), blob }].slice(0, LIMITS.photos), prefill);
    setPhotosTaken(current => [...current, id]);
  };
  const takePhoto = source => act('photo', () => copyPhoto(source));

  // Nouveau quitus : la photo du signalement va d'office dans « Photos avant ». Illisible (réseau) : le bouton reste.
  const prefilled = useRef(false);
  useEffect(() => {
    const report = originPhotos.find(source => source.id === 'report');
    if (prefilled.current || initial.revision || !report) return;
    prefilled.current = true;
    act('photo', () => copyPhoto(report, true).catch(failure => console.warn('Photo de la réclamation non reprise :', failure)));
  });

  const missing = new Set(showMissing && !locked ? missingFields(quitus).map(item => item.id) : []);
  const spinner = <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />;
  const pdfButton = (
    <button type="button" disabled={Boolean(busy)} onClick={download} className={quitus.status === 'signed' ? SECONDARY_BUTTON : CANCEL_BUTTON}>
      {busy === 'pdf' ? spinner : <Download className="h-4 w-4" aria-hidden="true" />}{t('quitus.downloadPdf')}
    </button>
  );
  return (
    <section className="mx-auto max-w-3xl space-y-4" data-quitus-fill={quitus.status}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" disabled={Boolean(busy)} onClick={close} className={CANCEL_BUTTON}><ArrowLeft className="h-4 w-4" aria-hidden="true" />{t(origin ? 'quitus.backToComplaint' : 'quitus.back')}</button>
        {pdfButton}
      </div>
      <div>
        <div className="flex flex-wrap items-center gap-2"><h2 className="min-w-0 break-words text-xl font-bold text-slate-950">{locked ? quitusTitle(quitus) : header?.title?.trim() || quitus.formName}</h2><StatusBadge t={t} status={quitus.status} /></div>
        <p className="mt-0.5 text-[13px] tabular-nums text-slate-600" title={quitus.id}>{t('quitus.columns.id')} {shortId(quitus.id)}</p>
        {quitus.status === 'signed' && <p className="mt-1 text-sm text-slate-600">{t('quitus.signedLocked')}</p>}
      </div>

      {origin && !locked && (
        <div data-quitus-origin className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
          <p className="font-bold">{origin.label}</p>
          {origin.observation && <p className="line-clamp-4 whitespace-pre-wrap break-words">{origin.observation}</p>}
          {originPhotos.map(source => (source.taken
            ? <p key={source.id} role="status" className="font-semibold">{t('quitus.photoTaken', { name: source.target.label })}</p>
            : <button key={source.id} type="button" disabled={Boolean(busy)} onClick={() => takePhoto(source)} className={`${CANCEL_BUTTON} mr-2`}>{busy === 'photo' ? spinner : <Camera className="h-4 w-4" aria-hidden="true" />}{t(source.label)}</button>))}
        </div>
      )}

      <div className="app-panel space-y-3 p-4">
        <h3 className="text-base font-bold text-slate-950">{t('quitus.placeTitle')}</h3>
        {locked ? (
          <dl className="grid gap-3 sm:grid-cols-2">
            {PLACE_FIELDS.map(key => <div key={key}><dt className="text-[13px] text-slate-600">{t(`quitus.place.${key}`)}</dt><dd className="break-words text-sm font-semibold text-slate-950">{quitus.place?.[key] || '—'}</dd></div>)}
          </dl>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            <label className="col-span-3 text-sm font-semibold text-slate-800">{t('quitus.titleLabel')}
              <input className={`${INPUT} mt-1 font-normal`} maxLength={LIMITS.title} value={quitus.title} placeholder={t('quitus.titleHint')} onChange={event => change(current => ({ ...current, title: event.target.value }))} />
            </label>
            {PLACE_FIELDS.map(key => (
              <label key={key} className={`text-sm font-semibold text-slate-800 ${key === 'client' ? 'col-span-3' : ''}`}>{t(`quitus.place.${key}`)}
                <input className={`${INPUT} mt-1 font-normal`} maxLength={LIMITS.place} list={key === 'building' ? buildingsId : undefined} value={quitus.place?.[key] || ''} onChange={event => {
                  const { value } = event.target;
                  change(current => ({ ...current, place: { ...current.place, [key]: value } }));
                  if (key === 'client' && !signerTouched) setSignerName(value);
                }} />
              </label>
            ))}
            <datalist id={buildingsId}>{buildings.map(name => <option key={name} value={name} />)}</datalist>
          </div>
        )}
      </div>

      {quitus.sections.map(section => (
        <div key={section.id} className="app-panel space-y-4 p-4">
          <h3 className="text-base font-bold text-slate-950">{section.title}</h3>
          {locked
            ? <dl className="space-y-3">{section.fields.map(item => <FieldAnswer key={item.id} t={t} locale={locale} item={item} value={quitus.answers?.[item.id]} api={api} />)}</dl>
            : section.fields.map(item => <FieldInput key={item.id} t={t} item={item} value={quitus.answers?.[item.id]} api={api} missing={missing.has(item.id)} onChange={value => setAnswer(item.id, value)} />)}
        </div>
      ))}

      {(!locked || quitus.status === 'signed') && (
        <div className="app-panel space-y-3 p-4">
          <h3 className="text-base font-bold text-slate-950">{t('quitus.sign.title')}</h3>
          {quitus.status === 'signed' ? (
            <>
              <img src={quitus.signature} alt={t('quitus.sign.title')} className="h-32 max-w-full object-contain" />
              <p className="text-sm font-semibold text-slate-950">{t('quitus.signedBy', { name: quitus.signerName, date: new Date(toMillis(quitus.signedAt)).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' }) })}</p>
            </>
          ) : (
            <>
              <label className="block text-sm font-semibold text-slate-800">{t('quitus.sign.name')}
                <input className={`${INPUT} mt-1 font-normal`} maxLength={LIMITS.signerName} value={signerName} onChange={event => { setSignerTouched(true); setSignerName(event.target.value); }} />
              </label>
              <p className="text-[13px] text-slate-600">{t('quitus.sign.privacy')}</p>
              <SignatureInput t={t} label={t('quitus.sign.title')} onChange={setSignature} />
            </>
          )}
        </div>
      )}

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      {!locked && (
        <div className="flex flex-wrap justify-end gap-2 *:flex-1 sm:*:flex-none">
          <button type="button" disabled={Boolean(busy)} onClick={saveDraft} className={`app-cancel inline-flex min-h-11 items-center justify-center gap-1.5 px-4 text-sm font-semibold ${FOCUS}`}>{busy === 'save' ? spinner : <Save className="h-4 w-4" aria-hidden="true" />}{t('quitus.saveDraft')}</button>
          <button type="button" disabled={Boolean(busy)} onClick={askSignature} className={PRIMARY_BUTTON}><PenLine className="h-4 w-4" aria-hidden="true" />{t('quitus.sign.action')}</button>
        </div>
      )}
      {confirming && <ConfirmSheet t={t} title={t('quitus.sign.confirmTitle')} body={t('quitus.sign.confirmBody', { name: signerName.trim() })} confirmLabel={t('quitus.sign.action')} busy={busy === 'sign'} onConfirm={sign} onCancel={() => setConfirming(false)} />}
    </section>
  );
}
