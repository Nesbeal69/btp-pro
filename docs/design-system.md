# BÂTIR+ PRO : système de design « Régulation »

L'application connectée ressemble à un poste de régulation : un fond gris froid, des surfaces blanches, des traits de 1 px, des tableaux denses. Une couleur signale toujours un statut, une urgence ou une action. La vitrine, la connexion et l'onboarding gardent leur propre style.

Les valeurs sont dans `.app-theme` ([src/index.css](../src/index.css)). Les contrastes AA sont testés avec ces valeurs.

## 1. Mini-charte

### Couleurs

| Rôle | Valeur | Emploi |
|---|---|---|
| Fond | `#eef1f7` | Page |
| Surface | `#ffffff` | Tableau, panneau, fenêtre |
| Trait | `#dfe3e8` (`slate-200`) | Bordure de surface, séparateur |
| Trait de contrôle | `#c5ccd5` (`slate-300`) | Champ, choix |
| Texte | `#0e131b` / `#343d4b` / `#465060` | Principal / courant / secondaire |
| Bleu de plan | `#1f4e8c` (`blue-600`) | Action principale, sélection, jour même |
| En-tête de tableau | `#fbfcfe` (`--app-head`) | Titres de colonnes, total |
| Teinte de survol | `#f2f4f8` (`--app-tint`) | Bleu de plan à 6 % sur blanc |
| Orange, ambre | `#d96a14`, `#c98a12` | Urgent, à suivre |
| Vert | `#1d7046` | Validé, libre, actif |
| Rouge | `#b22b23` | Retard, refus, suppression |

Pas de cyan : les classes `cyan-*`, `sky-*` et `indigo-*` suivent le bleu de plan. Pas de dégradé. Seul le haut de l'accueil, bienvenue et résumé du jour (`DaySummary`, classe `.day-summary`) garde, à la demande du client, son bandeau en dégradé bleu nuit et son accent propre : turquoise `#0e7490` sur téléphone, bleu cyan `#0277b6` dès 768 px. Sur tout l'accueil (`.home`), les coins vont jusqu'à 16 px. Réclamations (`.soft-page`) a aussi, à la demande du client, des coins plus doux (12 px au plus) et une ombre plus diffuse. Deux exceptions gardent leurs couleurs propres, toujours avec un libellé : les équipes (`teamTones`) et les catégories de tâches (`planColors`).

### Espacements, rayons, hauteurs

| Élément | Valeur |
|---|---|
| Entre blocs d'une page | 12 px, 16 px dès 768 px |
| Intérieur d'un panneau | 12 à 16 px |
| Rayons | 4 px (icône), 6 px (contrôle), 8 px (surface) |
| Ligne de tableau (`--app-row`) | 44 px au minimum |
| Contrôle à la souris (`--app-control`) | 36 px |
| Contrôle au doigt (`--app-control-touch`) | 44 px, jamais moins de 40 px sous 768 px |
| Action de ligne (`app-icon`) | 32 px à la souris, 44 px au doigt |
| En-tête (`--app-header`) | 52 px |
| Barre latérale (`--app-rail`, `#0d1a2e`) | 60 px repliée (par défaut), 224 px étendue |
| Accueil (`.home`) | 1440 px au plus, centré |

### Micro-relief

Le relief indique ce qui est cliquable. Il reste court et net : ni dégradé, ni effet 3D.

