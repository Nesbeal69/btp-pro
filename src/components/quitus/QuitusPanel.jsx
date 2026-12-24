// Point d'entrée chargé à la demande (React.lazy) : branche l'accès Firebase sur l'onglet Quitus.
import { useQuitusColumns } from '../../hooks/useQuitusColumns';
import QuitusTab from './QuitusTab';
import * as api from './quitusApi';

export default function QuitusPanel({ savedColumns, saveColumns, saveTemplate, ...props }) {
  const { folders, save } = useQuitusColumns({ uid: props.uid, remote: savedColumns, saveRemote: saveColumns });
  // Une écriture par modèle enregistré ou supprimé (`template` null). Hors ligne : refusé avec un message, sans attente.
  const onSaveTemplate = async (id, template) => { api.requireNetwork(); await saveTemplate(id, template); };
  return <QuitusTab onSaveTemplate={onSaveTemplate} api={api} columns={folders} onSaveColumns={save} {...props} />;
}
