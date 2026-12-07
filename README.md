# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Notifications push (Firebase Cloud Messaging)

Les notifications persistées dans Firestore sont envoyées aux navigateurs inscrits par la Cloud Function `sendNotificationPush`. Le service worker `public/firebase-messaging-sw.js` affiche les notifications quand l'application est en arrière-plan et ouvre le chantier/onglet concerné au clic.

## Langues de l’interface

L’interface propose le français (`fr`, langue par défaut et de repli), l’anglais (`en`), le portugais (`pt`) et le roumain (`ro`). Le choix est enregistré dans `localStorage` sous `btp:language`.

Pour ajouter un texte, ajoutez la même clé dans chaque dictionnaire de `src/i18n/translations.js`, puis utilisez `t('namespace.key')` depuis `useTranslation()`. Pour ajouter une langue, complétez `supportedLanguages`, `languageNames`, `dateLocales` et `translations`. Les valeurs manquantes retombent sur le français. Les valeurs métier Firestore restent inchangées; seule leur présentation est traduite.

## Migration des coordonnées privées

Les nouveaux profils stockent le téléphone dans `userPrivateContacts/{uid}` et l’e-mail dans `userPrivateEmails/{uid}`. Avant de déployer les nouvelles règles, migrez les profils existants et les anciennes demandes de téléphone :

1. Vérifiez le projet ciblé, puis lancez une simulation (aucune écriture) :
   `npm --prefix functions run migrate:private-contacts -- --project <project-id>`
2. Examinez `requestsSkipped` dans le résultat; les demandes ambiguës ne sont ni modifiées ni supprimées.
3. Après sauvegarde et vérification de la simulation, appliquez la migration :
   `npm --prefix functions run migrate:private-contacts -- --project <project-id> --apply`
4. Déployez les règles et index Firestore, puis les fonctions :
   `firebase deploy --only firestore:rules,firestore:indexes,functions:createSecurityTalkNotifications,functions:sendNotificationPush`
5. Redéployez le client web.

Ne déployez pas les règles avant la migration : les profils existants contenant encore `phone` ou `email` seront volontairement illisibles pour les autres utilisateurs.
Les lectures de coordonnées privées exigent aussi une adhésion canonique `chantier_members/{uid}_{code}` au chantier actif (approuvée, ou en attente pour un gestionnaire). Pour les membres non gestionnaires, `canViewWorkers` doit être explicitement `true` ; un chef d'équipe ne voit que son équipe active. Un profil membre introuvable ou non migré doit être corrigé par un administrateur, sans réactiver les coordonnées publiques.
Une adhésion approuvée dont le document `users/{uid}` est absent produit un avertissement dans la console avec l'UID et le code chantier ; elle doit être vérifiée par un administrateur. Les profils existants contenant encore `phone` ou `email` restent refusés aux autres utilisateurs jusqu'à leur migration.

Avant le déploiement :

1. Dans Firebase Console, active Firebase Cloud Messaging et vérifie que la clé Web Push VAPID configurée dans `src/utils/notifications.js` appartient au projet `batirplus`.
2. Active la facturation Firebase (plan Blaze) pour déployer Cloud Functions. Le runtime Functions est Node.js 22.
3. Installe les dépendances serveur : `npm install --prefix functions`.
4. Déploie les règles et la fonction : `firebase deploy --only firestore:rules,functions:sendNotificationPush`.
5. Redéploie le build Vite sur l'hébergeur web du projet. Le fichier `/firebase-messaging-sw.js` doit rester accessible à la racine du domaine.
6. Chaque utilisateur doit autoriser les notifications et activer les push sur chaque appareil/navigateur. Le site doit être servi en HTTPS; sur iOS, utiliser une app web ajoutée à l'écran d'accueil sur une version compatible.

La fonction ne cible que les adhésions canoniques approuvées et, lorsqu'une équipe est indiquée, uniquement les membres de cette équipe, administrateurs compris. Les identifiants numériques et textuels sont comparés avec leur type Firestore ; `targetUserUid`, lorsqu'il est présent, désigne exclusivement le compte correspondant. La fonction respecte les droits d'onglet et les préférences `notifTabs` et `restModeEnabled`, puis supprime les tokens FCM invalides. Le mode repos suit les horaires de l'application (heure de Paris : lundi-jeudi 8h-17h, vendredi 8h-13h).

La déconnexion retire le token de l'utilisateur et révoque l'inscription de l'appareil avant de fermer la session ; en cas d'échec, la session reste ouverte pour permettre une nouvelle tentative. À la connexion, les push déjà activés par cet utilisateur sur cet appareil sont resynchronisés. Si un ancien token appartient à un autre compte, il est révoqué et remplacé, sans modifier son propriétaire dans Firestore ; son ancien document pourra être supprimé lors d'un prochain envoi rejeté par FCM.