- **Boutons** (`app-key`) : en haut de page, dans une barre ou une fenêtre, bleu plein, texte et icônes blancs ; au survol, bleu plus foncé et montée de 1 px.
- **Boutons d'une ligne, d'une carte ou d'un panneau** (`app-key` aussi) : blanc à contour bleu, `blue-50` au survol. Une seule règle de `src/index.css` s'en charge pour toutes les pages : aucune classe à ajouter.
- **Annuler, fermer** (`app-cancel`, `CANCEL_BUTTON`) : blanc, contour et texte bleus, pour que l'action principale ressorte.
- **Refuser, supprimer, signaler un retard** (`app-danger`, `DANGER_BUTTON`) : rouge sur blanc, jamais bleu, pour éviter une suppression par erreur. Un texte rouge sur `app-key` serait illisible : un test l'interdit.
- **Choix** (`app-choice`, `Segmented`) : blanc au repos, bleu quand il est actif. Une bascule d'affichage (Liste / Grille, Cartes / Liste) prend `quiet` : actif en bleu clair.
- **Actions de ligne** (`app-icon`) : icône bleue sans cadre ; au survol et au focus clavier, contour de 1,5 px `#1f4e8c`, fond `--app-tint`, montée de 1 px.
- **Indicateurs** (`StatStrip`) : une carte par chiffre, trait de 4 px à gauche et icône selon `tone` : `watch` ambre (à suivre), `problem` rouge, `ok` vert (disponible), `info` bleu. Si l'indicateur est cliquable, montée de 1 px au survol.
- **Bouton principal** (`app-cta`) : bleu plein, sans contour ni déplacement.
- **Blocs** (`app-panel`) : ombre `--app-panel-shadow`, `0 4px 12px -2px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.06)`. Les boutons gardent l'ombre courte `--app-shadow`.
- **Blocs cliquables** (`app-panel-action`) : au survol et au focus clavier, contour bleu et reflet bleu sous la carte (`--app-panel-glow`) ; au survol, montée de 2 px. Un bloc non cliquable ne réagit pas.
- **Carte de l'accueil** : son titre (`PanelTitle`) ouvre l'onglet et couvre toute la carte. Les autres boutons de la carte portent `relative z-1` et gardent leur action. Dans « À traiter aujourd'hui », c'est chaque ligne qui ouvre son onglet.
- **Suppression** : même contour bleu, l'icône ou le texte passe en rouge.
- Au doigt, pas d'effet de survol : il resterait affiché après l'appui. Avec « réduire les animations », pas de déplacement.

### Typographie

Mulish, hébergée avec l'application, chiffres tabulaires. Graisses : 650 pour les libellés de boutons (`semibold`), 720 pour les titres (`bold`), 780 pour les chiffres clés (`extrabold`). Chiffres des indicateurs de l'accueil : 40 px, 800 (`black`). Titre de page 20 px gras, 22 px dès 768 px (24 px sur l'accueil), titre de panneau 15 px gras, texte et tableau 13 à 14 px, légende 12 px. Pas de libellé en capitales, pas de texte sous 11 px.

### États

| Classe | Repos | Survol | Appui | Désactivé |
|---|---|---|---|---|
| `app-cta` | `blue-600`, texte blanc | `blue-700` | `blue-800` | `slate-200`, texte `slate-500` |
| `app-key` | `blue-600`, texte blanc, ombre courte | `blue-700`, montée de 1 px | `blue-800` | `slate-100`, texte `slate-500`, sans ombre |
| `app-key` dans une ligne ou une carte | blanc, trait et texte `blue-600` | `blue-50`, montée de 1 px | `blue-100` | comme `app-key` |
| `app-cancel` | blanc, trait et texte `blue-600` | `blue-50`, montée de 1 px | `blue-100` | trait `slate-300`, texte `slate-500` |
| `app-danger` | blanc, trait `red-300`, texte `red-700` | `red-50`, trait `red-600`, montée de 1 px | `red-100` | opacité 60 % |
| `app-choice` | blanc, trait `slate-300`, ombre courte | contour bleu 1,5 px, `--app-tint`, montée de 1 px | `blue-100` | `slate-50`, texte `slate-500`, sans ombre |
| `app-icon` | sans cadre, `blue-600` | contour bleu 1,5 px, `--app-tint`, montée de 1 px | `blue-100` | |
| `app-panel-action` | trait `slate-200`, ombre de bloc | contour bleu, `slate-50`, reflet bleu, montée de 2 px | sans montée | |
| `app-field` | blanc, trait `slate-300` | trait `slate-400` | | `slate-50` |
| Navigation | texte `slate-700`, Accueil teinté | `--app-tint`, texte `blue-600` | actif : fond bleu clair, texte `blue-600` | |

Focus clavier : anneau bleu de 2 px partout (`FOCUS`), en plus du relief sur `app-choice` et `app-icon`.
- **Onglet d'une formule payante** (`PlanLock.jsx`, Outillage et Quitus en Essentiel) : l'onglet reste dans le menu avec un petit cadenas. Il s'ouvre sur une maquette floutée, inerte et sans donnée du chantier, puis sur une fenêtre `Sheet` : prix, trois bénéfices, « Voir les formules » (`app-cta`, seulement pour qui gère l'abonnement) et un retour. L'onglet réel n'est ni monté ni lu.

## 2. Composants partagés (`src/components/ui`)

