// Point d'entrée chargé à la demande (React.lazy) : branche l'accès Firebase sur l'onglet Quitus.
import QuitusTab from './QuitusTab';
import * as api from './quitusApi';

export default function QuitusPanel(props) {
  return <QuitusTab api={api} {...props} />;
}
