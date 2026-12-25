# Lot 3 : cohérence entre onglets et données

## Ce qui change

| Point | Règle |
|---|---|
| 5 | Plannings et pointages : écoute en direct depuis le 1er du mois d'il y a 35 jours. Les mois plus anciens sont lus quand on les ouvre. Les journées de pointage à traiter restent visibles, même anciennes. |
| 6 | Rappels : une file (`reminderQueue`) avec l'heure du prochain rappel. La tâche de chaque minute ne lit que ce qui est dû. |
| 19 | Une réclamation d'administrateur sans équipe est lisible par tous les membres ayant accès aux réclamations du chantier. |
| 20 | La demande de numéro part, y compris vers un compte sans numéro interne, et peut être refaite après un refus. |
| 21 | Un double appui n'enregistre qu'une fois (réclamation, demande, planning, demande de numéro). |
| 22 | Changer de chantier vide filtres et brouillons. Exception : changer de chantier depuis une fenêtre de saisie garde le brouillon. Un échec est signalé. |
| 29 | « Urgent » = Urgent ou Critique, partout. |
| 30 | « Aujourd'hui » = date de Paris, écrans et fonctions. |
| 31 | Droits, rôle et statut du compte suivis en direct. |

## Mise en service, dans cet ordre

1. Index : `firebase deploy --only firestore:indexes --project batirplus` (11 nouveaux), puis **attendre que tous soient `READY`**. Sans eux, plannings et pointages ne se chargent pas.
2. Fonctions (2 nouvelles : `syncPlanReminder`, `syncReclamationReminder`). À la première minute, `sendScheduledReminders` met elle-même en file les plannings et rendez-vous déjà enregistrés. Contrôle : `reminderQueueState/current` existe.
3. Règles Firestore et Storage.
4. Site (fusion dans `main`), puis recharger les pages ouvertes.

## Limites connues

- Réclamations et demandes de matériel sont encore chargées en entier.
- Les fichiers joints aux plannings restent dans Firestore ; leur déplacement vers Storage demande une migration.
- Une ancienne demande de correction de pointage sans champ `state` ni `changeRequest` n'apparaît qu'en ouvrant sa semaine.
- La limite de 24 h reste contrôlée par le navigateur seulement.
- Un compte tout juste inscrit est suivi en direct à partir de sa prochaine ouverture de l'application.

## Retour arrière

Redéployer le site, les règles et les fonctions précédents. Les index peuvent rester. La file de rappels n'est pas lue par l'ancien code ; avant de remettre ce lot en service, supprimer `reminderQueueState/current` pour qu'elle soit de nouveau remplie.
