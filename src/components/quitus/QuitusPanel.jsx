// Point d'entrée chargé à la demande (React.lazy) : branche l'accès Firebase sur l'onglet Quitus.
import { useQuitusColumns } from '../../hooks/useQuitusColumns';
import QuitusTab from './QuitusTab';
import * as api from './quitusApi';

export default function QuitusPanel({ savedColumns, saveColumns, ...props }) {
  const { folders, save } = useQuitusColumns({ uid: props.uid, remote: savedColumns, saveRemote: saveColumns });
  return <QuitusTab api={api} columns={folders} onSaveColumns={save} {...props} />;
}
