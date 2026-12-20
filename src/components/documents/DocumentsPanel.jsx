// Point d'entrée chargé à la demande (React.lazy) : branche l'accès Firebase sur l'onglet Documents.
import DocumentsTab from './DocumentsTab';
import * as api from './documentsApi';

export default function DocumentsPanel(props) {
  return <DocumentsTab api={api} {...props} />;
}
