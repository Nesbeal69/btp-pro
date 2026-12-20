import { useEffect, useId, useRef, useState } from 'react';
import { Check, Loader2, Pencil } from 'lucide-react';
import { Sheet } from './ui/Sheet';
import { ChantierDateFields, ChantierExportFields, ChantierIdentityFields } from './ChantierDetailsFields';
import { chantierDetailsFromProject, fieldErrors, parseChantierDetails } from '../utils/chantierDetails';

// Modification des informations du chantier par l'administrateur (Cloud Function updateChantierDetails).
// `loadPrivateDetails()` : client et référence interne, lisibles par l'administrateur seulement.
export default function EditChantierDetailsSheet({ t, project, loadPrivateDetails, onSave, onClose, onNotify }) {
  const formId = useId();
  const [values, setValues] = useState(() => chantierDetailsFromProject(project));
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  // Lecture impossible : enregistrer effacerait le client et la référence, on bloque donc l'envoi.
  const [loadFailed, setLoadFailed] = useState(false);
  const loadRef = useRef(loadPrivateDetails);
  const tRef = useRef(t);

  // Lecture unique à l'ouverture : seuls le client et la référence sont complétés.
  useEffect(() => {
    let active = true;
    loadRef.current()
      .then(privateDetails => {
        if (!active) return;
        const { clientName, reference } = chantierDetailsFromProject({}, privateDetails);
        setValues(current => ({ ...current, clientName, reference }));
      })
      .catch(error => {
        console.error('Erreur lecture des informations réservées :', error);
        if (!active) return;
        setLoadFailed(true);
        setFormError(tRef.current('projectForm.errors.loadFailed'));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const submit = async event => {
    event.preventDefault();
    if (busy || loading || loadFailed) return;
    const details = parseChantierDetails(values);
    const nextErrors = fieldErrors(details.errors);
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    try {
      await onSave(details.values);
      onNotify?.(t('projectForm.saved'), 'success');
      onClose();
    } catch (error) {
      console.error('Erreur enregistrement des informations du chantier :', error);
      const serverErrors = fieldErrors(error?.details?.errors);
      if (Object.keys(serverErrors).length) setErrors(serverErrors);
      else setFormError(t('projectForm.errors.saveFailed'));
      setBusy(false);
    }
  };

  return (
    <Sheet
      placement="wide"
      tone="brand"
      icon={Pencil}
      title={t('projectForm.editTitle')}
      subtitle={t('projectForm.editSubtitle')}
      closeLabel={t('common.close')}
      onClose={() => { if (!busy) onClose(); }}
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" disabled={busy} onClick={onClose}
            className="min-h-11 rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800 disabled:opacity-60">
            {t('common.cancel')}
          </button>
          <button type="submit" form={formId} disabled={busy || loading || loadFailed}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-5 py-2 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-700 hover:to-emerald-600 disabled:opacity-60 disabled:shadow-none">
            {busy
              ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              : <Check className="h-4 w-4" strokeWidth={2.75} aria-hidden="true" />}
            {busy ? t('common.saving') : t('common.save')}
          </button>
        </div>
      )}
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
        <fieldset disabled={busy || loading} className="space-y-4">
          <ChantierIdentityFields t={t} values={values} onChange={setValues} errors={errors} />
          <ChantierDateFields t={t} values={values} onChange={setValues} errors={errors} />
          <ChantierExportFields t={t} values={values} onChange={setValues} errors={errors} />
        </fieldset>
        {formError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{formError}</p>}
      </form>
    </Sheet>
  );
}

