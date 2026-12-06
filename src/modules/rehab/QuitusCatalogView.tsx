import { useState } from 'react';
import { ArrowLeft, Building2, FileText } from 'lucide-react';
import { caseOptions, DEFAULT_QUITUS_MODELE } from './quitus';
import { copyModel, quitusGroups, recordCounts } from './quitusCatalogData';
import QuitusDownloadButton from './QuitusDownloadButton';
import QuitusModels from './QuitusModels';
import { newId, TYPE_LABELS, type Logement, type QuitusModele, type RehabContext } from './types';

interface Props {
  models: QuitusModele[];
  logements: Logement[];
  canManage: boolean;
  initialStatus: '' | 'a-signer';
  ctx: RehabContext;
  onSave: (model: QuitusModele) => boolean;
  onDelete: (id: string) => boolean;
  onOpen: (id: string) => void;
  onOpenQuitus: (logementId: string, tacheId: string, mode: 'config' | 'remplir' | 'signer' | 'consulter') => void;
}

const button = 'min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700';
const input = 'min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700';
const back = 'inline-flex min-h-10 items-center gap-2 text-xs font-bold text-blue-700';
const countsText = (records: ReturnType<typeof quitusGroups>[number]['records']) => {
  const counts = recordCounts(records);
  return `${counts.enregistrés} enregistrement${counts.enregistrés > 1 ? 's' : ''} · ${counts.signés} signé${counts.signés > 1 ? 's' : ''} · ${counts.vierges} à remplir`;
};

