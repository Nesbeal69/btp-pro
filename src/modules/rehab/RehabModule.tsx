import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, FileUp, LayoutList, ListPlus, QrCode, Wand2, Wrench } from 'lucide-react';
import CreateLogements from './CreateLogements';
import QrLabels from './QrLabels';
import RehabHousingDetail from './RehabHousingDetail';
import RehabHousingList from './RehabHousingList';
import RehabMarketModels from './RehabMarketModels';
import RehabStatsBar from './RehabStatsBar';
import RehabOverview from './RehabOverview';
import { RehabTsView } from './RehabTaskViews';
import RehabTsForm from './RehabTsForm';
import QuitusWorkspace from './QuitusWorkspace';
import QuitusCatalogView from './QuitusCatalogView';
import RehabMigration from './RehabMigration';
import { firestoreMigrationStore } from './firestoreMigration';
import { applyPresetToLogements, PRESETS } from './presets';
import { assignTs } from './tasks';
import { rehabHashId } from './navigation';
import { localRehabStorage, type RehabList, type RehabLists } from './persistence';
import { newId, type Logement, type LogementDraft, type RehabContext, type Tache, type TsScope } from './types';
import './rehab.css';

type Vue = 'accueil' | 'liste' | 'quitus' | 'ts' | 'outils' | 'creer' | 'etiquettes';
type CreationMode = 'import' | 'generer';

interface Props extends RehabContext {
  storageKey?: string;
  canManageQuitusModels?: boolean;
}

function usePersistedList<K extends RehabList>(storage: ReturnType<typeof localRehabStorage>, kind: K, label: string) {
  const [initial] = useState(() => {
    try {
      return { items: storage.read(kind), error: '' };
    } catch {
      return { items: [] as RehabLists[K], error: `Impossible de lire ${label}. Les modifications sont bloquées pour éviter d’écraser les données locales.` };
    }
  });
  const [items, setState] = useState(initial.items);
  const [saveError, setSaveError] = useState(initial.error);
  const latest = useRef(initial.items);

  const setItems = useCallback((update: (previous: RehabLists[K]) => RehabLists[K], requireSave = false) => {
    if (initial.error) throw new Error(initial.error);
    const next = update(latest.current);
    if (!requireSave) {
      latest.current = next;
      setState(next);
    }
    try {
      storage.write(kind, next);
      if (requireSave) {
        latest.current = next;
        setState(next);
      }
      setSaveError('');
      return true;
    } catch {
      setSaveError('Enregistrement local impossible. Les dernières modifications ne sont pas sauvegardées ; vérifiez l’espace disponible.');
      return false;
    }
  }, [initial.error, kind, storage]);

  return { items, setItems, saveError };
}

export default function RehabModule(props: Props) {
  return <RehabWorkspace key={props.storageKey ?? props.chantier} {...props} />;
}

