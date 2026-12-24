// En-tête du PDF : réglages dans l'éditeur du dossier, et aperçu.
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { CANCEL_BUTTON, FOCUS, SECONDARY_BUTTON } from '../ui/focus';
import { INPUT } from './QuitusFields';
import { blobToDataUrl, logoToJpeg } from './quitusImages';
import { HEADER_LIMITS, headerLines } from './quitusModel';

const LOGO_TYPES = 'image/png,image/jpeg,image/webp';

// Logo choisi mais pas encore envoyé (`logoBlob`), ou déjà dans Storage (`logo`). state : '', 'loading', 'ready', 'missing'.
function useLogo(api, header) {
  const [result, setResult] = useState({ source: null, url: '' });
  const source = header?.logoBlob || header?.logo || null;
  useEffect(() => {
    if (!source) return undefined;
    let current = true;
    (typeof source === 'string' ? api.readLogo(source) : blobToDataUrl(source))
      .catch(error => { console.error('Logo illisible :', error); return null; })
      .then(url => { if (current) setResult({ source, url }); });
    return () => { current = false; };
  }, [api, source]);
  if (!source) return { state: '', url: '' };
  if (result.source !== source) return { state: 'loading', url: '' };
  return { state: result.url ? 'ready' : 'missing', url: result.url };
}

// `makeLogoPath()` : nouveau chemin Storage à chaque image, car un quitus signé peut encore utiliser l'ancienne.
export function HeaderEditor({ t, api, header, folderName, makeLogoPath, onChange, onRemove }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const logo = useLogo(api, header);
  const pick = async file => {
    setBusy(true);
    setError('');
    try {
      onChange({ logoBlob: await logoToJpeg(file), logo: makeLogoPath() });
    } catch (failure) {
      console.error('Logo refusé :', failure);
      setError(t('quitus.errors.logo'));
    } finally { setBusy(false); }
  };
  const field = (key, { rows = 0, type = 'text', placeholder, wide = false } = {}) => {
    const Tag = rows ? 'textarea' : 'input';
    return (
      <label key={key} className={`block text-sm font-semibold text-slate-800 ${wide ? 'sm:col-span-2' : ''}`}>{t(`quitus.header.${key}`)}
        <Tag {...(rows ? { rows } : { type })} maxLength={HEADER_LIMITS[key]} value={header?.[key] || ''} placeholder={placeholder} onChange={event => onChange({ [key]: event.target.value }, key)} className={`${INPUT} mt-1 font-normal`} />
      </label>
    );
  };
  return (
    <section className="app-panel space-y-4 p-4" data-quitus-header-editor>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-950">{t('quitus.header.card')}</h3>
          <p className="text-[13px] text-slate-600">{t('quitus.header.hint')}</p>
        </div>
        <button type="button" onClick={onRemove} aria-label={t('quitus.header.remove')} title={t('quitus.header.remove')} className={`app-icon ${FOCUS}`}><Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" /></button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {logo.state && (
          <div className="flex h-20 w-40 items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-center text-[13px] text-slate-600">
            {logo.state === 'ready' ? <img src={logo.url} alt={t('quitus.header.logo')} className="max-h-full max-w-full object-contain" />
              : logo.state === 'loading' ? <Loader2 className="h-5 w-5 animate-spin" aria-label={t('quitus.loading')} /> : t('quitus.header.logoMissing')}
          </div>
        )}
        <input ref={fileRef} type="file" accept={LOGO_TYPES} hidden aria-hidden="true" tabIndex={-1} onChange={event => { const [file] = event.target.files; event.target.value = ''; if (file) pick(file); }} />
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={SECONDARY_BUTTON}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}{t(logo.state ? 'quitus.header.replaceLogo' : 'quitus.header.addLogo')}
        </button>
        {logo.state && <button type="button" disabled={busy} onClick={() => onChange({ logoBlob: undefined, logo: '' })} className={CANCEL_BUTTON}><Trash2 className="h-4 w-4 text-red-700" aria-hidden="true" />{t('quitus.header.removeLogo')}</button>}
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {field('company', { wide: true })}
        {field('address', { rows: 2, wide: true })}
        {field('phone', { type: 'tel' })}
        {field('email', { type: 'email' })}
        {field('siret')}
        {field('extra', { rows: 2, wide: true, placeholder: t('quitus.header.extraHint') })}
        {field('title', { wide: true, placeholder: folderName })}
        {field('intro', { rows: 2, wide: true })}
      </div>
      <div className="space-y-2">
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
          <input type="checkbox" checked={header?.hideFooter !== true} onChange={event => onChange({ hideFooter: !event.target.checked })} className={`h-4 w-4 accent-blue-600 ${FOCUS}`} />{t('quitus.header.showFooter')}
        </label>
        {header?.hideFooter !== true && field('footer', { rows: 2 })}
      </div>
    </section>
  );
}

// Même ordre que quitusPdf.js : logo et entreprise, filet, titre, sous-titre.
export function HeaderPreview({ t, api, header, folderName }) {
  const logo = useLogo(api, header);
  const [company, ...lines] = headerLines(header, t);
  const hasTop = Boolean(logo.state && logo.state !== 'missing') || company !== undefined;
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3" data-quitus-header-preview>
      {hasTop && (
        <div className="flex items-start justify-between gap-3 border-b border-slate-300 pb-2">
          {logo.url && <img src={logo.url} alt={t('quitus.header.logo')} className="max-h-12 max-w-[40%] object-contain" />}
          {company !== undefined && (
            <div className={`min-w-0 flex-1 break-words text-[11px] leading-4 text-slate-700 ${logo.url ? 'text-right' : ''}`}>
              {[company, ...lines].map((line, index) => <p key={index} className={line.bold ? 'text-xs font-bold text-slate-950' : ''}>{line.text}</p>)}
            </div>
          )}
        </div>
      )}
      <p className="break-words text-sm font-bold text-slate-950">{header?.title?.trim() || folderName || t('quitus.editor.namePlaceholder')}</p>
      {header?.intro?.trim() && <p className="whitespace-pre-line break-words text-xs text-slate-700">{header.intro.trim()}</p>}
    </div>
  );
}