export default function QuitusCatalogView({ models, logements, canManage, initialStatus, ctx, onSave, onDelete, onOpen, onOpenQuitus }: Props) {
  const [editor, setEditor] = useState<QuitusModele | null>(null);
  const [groupId, setGroupId] = useState<string | null | undefined>(undefined);
  const [building, setBuilding] = useState<string | null>(null);
  const [status, setStatus] = useState<'' | 'a-signer' | 'signe'>(initialStatus);
  const [query, setQuery] = useState('');
  const [task, setTask] = useState('');
  const [type, setType] = useState('');
  const [rights, setRights] = useState(false);
  const [error, setError] = useState('');
  const [sourceId, setSourceId] = useState('');
  const groups = quitusGroups(logements, models);
  const group = groups.find((item) => item.id === groupId);
  const sources = logements.flatMap((logement) => logement.taches.flatMap((tache) => [
    { kind: 'brouillon', label: 'Brouillon', sections: tache.quitusBrouillon?.sections },
    { kind: 'signe', label: 'Signé', sections: tache.quitus?.contenu?.sections },
  ].filter((version) => version.sections?.length).map((version) => ({
    id: JSON.stringify([logement.id, tache.id, version.kind]),
    label: `Bât. ${logement.batiment} · Log. ${logement.numero} · ${tache.titre} · ${version.label}`,
    sections: version.sections ?? [],
  }))));
  const source = sources.find((item) => item.id === sourceId);
  if (editor && canManage) return <QuitusModels key={editor.id} initial={editor} onSave={onSave} onCancel={() => setEditor(null)} />;
  const visible = (group?.records ?? []).filter((record) => !status || (status === 'signe' ? record.kind === 'signe' : record.kind !== 'signe'));
  const buildings = [...new Set(visible.map(({ logement }) => logement.batiment))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  const inBuilding = visible.filter(({ logement }) => logement.batiment === building);
  const tasks = [...new Set(inBuilding.filter(({ tache }) => !type || tache.type === type).map(({ tache }) => tache.titre))].sort((a, b) => a.localeCompare(b, 'fr'));
  const filtered = inBuilding.filter(({ logement, tache }) => (!type || tache.type === type) && (!task || tache.titre === task) && [logement.numero, logement.locataire, logement.cage, logement.etage, tache.titre].join(' ').toLocaleLowerCase('fr').includes(query.trim().toLocaleLowerCase('fr')));
  const housing = [...new Set(filtered.map(({ logement }) => logement.id))];
  return <section className="space-y-4">
    {groupId === undefined ? <>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-black text-slate-900">Formulaires de quitus</h2><p className="text-sm text-slate-500">Modèles et enregistrements du chantier sur cet appareil.</p></div>{canManage && <button type="button" className="min-h-11 rounded-xl bg-blue-700 px-4 text-xs font-bold text-white" onClick={() => setEditor({ id: newId(), nom: '', sections: [] })}>+ Créer un formulaire</button>}</div>
      {canManage && <div className="rounded-xl border border-slate-200 bg-white p-3"><label className="block text-xs font-bold text-slate-700">Créer un modèle depuis un quitus existant<select value={sourceId} onChange={(event) => setSourceId(event.target.value)} className={`${input} mt-2 font-normal`}><option value="">Choisir un quitus</option>{sources.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><p className="mt-1 text-xs text-slate-500">La structure est copiée sans réponses, photos ni signatures.</p><button type="button" disabled={!source} className={`${button} mt-2 disabled:opacity-40`} onClick={() => {
        if (!source) return;
        setEditor({ id: newId(), nom: 'Modèle issu d’un quitus', sections: source.sections.map((section) => ({ id: newId(), titre: section.titre, champs: section.champs.map((champ) => ({ id: newId(), type: champ.type, libelle: champ.libelle, ...(champ.type === 'choix' && champ.options ? { options: [...champ.options] } : {}), ...(champ.type === 'case' ? { caseLabels: [...caseOptions(champ).labels] } : {}) })) })) });
        setSourceId('');
      }}>Réutiliser la structure</button></div>}
      {status && <p className="rounded-lg bg-amber-50 p-3 text-xs font-semibold text-amber-900">Filtre actif dans les bâtiments : quitus à signer. <button type="button" className="underline" onClick={() => setStatus('')}>Afficher tous les statuts</button></p>}
      <div className="space-y-2">{groups.map((item) => <article key={item.id ?? 'unknown'} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-start gap-3"><div className="rounded-lg bg-blue-50 p-2 text-blue-700"><FileText className="h-5 w-5" aria-hidden="true" /></div><div><h3 className="font-bold text-slate-900">{item.name}{item.id === DEFAULT_QUITUS_MODELE.id && ' · Par défaut'}</h3><p className="mt-1 text-xs text-slate-500">{countsText(item.records)}</p></div></div>
        <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={() => { setGroupId(item.id); setBuilding(null); setQuery(''); setTask(''); setType(''); }}>Ouvrir / Bâtiments</button>
          {canManage && item.model && <><button type="button" className={button} onClick={() => setEditor(copyModel(item.model!))}>Dupliquer</button>{item.id !== DEFAULT_QUITUS_MODELE.id && <><button type="button" className={button} onClick={() => setEditor(item.model!)}>Modifier</button><button type="button" className={`${button} text-red-700`} onClick={() => {
            if (!window.confirm(`Supprimer le modèle « ${item.name} » ? Les quitus déjà assignés seront conservés.`)) return;
            try { if (!onDelete(item.id!)) setError('Impossible de supprimer le modèle. Vérifiez le stockage local.'); else setError(''); } catch (error) { setError(error instanceof Error ? error.message : 'Impossible de supprimer le modèle.'); }
          }}>Supprimer</button></>}</>}
          <button type="button" className={button} onClick={() => setRights(!rights)}>Droits</button>
        </div></article>)}</div>
      {rights && <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Les gestionnaires peuvent créer, modifier, dupliquer et supprimer les modèles. Les utilisateurs ayant accès au module peuvent remplir, signer et exporter les quitus. Ces restrictions d’interface ne sont pas un contrôle d’accès serveur ; les données sont locales à cet appareil.</div>}
      <p className="text-xs text-slate-500">Un brouillon et un quitus signé conservés simultanément sont comptés séparément. Les tâches vierges sont indiquées à part. Les signatures antérieures sans modèle identifiable figurent dans les quitus historiques.</p>
    </> : !group ? <div role="alert">Formulaire introuvable. <button type="button" className={back} onClick={() => setGroupId(undefined)}>Retour aux formulaires</button></div> : <>
      <button type="button" className={back} onClick={() => building === null ? setGroupId(undefined) : setBuilding(null)}><ArrowLeft className="h-4 w-4" aria-hidden="true" />{building === null ? 'Retour aux formulaires' : 'Retour aux bâtiments'}</button>
      <div><h2 className="text-lg font-black text-slate-900">{group.name}</h2><p className="text-sm text-slate-500">{building === null ? 'Sélectionnez un bâtiment.' : `Bâtiment ${building || 'non renseigné'} · Logements et quitus`}</p></div>
      <label className="block max-w-xs text-xs font-bold text-slate-700">Statut du quitus<select aria-label="Filtrer par statut du quitus" className={`${input} mt-1 font-normal`} value={status} onChange={(event) => { const value = event.target.value; if (value === '' || value === 'a-signer' || value === 'signe') setStatus(value); }}><option value="">Tous les statuts</option><option value="a-signer">À signer</option><option value="signe">Signé</option></select></label>
      {building === null ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{buildings.map((item) => <button key={item || 'empty'} type="button" className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-blue-300" onClick={() => { setBuilding(item); setQuery(''); setTask(''); setType(''); }}><span className="flex items-center gap-2 font-bold text-slate-900"><Building2 className="h-4 w-4 text-blue-700" aria-hidden="true" />Bâtiment {item || 'non renseigné'}</span><span className="mt-2 block text-xs text-slate-500">{countsText(visible.filter(({ logement }) => logement.batiment === item))}</span></button>)}</div> : <>
        <div className="grid gap-2 sm:grid-cols-3"><input className={input} aria-label="Rechercher un logement ou une tâche" placeholder="N° logement, locataire, tâche..." value={query} onChange={(event) => setQuery(event.target.value)} /><select aria-label="Filtrer par type de tâche" value={type} onChange={(event) => { setType(event.target.value); setTask(''); }} className={input}><option value="">Tous les types</option><option value="standard">Marché</option><option value="ts">TS</option><option value="imprevu">Imprévu</option></select><select aria-label="Filtrer par tâche" value={task} onChange={(event) => setTask(event.target.value)} className={input}><option value="">Toutes les tâches</option>{tasks.map((title) => <option key={title} value={title}>{title}</option>)}</select></div>
        {housing.map((id) => {
          const records = filtered.filter(({ logement }) => logement.id === id);
          const logement = records[0].logement;
          return <article key={id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold text-slate-900">Logement {logement.numero || 'non renseigné'}</h3><p className="text-xs text-slate-500">Cage {logement.cage || '—'} · Étage {logement.etage || '—'} · {logement.locataire || 'Locataire non renseigné'}</p></div><button type="button" className={button} onClick={() => onOpen(id)}>Fiche logement</button></div>
            {records.map(({ tache, kind }) => <div key={`${tache.id}:${kind}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3"><div><p className="text-sm font-bold text-slate-800">{tache.titre} · {TYPE_LABELS[tache.type]}</p><p className={`text-xs font-semibold ${kind === 'signe' ? 'text-emerald-700' : 'text-amber-700'}`}>{kind === 'signe' && tache.quitus ? `Signé le ${new Date(tache.quitus.date).toLocaleString('fr-FR')} · ${tache.quitus.signePar}` : kind === 'brouillon' ? 'Brouillon · À signer' : 'Vierge · À signer'}</p>{kind !== 'signe' && tache.quitus && <p className="text-xs text-slate-500">Un quitus signé antérieur est conservé ; le PDF reste celui-ci jusqu’à une nouvelle signature.</p>}</div><div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={() => onOpenQuitus(id, tache.id, kind === 'signe' ? 'consulter' : 'remplir')}>{kind === 'signe' ? 'Consulter' : 'Remplir'}</button><button type="button" className={button} onClick={() => onOpenQuitus(id, tache.id, 'signer')}>Faire signer</button><QuitusDownloadButton tache={tache} logement={logement} ctx={ctx} label={kind !== 'signe' && tache.quitus ? 'PDF signé actuel' : 'Télécharger PDF'} /></div></div>)}
          </article>;
        })}
      </>}
      {(building === null ? !buildings.length : !housing.length) && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">Aucun quitus ne correspond à ces filtres.</p>}
    </>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
  </section>;
}