function RehabWorkspace({ chantier, operateur, storageKey, canManageQuitusModels = false }: Props) {
  const ctx = useMemo<RehabContext>(() => ({ chantier, operateur }), [chantier, operateur]);
  const storage = useMemo(() => localRehabStorage(localStorage, storageKey ?? chantier), [storageKey, chantier]);
  const { items: logements, setItems: setLogements, saveError } = usePersistedList(storage, 'logements', 'les logements');
  const { items: customModels, setItems: setCustomModels, saveError: modelsError } = usePersistedList(storage, 'presets', 'les modèles Marché');
  const { items: quitusModels, setItems: setQuitusModels, saveError: quitusModelsError } = usePersistedList(storage, 'quitusModels', 'les modèles de quitus');
  const models = [...PRESETS, ...customModels];
  const [vue, setVue] = useState<Vue>('accueil');
  const [creationMode, setCreationMode] = useState<CreationMode>('import');
  const [ouvertId, setOuvertId] = useState<string | null>(() => rehabHashId(window.location.hash));
  const [qrId, setQrId] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [batiment, setBatiment] = useState('');
  const [status, setStatus] = useState('');
  const [aleasOnly, setAleasOnly] = useState(false);
  const [photosOnly, setPhotosOnly] = useState(false);
  const [unsignedOnly, setUnsignedOnly] = useState(false);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [showPreset, setShowPreset] = useState(false);
  const [showTs, setShowTs] = useState(false);
  const [quitusFilter, setQuitusFilter] = useState<'' | 'a-signer'>('');
  const [quitusViewKey, setQuitusViewKey] = useState(0);
  const [quitusPage, setQuitusPage] = useState<{ logementId: string; tacheId: string; mode: 'config' | 'remplir' | 'signer' | 'consulter' } | null>(null);

  useEffect(() => {
    const onHash = () => {
      const id = rehabHashId(window.location.hash);
      setOuvertId(id);
      if (id) { setQuitusPage(null); setShowTs(false); }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const ouvrir = (id: string | null) => {
    if (id) window.location.hash = `rehab=${encodeURIComponent(id)}`;
    else history.replaceState(null, '', window.location.pathname + window.location.search);
    setOuvertId(id);
  };

  const afficher = (next: Vue) => {
    setQuitusPage(null);
    if (ouvertId) ouvrir(null);
    setVue(next);
    setShowTs(false);
    setShowPreset(false);
  };

  const ouvrirParc = (avecPhotos = false) => {
    afficher('liste');
    setRecherche('');
    setBatiment('');
    setStatus('');
    setAleasOnly(false);
    setUnsignedOnly(false);
    setPhotosOnly(avecPhotos);
  };
  const ouvrirQuitus = (filter: '' | 'a-signer' = '') => {
    afficher('quitus');
    setQuitusFilter(filter);
    setQuitusViewKey((key) => key + 1);
  };

  const ajouter = (drafts: LogementDraft[]) => {
    setLogements((previous) => {
      const cle = (draft: LogementDraft) => [draft.batiment, draft.cage, draft.etage, draft.numero].join('|').toLowerCase();
      const existants = new Set(previous.map(cle));
      const nouveaux = drafts.filter((draft) => {
        const key = cle(draft);
        if (existants.has(key)) return false;
        existants.add(key);
        return true;
      }).map<Logement>((draft) => ({ ...draft, id: newId(), taches: [] }));
      return [...previous, ...nouveaux];
    });
    setVue('liste');
  };

  const majLogement = (id: string, fn: (logement: Logement) => Logement, requireSave = false) =>
    setLogements((previous) => previous.map((logement) => logement.id === id ? fn(logement) : logement), requireSave);
  const creerTs = (titre: string, ids: Set<string>, scope: TsScope) =>
    setLogements((previous) => assignTs(previous, ids, titre, scope));
  const majTache = (logementId: string, tacheId: string, fn: (tache: Tache) => Tache, requireSave = false) =>
    majLogement(logementId, (logement) => ({ ...logement, taches: logement.taches.map((tache) => tache.id === tacheId ? fn(tache) : tache) }), requireSave);

  const ouvert = ouvertId ? logements.find((logement) => logement.id === ouvertId) : undefined;
  const quitusLogement = quitusPage ? logements.find((logement) => logement.id === quitusPage.logementId) : undefined;
  const quitusTache = quitusLogement?.taches.find((tache) => tache.id === quitusPage?.tacheId);
  const openQuitus = (logementId: string, tacheId: string, mode: 'config' | 'remplir' | 'signer' | 'consulter') => {
    const tache = logements.find((logement) => logement.id === logementId)?.taches.find((item) => item.id === tacheId);
    setQuitusPage({ logementId, tacheId, mode: mode === 'config' && (tache?.type === 'standard' || !canManageQuitusModels) ? 'remplir' : mode });
  };
  const actionClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50';

  return (
    <div className="mx-auto max-w-6xl space-y-4 text-slate-800">
      <header className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-600 p-2.5 text-white"><Building2 className="h-5 w-5" aria-hidden="true" /></div>
          <div><p className="text-[10px] font-black uppercase tracking-wider text-blue-600">Bâtir+ Pro · Chantier {chantier}</p><h1 className="text-xl font-black tracking-tight text-slate-900">Réhabilitation</h1></div>
        </div>
        <nav aria-label="Vues de réhabilitation" className="flex flex-wrap gap-2">
          {([
            ['accueil', 'Vue d’ensemble'],
            ['liste', 'Parc des logements'],
            ['quitus', 'Quitus'],
            ['ts', 'TS'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => id === 'quitus' ? ouvrirQuitus() : afficher(id)} aria-current={(quitusPage ? id === 'quitus' : vue === id && !ouvertId) ? 'page' : undefined} className={`${actionClass} ${(quitusPage ? id === 'quitus' : vue === id && !ouvertId) ? 'border-blue-200 bg-blue-50 text-blue-700' : ''}`}>{id === 'liste' && <LayoutList className="h-4 w-4" aria-hidden="true" />}{label}</button>
          ))}
          <button type="button" onClick={() => afficher('outils')} aria-current={vue === 'outils' && !ouvertId && !quitusPage ? 'page' : undefined} className={actionClass}><Wrench className="h-4 w-4" aria-hidden="true" />Outils & imports</button>
        </nav>
      </header>
      <div className="print:hidden"><RehabStatsBar logements={logements} onParc={() => ouvrirParc()} onQuitus={() => ouvrirQuitus('a-signer')} onTs={() => afficher('ts')} onPhotos={() => ouvrirParc(true)} /></div>
      {saveError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 print:hidden">{saveError}</p>}
      {modelsError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 print:hidden">{modelsError}</p>}
      {quitusModelsError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 print:hidden">{quitusModelsError}</p>}

      {quitusPage ? quitusLogement && quitusTache ? (
        <QuitusWorkspace key={`${quitusLogement.id}:${quitusTache.id}`} mode={quitusPage.mode} canConfigure={canManageQuitusModels} backLabel={quitusPage.mode === 'signer' ? 'Retour au formulaire' : ouvertId ? 'Retour à la fiche logement' : vue === 'ts' ? 'Retour aux TS' : 'Retour aux quitus'} tache={quitusTache} logement={quitusLogement} logements={logements} ctx={ctx} onChange={(fn, requireSave) => majTache(quitusLogement.id, quitusTache.id, fn, requireSave)} onBack={() => setQuitusPage(quitusPage.mode === 'signer' ? { ...quitusPage, mode: 'remplir' } : null)} onSigner={() => setQuitusPage({ ...quitusPage, mode: 'signer' })} onConfigure={() => setQuitusPage({ ...quitusPage, mode: quitusTache.type === 'standard' || !canManageQuitusModels ? 'remplir' : 'config' })} onSigned={() => setQuitusPage({ ...quitusPage, mode: 'consulter' })} />
      ) : <section role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">La tâche ou le logement est introuvable. <button type="button" onClick={() => setQuitusPage(null)} className="font-bold underline">Retour</button></section>
      : ouvertId ? ouvert ? (
        <RehabHousingDetail key={ouvert.id} logement={ouvert} logements={logements} ctx={ctx} quitusModels={quitusModels} canConfigureQuitus={canManageQuitusModels} backLabel={vue === 'quitus' ? 'Quitus' : vue === 'ts' ? 'TS' : 'Parc des logements'} onBack={() => { ouvrir(null); setShowTs(false); if (vue === 'accueil') setVue('liste'); }} onChange={(fn) => majLogement(ouvert.id, fn)} showTs={showTs} onShowTs={setShowTs} onCreateTs={creerTs} onOpenQuitus={(tacheId, mode) => openQuitus(ouvert.id, tacheId, mode)} onMarketModels={() => { afficher('liste'); setSelection(new Set([ouvert.id])); setShowPreset(true); }} />
      ) : (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p>Logement introuvable sur cet appareil ou dans le chantier actif. Les données sont enregistrées localement.</p><button type="button" onClick={() => { ouvrir(null); setVue('liste'); }} className="mt-2 min-h-10 font-bold underline">Retour au parc</button></section>
      ) : vue === 'accueil' ? (
        <RehabOverview onParc={() => ouvrirParc()} onQuitus={() => ouvrirQuitus()} onTs={() => afficher('ts')} onOutils={() => afficher('outils')} />
      ) : vue === 'outils' ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div><h2 className="text-lg font-black text-slate-900">Outils & imports</h2><p className="mt-1 text-sm text-slate-500">Préparez les logements et les interventions du chantier.</p></div>
          <nav aria-label="Actions de réhabilitation" className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { afficher('creer'); setCreationMode('import'); }} className={actionClass}><FileUp className="h-4 w-4" aria-hidden="true" />Importer CSV / Excel</button>
            <button type="button" onClick={() => { afficher('creer'); setCreationMode('generer'); }} className={actionClass}><Wand2 className="h-4 w-4" aria-hidden="true" />Générer un lot</button>
            <button type="button" onClick={() => { afficher('liste'); setShowPreset(true); }} className={actionClass}><ListPlus className="h-4 w-4" aria-hidden="true" />Modèles Marché</button>
            <button type="button" onClick={() => { afficher('etiquettes'); setQrId(null); }} className={actionClass}><QrCode className="h-4 w-4" aria-hidden="true" />QR codes / Impression</button>
            <button type="button" onClick={() => { afficher('liste'); setShowTs(true); }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-orange-700 px-4 text-xs font-bold text-white hover:bg-orange-800"><ListPlus className="h-4 w-4" aria-hidden="true" />+ Tâche TS</button>
          </nav>
          <RehabMigration projectCode={chantier} canManage={canManageQuitusModels} shared={firestoreMigrationStore} readLocal={() => ({ logements: storage.read('logements'), presets: storage.read('presets'), quitusModels: storage.read('quitusModels') })} />
        </section>
      ) : vue === 'creer' ? (
        <CreateLogements mode={creationMode} onCreate={ajouter} />
      ) : vue === 'etiquettes' ? (
        <QrLabels logements={logements} chantier={chantier} initialLogementId={qrId} />
      ) : vue === 'quitus' ? (
        <QuitusCatalogView key={quitusViewKey} initialStatus={quitusFilter} models={quitusModels} logements={logements} canManage={canManageQuitusModels} onSave={(model) => setQuitusModels((previous) => previous.some((item) => item.id === model.id) ? previous.map((item) => item.id === model.id ? model : item) : [...previous, model], true)} onDelete={(id) => setQuitusModels((previous) => previous.filter((item) => item.id !== id), true)} onOpen={ouvrir} onOpenQuitus={openQuitus} ctx={ctx} />
      ) : vue === 'ts' ? (
        <RehabTsView logements={logements} onOpen={ouvrir} onOpenQuitus={openQuitus} ctx={ctx} canConfigureQuitus={canManageQuitusModels} />
      ) : (
        <div className="space-y-3">
          {showPreset && <RehabMarketModels models={models} customModels={customModels} selectedId={presetId} selectedCount={selection.size} onSelect={setPresetId} onClose={() => setShowPreset(false)}
            onApply={() => {
              const preset = models.find((item) => item.id === presetId);
              if (!preset) return;
              setLogements((previous) => applyPresetToLogements(previous, selection, preset));
              setSelection(new Set());
              setShowPreset(false);
            }}
            onSave={(model) => {
              setCustomModels((previous) => previous.some((item) => item.id === model.id) ? previous.map((item) => item.id === model.id ? model : item) : [...previous, model]);
              setPresetId(model.id);
            }}
            onDelete={(id) => {
              setCustomModels((previous) => previous.filter((item) => item.id !== id));
              setPresetId(PRESETS[0].id);
            }}
          />}
          {showTs && <RehabTsForm logements={logements} onCreate={creerTs} onClose={() => setShowTs(false)} />}
          <RehabHousingList logements={logements} selection={selection} onSelection={setSelection} onOpen={ouvrir} onQr={(id) => { setQrId(id); setVue('etiquettes'); }} recherche={recherche} onRecherche={setRecherche} batiment={batiment} onBatiment={setBatiment} status={status} onStatus={setStatus} aleasOnly={aleasOnly} onAleasOnly={setAleasOnly} photosOnly={photosOnly} onPhotosOnly={setPhotosOnly} unsignedOnly={unsignedOnly} onUnsignedOnly={setUnsignedOnly} />
        </div>
      )}
    </div>
  );
}
