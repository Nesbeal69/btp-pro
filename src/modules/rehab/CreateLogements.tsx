import { useMemo, useRef, useState } from 'react';
import { FileUp, Plus, Wand2 } from 'lucide-react';
import { readSpreadsheetSheets, rowsToDrafts, type CsvPreviewRow, type SpreadsheetSheet } from './csv';
import { validateDraft } from './synoptic';
import type { LogementDraft } from './types';

interface Props {
  onCreate: (drafts: LogementDraft[]) => void;
  mode: 'import' | 'generer';
}

const inputCls = 'min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500';

export default function CreateLogements({ onCreate, mode }: Props) {
  const [batiment, setBatiment] = useState('');
  const [cage, setCage] = useState('');
  const [etage, setEtage] = useState('');
  const [de, setDe] = useState('');
  const [a, setA] = useState('');
  const [typologie, setTypologie] = useState('');
  const [preview, setPreview] = useState<CsvPreviewRow[]>([]);
  const [warn, setWarn] = useState('');
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [sheets, setSheets] = useState<SpreadsheetSheet[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [format, setFormat] = useState<'synoptique' | 'tableau'>('tableau');
  const readId = useRef(0);

  const generated = useMemo<LogementDraft[]>(() => {
    const start = parseInt(de, 10);
    const end = parseInt(a || de, 10);
    if (!batiment.trim() || !etage.trim() || Number.isNaN(start) || Number.isNaN(end) || end < start || end - start > 500)
      return [];
    const width = de.length;
    return Array.from({ length: end - start + 1 }, (_, i) => ({
      batiment: batiment.trim(),
      cage: cage.trim(),
      etage: etage.trim(),
      numero: String(start + i).padStart(width, '0'),
      typologie: typologie.trim(),
      locataire: '',
      telephone: '',
      consignes: '',
    }));
  }, [batiment, cage, etage, de, a, typologie]);

  const showSheet = (sheet: SpreadsheetSheet, index: number) => {
    const result = rowsToDrafts(sheet.rows);
    setSheetIndex(index);
    setPreview(result.preview);
    setFormat(result.format);
    setWarn(result.colonnesInconnues.length ? `Colonnes ignorées : ${result.colonnesInconnues.join(', ')}` : '');
    setError(result.preview.length ? '' : 'Aucune ligne exploitable dans cette feuille.');
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    const id = ++readId.current;
    setPreview([]);
    setWarn('');
    setError('');
    setReading(true);
    setSheets([]);
    try {
      const loaded = await readSpreadsheetSheets(file);
      if (id !== readId.current) return;
      setSheets(loaded);
      showSheet(loaded[0], 0);
    } catch (e) {
      if (id !== readId.current) return;
      setError(e instanceof Error ? e.message : 'Import impossible');
    } finally {
      if (id === readId.current) setReading(false);
    }
  };

  const valid = preview.filter((p) => p.erreurs.length === 0);
  const changeDraft = (rowIndex: number, field: keyof LogementDraft, value: string) => {
    setPreview((previous) => previous.map((item, index) => {
      if (index !== rowIndex) return item;
      const draft = { ...item.draft, [field]: value };
      return { ...item, draft, erreurs: validateDraft(draft), avertissements: draft.cage.trim() ? [] : ['Position sur le palier non reconnue'] };
    }));
  };

  return (
    <div>
      {mode === 'generer' && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h3 className="flex items-center gap-2 text-base font-black text-slate-900"><Wand2 className="h-5 w-5 text-blue-600" /> Générateur de lots</h3>
        <p className="mt-1 text-xs text-slate-500">Créez jusqu’à 501 logements sur un même étage. Les champs marqués * sont obligatoires.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-xs font-bold text-slate-600"><span>Bâtiment *</span><input className={inputCls} placeholder="Ex. A" value={batiment} onChange={(e) => setBatiment(e.target.value)} /></label>
          <label className="space-y-1 text-xs font-bold text-slate-600"><span>Cage</span><input className={inputCls} placeholder="Ex. 1" value={cage} onChange={(e) => setCage(e.target.value)} /></label>
          <label className="space-y-1 text-xs font-bold text-slate-600"><span>Étage *</span><input className={inputCls} placeholder="Ex. 2" value={etage} onChange={(e) => setEtage(e.target.value)} /></label>
          <label className="space-y-1 text-xs font-bold text-slate-600"><span>Typologie</span><input className={inputCls} placeholder="Ex. T3" value={typologie} onChange={(e) => setTypologie(e.target.value)} /></label>
          <label className="space-y-1 text-xs font-bold text-slate-600"><span>Premier numéro *</span><input className={inputCls} inputMode="numeric" placeholder="Ex. 201" value={de} onChange={(e) => setDe(e.target.value)} /></label>
          <label className="space-y-1 text-xs font-bold text-slate-600"><span>Dernier numéro</span><input className={inputCls} inputMode="numeric" placeholder="Facultatif" value={a} onChange={(e) => setA(e.target.value)} /></label>
        </div>
        <button
          type="button"
          disabled={!generated.length}
          onClick={() => {
            onCreate(generated);
            setDe('');
            setA('');
          }}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white disabled:opacity-40"
        >
          <Plus size={18} /> Créer {generated.length || ''} logement(s)
        </button>
      </section>}

      {mode === 'import' && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h3 className="flex items-center gap-2 text-base font-black text-slate-900"><FileUp className="h-5 w-5 text-blue-600" /> Import CSV / Excel</h3>
        <p className="mt-1 text-xs text-slate-500">
          En-têtes reconnus : bâtiment, cage, étage, numéro, typologie, locataire, téléphone, consignes.
        </p>
        <p className="mt-1 text-xs text-slate-500">Tableau à en-têtes ou synoptique par bâtiment et étage. Vérifiez l’aperçu avant validation.</p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          Choisir un fichier
        <input
          type="file"
          accept=".csv,.xlsx,.xls,text/csv"
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="mt-2 block w-full rounded-xl border border-slate-200 p-3 text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-bold file:text-blue-700"
        />
        </label>
        {reading && <p role="status" className="mt-2 text-xs text-slate-500">Lecture du fichier…</p>}
        {sheets.length > 1 && <label className="mt-3 block text-xs font-bold text-slate-600">Feuille à importer
          <select value={sheetIndex} onChange={(event) => {
            const index = Number(event.target.value);
            showSheet(sheets[index], index);
          }} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal">
            {sheets.map((sheet, index) => <option key={sheet.name} value={index}>{sheet.name}</option>)}
          </select>
          <span className="mt-1 block font-normal">Une feuille à la fois ; changer de feuille réinitialise l’aperçu.</span>
        </label>}
        {format === 'synoptique' && preview.length > 0 && <p className="mt-3 rounded-lg bg-blue-50 p-3 text-xs text-blue-800">Synoptique détecté : vérifiez et corrigez le découpage automatique à l’aide du texte d’origine. La cage indique la position sur le palier.</p>}
        {warn && <p className="mt-2 text-xs text-amber-700">{warn}</p>}
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
        {preview.length > 0 && (
          <>
            <div className="mt-3 max-h-64 overflow-auto rounded-lg border">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="sticky top-0 bg-slate-100">
                  <tr>
                    <th className="p-2">L.</th><th className="p-2">Bât.</th><th className="p-2">Cage</th>
                    <th className="p-2">Ét.</th><th className="p-2">N°</th><th className="p-2">Typologie</th><th className="p-2">Locataire</th><th className="p-2">Téléphone</th><th className="p-2">Consignes</th>{format === 'synoptique' && <th className="p-2">Texte d’origine</th>}<th className="p-2">Validation</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((p, index) => (
                    <tr key={`${p.ligne}-${p.colonne ?? 0}`} className={p.erreurs.length ? 'bg-red-50' : ''}>
                      <td className="p-2">{p.ligne}{p.colonne && <span className="block text-slate-500">Col. {p.colonne}</span>}</td>
                      {(['batiment', 'cage', 'etage', 'numero', 'typologie', 'locataire', 'telephone', 'consignes'] as const).map((field) => (
                        <td key={field} className="p-2">
                          {format === 'synoptique' ? <input aria-label={`${field}, ligne ${p.ligne}, colonne ${p.colonne}`} value={p.draft[field]} onChange={(event) => changeDraft(index, field, event.target.value)} className="min-h-9 min-w-24 rounded border border-slate-200 bg-white px-2 text-xs" /> : p.draft[field]}
                        </td>
                      ))}
                      {format === 'synoptique' && <td className="min-w-64 whitespace-pre-wrap p-2 text-slate-600">{p.texteSource}</td>}
                      <td className="p-2"><span className="text-red-600">{p.erreurs.join(', ')}</span>{p.avertissements?.map((message) => <span key={message} className="block text-amber-700">{message}</span>)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              disabled={!valid.length}
              onClick={() => {
                onCreate(valid.map((p) => p.draft));
                setPreview([]);
              }}
              className="mt-3 min-h-11 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white disabled:opacity-40"
            >
              Importer {valid.length} ligne(s) valide(s)
              {valid.length < preview.length ? ` (${preview.length - valid.length} ignorée(s))` : ''}
            </button>
          </>
        )}
      </section>}
    </div>
  );
}