| Fichier | Rôle |
|---|---|
| `focus.js` | `FOCUS`, `PRIMARY_BUTTON`, `SECONDARY_BUTTON`, `CANCEL_BUTTON`, `DANGER_BUTTON` |
| `PageHeader.jsx` | Titre, description, actions de la page |
| `StatStrip.jsx` | Synthèse, une carte par chiffre, `tone` pour la couleur |
| `SearchField.jsx`, `Segmented.jsx` | Barre de filtres |
| `EmptyState.jsx` | État vide avec une action possible |
| `Sheet.jsx` | Fenêtres et panneaux latéraux |

Ordre d'une page : `PageHeader`, `StatStrip`, barre de filtres, tableau ou liste.

## 3. Refonte fichier par fichier

| Zone | Fichiers | Changement |
|---|---|---|
| Thème | `src/index.css` | Jetons et classes `app-*` |
| Navigation | `AppSidebar.jsx`, `AppHeader.jsx`, `HeaderSearch.jsx`, `utils/navigation.js`, `utils/globalSearch.js` | Barre bleu nuit repliable, onglet actif en bleu plein, focus blanc ; logo, fil d'Ariane, recherche (dès 1024 px) dans les données déjà chargées et permises, langue (dès 1280 px, sinon menu du compte) |
| Planning | `PlanningTable.jsx`, `PlanningMatrix.jsx`, `utils/dispatchRows.js`, `utils/planningXlsx.js` | Tableau par défaut, accordéon sous 768 px de large, grille, recherche, export Excel |
| Accueil | `dashboard/*`, `DashboardToday.jsx`, `DashboardActivity.jsx` | Cartes cliquables, nombre de RDV et bouton orange pour ceux du jour, « Réorganiser » dans « Personnaliser ». En haut : `DaySummary` (bienvenue, planning du jour, Matériel, Réclamations), puis les autres widgets par deux (7/12 et 5/12). Dès que la carte a 800 px de large, planning à gauche et cartes chiffres à droite ; sinon elles passent dessous. Seulement la première tâche, avec le nombre total |
| Réclamations, Matériel | `reclamations/*`, `requests/*` | Synthèse, filtres et tableau communs. Réclamations : « Filtres avancés », replié par défaut, réunit les critères (zone, lieu, urgence, RDV, étage, équipe, signalé par, occupant, statut) ; sur téléphone, regroupement, affichage et critères sont derrière un seul bouton « Filtres » et la carte entière ouvre la fiche ; les entonnoirs du tableau (`FilterMenu`) règlent les mêmes filtres, jamais enregistrés sur l’appareil. La fiche montre une seule réclamation en trois blocs (incident, disponibilités et contact, quitus) ; les passages, les photos et les autres réclamations du lieu, archives comprises, sont dans le tiroir « Historique du lieu » |
| Effectifs | `workers/*`, `App.jsx` | Une carte par personne, espacées, deux par ligne dès 1024 px ; appel et « Modifier » visibles, équipe et rôle dans les options repliées |
| Pointage | `pointage/*` | Sélection en bleu, vert réservé au validé |
| Outillage | `equipment/*` | Synthèse et lignes denses |
| Documents, Sécurité, Comptes, Tchat | `documents/*`, `App.jsx` | En-tête, segments et états vides communs |
| Entreprise (`/entreprise`) | `company/CompanyPage.jsx`, `company/*`, `hooks/useCompanyWorkspace.js`, `BillingPanel.jsx` | Créateur et administrateurs d'entreprise seulement (mention « Admin » dans la barre latérale). Synthèse, tableau des chantiers, comptes et formule, identité, dépôt. Ni devis, ni facture, ni comptabilité |
| Projet | `project/ProjectPage.jsx`, `utils/projectOverview.js` | Tous les membres du chantier actif : accès, responsables, état du jour, outillage, équipe, documents. Aucune lecture ; un module non permis n'apparaît pas |
| Fenêtres et formulaires | `App.jsx`, `ui/Sheet.jsx`, `CreateChantierSheet.jsx` | En-tête blanc, champs et boutons communs, sans émoji |

## 4. Prévu pour la suite

- **« Ma journée » et vue multi-chantiers** : `NAV_GROUPS` a un groupe `scope`, vide, donc invisible aujourd'hui (Entreprise et Projet sont dans « Gestion », avec Comptes). `PlanningTable` accepte `projectNames` et affiche alors une colonne Chantier.
- **Ordres de travail (`workOrders`)** : le tableau lit des lignes neutres (`planRow`, avec `kind` et `projectCode`). Un `workOrderRow` de même forme suffira ; aucune collection n'est créée ni lue pour l'instant.
