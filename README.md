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

## Onglet Pointage

`src/components/pointage/` : `teamWeek.js` porte les filtres et les journées visées par les actions groupées (valider, corriger un oubli, absence / congé), `TeamWeekTable.jsx` le tableau, `TeamBulk.jsx` la barre et ses fenêtres. Une action groupée fait une écriture par journée et ne remplace jamais une journée déjà saisie. Aucune lecture Firestore dans l'onglet.

## Onglet Matériel

`src/components/requests/` pour l'affichage, `src/utils/materialRequests.js` pour les titres courts, les filtres et les compteurs. Demandes et droits viennent d'`App.jsx` : aucune lecture Firestore dans la page.

## Page Réclamations

`src/components/reclamations/` pour l'affichage, `src/utils/reclamations.js` pour les regroupements, la recherche et les compteurs. Données et droits viennent d'`App.jsx` : aucune lecture Firestore dans la page. `src/utils/reclamationText.js` calcule à l'affichage le titre court, la disponibilité citée ; zone et lieu (champs `building` / `apartment`) s'affichent tels que saisis. Regroupement (par lieu / par urgence) et affichage (cartes / liste) sont gardés sur l'appareil (`btp:reclamations:display`).

## Réclamations historiques sans équipe

Les anciennes réclamations sans équipe, liste cible ni portée sont partagées avec les membres approuvés autorisés à consulter les réclamations du chantier, à l'exception des chefs d'équipe qui ne voient que les réclamations affectées à leur équipe. Les membres autorisés peuvent enregistrer un statut et un passage ; les autres modifications restent soumises aux droits habituels.

Le re-dispatch accepte une à cinq équipes actives du chantier. Un chef d'équipe conserve obligatoirement les autres équipes déjà affectées ; après transfert, il perd l'accès si son équipe n'est plus ciblée. Le statut et les passages restent inchangés. La fonction `notifyReclamationTransfer` prévient les membres et répartiteurs des seules nouvelles équipes (une notification par destinataire, voir ci-dessous).

Firestore ne renvoie pas les documents dont les champs filtrés sont absents. Avant de mettre en service le client, normalisez ces anciens documents **chantier par chantier**, avec des identifiants Application Default Credentials disposant des droits Firestore :

1. Sauvegardez les données, puis simulez sans écriture : `npm --prefix functions run migrate:legacy-reclamations -- --project batirplus --chantier CHANTIER-1433`
2. Vérifiez le nombre `eligible`, puis appliquez : `npm --prefix functions run migrate:legacy-reclamations -- --project batirplus --chantier CHANTIER-1433 --apply`
3. Répétez pour chaque chantier concerné. Le script est réexécutable et ne modifie pas les réclamations affectées ou à portée explicite.
4. Déployez règles et index : `firebase deploy --project batirplus --only firestore:rules,firestore:indexes`. Attendez que l'index soit prêt, puis redéployez le client web.

Sans migration, les documents aux champs absents ne peuvent pas apparaître dans la liste des membres non administrateurs. La migration ne leur affecte pas d'équipe et ne les rend donc pas visibles aux chefs d'équipe. Elle n'est jamais exécutée automatiquement ; l'option `--apply` modifie les documents du chantier indiqué et doit être lancée uniquement après validation.

## Outillage : affectations historiques en texte libre

Les anciens outils ne sont affectés que par un nom en texte libre (`assignedTo`). Les chefs d'équipe et les compagnons ne voient un outil que si `teamId` ou `assignedUid` est renseigné ; un chef d'équipe ne voit le dépôt que si ces deux champs valent explicitement `null`. Le script rattache chaque nom au membre approuvé (et à son équipe) ou à l'équipe active du même nom, et marque explicitement les outils du dépôt. Le texte `assignedTo`, l'état et l'historique ne sont pas modifiés ; les noms inconnus ou ambigus sont listés dans `unresolved` et laissés tels quels.

1. Simulation (aucune écriture) : `npm --prefix functions run migrate:legacy-equipment -- --project batirplus --chantier CHANTIER-1433`
2. Vérifiez `eligible` et `unresolved`, puis relancez avec `--apply`. Répétez pour chaque chantier ; le script est réexécutable.

## Accès : numéro de compte, missions et feuilles d'équipe

- **Numéro de compte** (`userIdNum`) : il ouvre encore les anciens documents sans UID. À l'inscription, les règles exigent un numéro daté du moment même (5 minutes de tolérance), donc jamais celui d'un compte existant. L'application le tire de l'heure de Firebase Auth (`src/utils/signupNumericId.js`), pas de l'appareil.
- **Intérimaires et externes** : `assignmentType` `interim` ou `external` avec `endAt` : accès (Firestore et Storage) coupé à la fin de ce jour, 23 h UTC (minuit à Paris en hiver, 1 h en été), sans attendre `closeExpiredMissions`. Un administrateur du chantier n'est pas concerné.
- **Feuilles d'équipe** : un compagnon lit celles adressées à « tous » dans son équipe seulement ; une feuille nominative reste lisible par son destinataire.

## Droits par chantier, comptes et module Réhab (Lot 1 Sécurité)

Les droits par module (`canView*`, `canAddReclamation`, `canAddRequest`) sont portés par l'adhésion (`chantier_members`) ; un champ absent reprend celui du compte jusqu'à la migration. Le profil d'un autre membre ne se modifie que par `updateMemberProfile`, une inscription se refuse par `rejectAccount`, un compte se supprime par `deleteMyAccount`. Ordre de mise en service, simulation et retour arrière : [docs/lot1-migration-droits.md](docs/lot1-migration-droits.md).

## Notifications in-app : création côté serveur, une par destinataire

- **Création** : uniquement par les Cloud Functions, jamais par le client (règle `allow create: if false`). Déclencheurs : `notifyPlanCreated` (planning), `notifyRequestCreated` / `notifyRequestReceived` (demandes de matériel), `notifyReclamationCreated` / `notifyReclamationTransfer` (réclamations), `notifyEquipmentCreated` / `notifyEquipmentEvents` (outillage : création, attribution regroupée, problème signalé), `createSecurityTalkNotifications` (sécurité) et `sendScheduledReminders` (rappels).
- **Destinataires** : calculés une seule fois côté serveur (`functions/notificationAudience.js`) : adhésion canonique approuvée, compte approuvé, accès à l'onglet et préférence d'onglet. Comme dans l'interface et les règles, un chef d'équipe rattaché à une équipe active a accès à tous les onglets de son équipe, sans case cochée. Chaque destinataire reçoit son propre document, identifié par son UID (`targetUserUid`), avec un identifiant déterministe (pas de doublon en cas de nouvelle tentative). Les anciens identifiants numériques (`targetUserId` des feuilles et demandes) sont convertis en UID à la création. Le push (`sendNotificationPush`) vise exactement ce même UID, après le mode repos et les préférences.
- **Réclamation sans équipe** : seuls les administrateurs et le bureau/coordination qui répartit les réclamations sont prévenus, comme les règles de lecture.
- **Langue** : titre et message sont rendus dans la langue du destinataire (`users/{uid}.language` : fr, en, pt, ro ; français par défaut), avec `textKey` et `textParams` conservés (`functions/notificationCopy.js`).
- **Lecture** : chaque destinataire s'ajoute à `readBy` (son UID) ; l'ancien `read: true` reste respecté. Le client écoute `targetUserUid == uid` (50 plus récentes) ; les anciennes notifications partagées restent lues jusqu'à `LEGACY_NOTIFICATIONS_UNTIL` (`src/utils/notificationState.js`), après leur expiration.
- **Conservation** : `expireAt` = création + 7 jours, supprimée ensuite par la politique TTL de `firestore.indexes.json`.
- **Sécurité** : une causerie prévient les membres concernés (tout le chantier ou l'équipe choisie), sauf son auteur et ceux qui ont coupé l'onglet Sécurité ; l'ancien identifiant numérique n'est plus exigé. La diffusion à tout le chantier est réservée aux administrateurs, au bureau/coordination (direction, conducteur de travaux) et aux chefs d'équipe ; un compagnon publie pour son équipe.
- **Rendu des push** (`functions/pushPresentation.js`) : préfixe par module (📅 Planning, 📦 Demandes, ⚠️ Réclamations, 🔧 Outillage, 🦺 Sécurité, ⏰ Rappels), nom du chantier (ou son code) en tête du message, rappels en priorité haute avec une durée de vie de 5 minutes (le mode repos s'applique toujours). Icône `/icons/icon-192.png`, badge monochrome `/icons/badge-96.png`.

Ordre de déploiement (étape 2) :

1. Index, puis attendre l'état « Prêt » de `notifications (projectCode, targetUserUid, createdAt desc)` : `firebase deploy --project batirplus --only firestore:indexes`
2. Fonctions (nouveaux déclencheurs, rappels et push par UID) : `firebase deploy --project batirplus --only functions`
3. Aussitôt après, règles (création client fermée) et client web (push sur `main`) : `firebase deploy --project batirplus --only firestore:rules`

Entre les étapes 2 et 3, un client encore ancien peut créer sa notification en plus de celle du serveur (doublon temporaire) ; après l'étape 3, un onglet resté ouvert sur l'ancien client voit ses créations refusées sans bloquer l'action métier.

## Horaires de travail par chantier

Chaque chantier peut porter un horaire `workSchedule` sur `chantiers/{code}`, réglé par ses administrateurs dans l'onglet Effectifs (« Horaires du chantier ») :

```
workSchedule: {
  days: { mon: { start: '08:00', end: '17:00' }, …, fri: { start: '08:00', end: '13:00' }, sat: null, sun: null },
  lunchStart: '12:00',      // fin du matin
  breakMinutes: 60,         // reprise de l'après-midi = lunchStart + pause
  quietHours: 'workingHours' // ou 'off' : mode repos désactivé pour ce chantier
}
```

Sans horaire (ou s'il est invalide), l'horaire par défaut s'applique : lundi–jeudi 08:00–17:00 avec 1 h de pause, vendredi 08:00–13:00. Tout le reste en découle (`src/utils/workSchedule.js`, copie CommonJS `functions/workSchedule.js` vérifiée par un test de parité) :

- **Pointage** : heures et début proposés du jour, fin suggérée (pause ajoutée quand la plage traverse la pause), jours travaillés pour les oublis, objectif hebdomadaire = somme des jours travaillés, pauses déduites (37 h par défaut). La pause est déduite les jours qui comportent un matin et un après-midi.
- **Planning** : Matin = début → début de pause ; Après-midi = reprise → fin (absent si la journée finit à la reprise, comme le vendredi : l'option est alors désactivée) ; Journée complète = début → fin **du jour choisi** (08h00 - 13h00 le vendredi). Changer la date recalcule les créneaux non modifiés à la main. Un jour non travaillé se planifie sur le premier jour travaillé de la semaine.
- **Mode repos** : préférence de chaque utilisateur, appliquée à l'horaire du chantier de la notification (heure de Paris, bornes incluses) pour le push, le toast et l'alerte au premier plan. `quietHours: 'off'` désactive le mode repos sur ce chantier. Un push bloqué n'est pas différé : la notification reste dans la cloche.
- **Règles** : seule la mise à jour de `workSchedule`, `workScheduleUpdatedAt` (= heure du serveur) et `workScheduleUpdatedBy` (= auteur) est permise, aux administrateurs du chantier, avec validation complète ; supprimer le champ rétablit l'horaire par défaut.
- **Limites** : le fuseau reste Europe/Paris ; les rappels lisent l'heure du créneau saisi (`08h00` pour les anciennes feuilles sans créneau).

## Assistant d'aide

Le bouton « ? » de l'en-tête (avant la cloche, libellé « Aide ») ouvre une fenêtre compacte : une recherche par mots-clés et les questions fréquentes, entièrement locale (aucun appel externe).

- Contenu : `src/help/helpContent.js` (questions, profil, recherche) ; textes dans la section `help` de `src/i18n/translations.js` (FR/EN/PT/RO).
- Les réponses citent les libellés réels des boutons via `HELP_LABEL_KEYS` (`{{assignDay}}`, `{{enterDay}}`…), donc restent justes dans chaque langue.
- Profil : réponses différentes pour les administrateurs, les responsables (chef d'équipe) et les membres. Les questions fréquentes ne proposent jamais à un compagnon une action réservée (`suggestFor` : assigner, valider les pointages, horaires, équipes) ; ces questions restent trouvables par la recherche, avec la réponse adaptée. Un onglet inaccessible (`hasAccess`) n'a pas de lien « Ouvrir ».
- Ajouter une question : une entrée dans `HELP_QUESTIONS` puis `help.questions.<id>` (`q`, `answer` ou `answerManager`/`answerMember`, `keywords`) dans les 4 langues ; `src/help/helpContent.test.js` vérifie les clés et les onglets.

## Formules Essentiel (gratuite) / Pro (payante), limites imposées côté serveur

**Essentiel est gratuit** et s'applique à tout chantier sans abonnement actif ; **Pro est la seule offre payante** (mensuelle ou annuelle, abonnement Stripe de l'entreprise, section suivante). Les limites sont toujours actives et imposées par le serveur ; aucune variable d'environnement ne les désactive.

- `essentiel` : 1 chantier actif par compte (un chantier archivé ne compte plus), 1 équipe active par chantier, 1 administrateur + **5 membres approuvés au maximum** (6 comptes au total), dont 1 chef d'équipe au plus, profils terrain compagnon / compagnon intérimaire / intervenant uniquement (direction de chantier et bureau de coordination : Pro). `pro` : illimité. Les deux incluent tous les outils terrain.
- La formule appliquée est sur le chantier (`chantiers/{code}.billingPlan`), écrite par le webhook Stripe d'après l'abonnement de l'entreprise. Chantiers sans le champ (antérieurs aux formules, dits historiques) : **Pro pour eux-mêmes**, et **isolés** : ils ne rendent pas le compte Pro, ne comptent pas dans son quota de chantiers et se réactivent librement. Formule d'un compte (quota de chantiers, formule des nouveaux chantiers) : celle de l'abonnement de son entreprise si elle en a déjà eu un (sans abonnement actif : Essentiel), sinon Pro si l'un de ses chantiers non historiques l'est, sinon Essentiel.
- Source de vérité : Cloud Functions appelables (`functions/projectAdmin.js`, région `europe-west9`), règles partagées dans `functions/billingPlans.js` :
  - `createChantier` : quota de chantiers actifs, code unique, adhésion administrateur (rôle Pro remplacé par chef d'équipe en Essentiel) ;
  - `setChantierArchived` : archivage / désarchivage par l'administrateur ; le désarchivage vérifie le quota du propriétaire ;
  - `createProjectTeam`, `archiveProjectTeam` : quota d'équipes et de chefs ; l'archivage détache les membres (le chef redevient compagnon) ;
  - `updateMemberAssignment` : rôle autorisé par la formule et quota de chefs ;
  - `approveMember` : validation d'une demande d'adhésion (avec ou sans profil), places comptées dans une transaction ; le 6ᵉ membre d'un chantier Essentiel est refusé. Une demande en attente ne consomme pas de place.
  Les refus portent `details.reason` (`limit-projects`, `limit-teams`, `limit-team-leads`, `limit-members`, `role-requires-pro`, `delegation-requires-pro`), traduit côté client en message + panneau d'abonnement.
- Règles Firestore : création directe de chantier seulement pendant l'inscription (profil créé dans le même lot, toujours en Essentiel) ; formule jamais modifiable par le navigateur ; statut jamais modifiable par le client ; en Essentiel, création d'équipe directe interdite et rôles limités à compagnon / intérimaire / intervenant (chef d'équipe via la fonction) ; validation d'une adhésion jamais faite par le navigateur (seul `approveMember` passe une adhésion à `approved`, le refus reste possible) ; chantier archivé : lecture seule (`projectOpen` / `projectNotArchived` en tête de chaque règle d'écriture).
- Chantier archivé : rappels planifiés et notifications push ignorés (`functions/scheduledReminders.js`, `sendNotificationPush`).
- Passage en Pro : badge « Essentiel » de l'en-tête, menu « Abonnement », modale de bienvenue ou limite atteinte (message traduit + bouton « Passer à Pro ») → panneau d'abonnement Stripe.
- Client : `src/utils/billingPlans.js` (copie alignée, vérifiée par `src/utils/billingPlans.test.js`), appels dans `src/utils/projectAdminApi.js`.
- Tests : `npm run test:rules`, `npm run test:functions-emulator` (scénarios de limites contre l'émulateur), `cd functions && node --test`.

## Abonnements Stripe (entreprise)

Abonnement **par entreprise** (`companies/{companyId}`), jamais par chantier. « Sur devis / BDC » reste hors Stripe. Aucun SDK : API REST Stripe avec `fetch` et vérification de signature HMAC-SHA256 (`functions/stripeBilling.js`).

- Cloud Functions (`europe-west9`) :
  - `createCheckoutSession` (appelable) : propriétaire de l'entreprise (un administrateur délégué n'a pas accès à la facturation), ou compte créateur sans entreprise (l'entreprise est alors créée et il en devient `company_admin` ; ses chantiers gardent leur périmètre). Seule la formule Pro est acceptée (`invalid-offer` sinon). Crée ou réutilise le client Stripe (`stripeCustomerId`), ouvre Checkout en mode abonnement et renvoie sur `/?billing=success|cancel`. Refus `subscription-exists` si un abonnement est en cours : changement de formule par le portail.
  - `createPortalSession` (appelable) : portail client Stripe de l'entreprise (formule, moyen de paiement, factures).
  - `getBillingOffers` (appelable) : tarifs Pro lus chez Stripe pour l'affichage (montant affiché = montant facturé).
  - `stripeWebhook` (HTTPS) : signature vérifiée, idempotence par `stripeEvents/{eventId}`. Événements : `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`. L'abonnement est relu chez Stripe avant écriture (ordre des événements sans importance). Un événement d'un autre mode que `STRIPE_MODE` (`livemode`) est ignoré.
- Écrit sur l'entreprise : `plan`, `billingInterval`, `subscriptionStatus`, `stripeCustomerId`, `stripeSubscriptionId`, `currentPeriodEnd`, plus `effectivePlan`, `stripePriceId`, `cancelAtPeriodEnd`, `lastPaymentFailedAt`. Formule effective : celle du prix si le statut est `active` ou `trialing` (prix inconnu : Essentiel), sinon **Essentiel** (paiement échoué, impayé, résilié). Elle est reportée sur les chantiers de l'entreprise (`billingPlan`) : ceux de son propriétaire, ceux créés par ses comptes (`billingCompanyId`, posé par `createChantier`) et ceux rattachés (`companyId`).
- Règles Firestore : `companies/{id}` lisible par son administrateur seulement, jamais écrit par le navigateur ; `stripeEvents` fermé.
- Interface : `src/components/BillingPanel.jsx` (menu « Abonnement », badge Essentiel, limite atteinte), retour `?billing=success|cancel|portal`.

### Configuration

1. **Secrets** (Secret Manager, jamais dans le code ni côté navigateur) :
   ```bash
   npx firebase functions:secrets:set STRIPE_SECRET_KEY --project batirplus      # sk_live_… ou rk_live_… (clé restreinte)
   npx firebase functions:secrets:set STRIPE_WEBHOOK_SECRET --project batirplus  # whsec_…
   ```
2. **Mode, prix et origines** : `functions/.env.batirplus`.
   - `STRIPE_MODE` : `live` (production) ou `test` (valeur par défaut). La clé secrète (`sk_` ou `rk_`) et les prix doivent être du même mode, sinon le paiement reste fermé (`configured: false`, erreur dans les journaux).
   - `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY` : les 2 seuls prix (Essentiel n'a pas de prix).
   - `APP_ALLOWED_ORIGINS` : adresses de l'application autorisées pour le retour depuis Stripe, la première par défaut. Production seulement (pas de `localhost`).
3. **Webhook** (tableau de bord Stripe → Développeurs → Webhooks) : URL de la fonction `stripeWebhook` (`https://europe-west9-batirplus.cloudfunctions.net/stripeWebhook`), les 4 événements ci-dessus ; copier son secret `whsec_…` dans `STRIPE_WEBHOOK_SECRET` puis redéployer les fonctions.
4. **Portail client** (Stripe → Paramètres → Billing → Portail client) : activer le changement entre les 2 prix Pro (mensuel / annuel), la mise à jour du moyen de paiement et l'annulation.
5. **Sur devis / BDC** (facultatif) : `VITE_BILLING_QUOTE_URL` (Vercel), `mailto:` ou adresse d'un formulaire ; sans valeur, le panneau invite à contacter son interlocuteur.

Tests : `cd functions && node --test` (signature, encodage, états), `npm run test:functions-emulator` (Checkout, portail, webhook simulés contre l'émulateur), `npm run test:rules`.

## Accueil d'un compte créateur (/onboarding) et vue Entreprise (/entreprise)

- **Inscription créateur** : profil, 1er chantier (Essentiel, code `CHT-`) et adhésion d'administrateur, avec `onboarding = { status: 'pending' }` (seule valeur que les règles acceptent du navigateur). Les comptes invités et les comptes antérieurs n'ont pas ce champ : ils vont directement au tableau de bord.
- **Page `/onboarding`** (plein écran, `src/pages/Onboarding.jsx`) : parcours **solo** (Essentiel gratuit, entreprise de facturation `scope: 'account'`, chantier individuel) ou **Entreprise** (Pro conseillé, `scope: 'company'`, raison sociale / SIRET, 1er chantier rattaché : `mode: 'company'` + `companyId`). Aucun paiement pendant l'accueil : l'abonnement Pro se choisit ensuite dans l'application (modale de bienvenue, menu « Abonnement »). Brouillon dans le navigateur (`localStorage`, par compte).
- Cloud Function `startOnboarding` (entreprise, rattachement, informations du chantier ; `onboarding.status` passe à `completed`). Les comptes restés à l'ancien état `awaiting_payment` refont l'accueil, qui réutilise leur entreprise.
- **Vue `/entreprise`** (`src/pages/CompanyWorkspace.jsx`, administrateurs d'une entreprise « company ») : chantiers de l'entreprise (rattachés, payés par elle ou créés par son propriétaire), statut, formule, membres, administrateurs ; « Ouvrir le tableau de bord » via `ensureCompanyAccess` (adhésion d'administrateur créée si besoin : le tableau de bord reste isolé par chantier, sans nouvelle règle).
- **Délégation** (`setChantierAdmins`), **réservée à Pro** : nommer exige un chantier Pro (ou, pour « Tous », l'abonnement Pro de l'entreprise), sinon refus `delegation-requires-pro` ; retirer reste toujours possible. `ensureCompanyAccess` et `createChantier` n'ajoutent pas d'administrateur supplémentaire à un chantier Essentiel. Nommer / retirer des administrateurs sur 1, plusieurs ou **tous** les chantiers. « Tous » = rôle `company_admin` (propriétaire seulement), qui vaut aussi pour les chantiers créés ensuite (`createChantier` leur donne accès). Le propriétaire, le créateur d'un chantier et le dernier administrateur sont protégés ; un retrait global ne touche pas aux nominations faites chantier par chantier.
- Le compteur « Chantiers accessibles » du tableau de bord utilise le même périmètre que la vue (`companyChantiers`, `src/utils/projectScope.js`).

Tests : `functions/onboarding.test.js`, `functions/onboarding.emulator.test.js` (parcours, délégation, abonnement après l'accueil), `src/utils/onboarding.test.js`, `src/utils/companyWorkspace.test.js`, `npm run test:rules` (champ `onboarding`).
## Création et informations d'un chantier

- Création : fenêtre en 2 étapes (`src/components/CreateChantierSheet.jsx`), créable dès l'étape 1 (seul le nom est obligatoire), puis carte avec le code d'accès à copier ou partager. Tout passe par la Cloud Function `createChantier` en une transaction : chantier, adhésion admin, informations réservées, horaires et première équipe (quota d'équipes de la formule appliqué).
- Champs publics sur `chantiers/{code}`, lisibles par tous les membres : `city`, `address`, `projectType`, `plannedStartDate`, `plannedEndDate`. Maître d'ouvrage / client et référence interne : `chantier_private/{code}`, lisible par l'administrateur seul, jamais écrit par le navigateur.
- Correction après création : bouton « Informations » du tableau de bord (admin) → Cloud Function `updateChantierDetails` (un champ vidé est effacé ; refusée sur un chantier archivé).
- Validation commune : `functions/chantierDetails.js` et sa copie `src/utils/chantierDetails.js` (test de parité).
- Confirmations : `src/components/ConfirmSheet.jsx` remplace `window.confirm` dans l'application (le module Réhab en garde encore).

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
La liste des adhésions du chantier nécessite un compte et une adhésion canonique approuvés. Les gestionnaires voient aussi les demandes en attente ; les autres membres ne listent que les adhésions approuvées, et les chefs d'équipe uniquement celles de leur équipe active.
Une adhésion approuvée dont le document `users/{uid}` est absent produit un avertissement dans la console avec l'UID et le code chantier ; elle doit être vérifiée par un administrateur. Les profils existants contenant encore `phone` ou `email` restent refusés aux autres utilisateurs jusqu'à leur migration.

Avant le déploiement :

1. Dans Firebase Console, active Firebase Cloud Messaging et vérifie que la clé Web Push VAPID configurée dans `src/utils/notifications.js` appartient au projet `batirplus`.
2. Active la facturation Firebase (plan Blaze) pour déployer Cloud Functions. Le runtime Functions est Node.js 22.
3. Installe les dépendances serveur : `npm install --prefix functions`.
4. Déploie les règles et la fonction : `firebase deploy --only firestore:rules,functions:sendNotificationPush`.
5. Redéploie le build Vite sur l'hébergeur web du projet. Le fichier `/firebase-messaging-sw.js` doit rester accessible à la racine du domaine.
6. Chaque utilisateur doit autoriser les notifications et activer les push sur chaque appareil/navigateur. Le site doit être servi en HTTPS; sur iOS, utiliser une app web ajoutée à l'écran d'accueil sur une version compatible.

La fonction ne cible que les adhésions canoniques approuvées et, lorsqu'une équipe est indiquée, uniquement les membres de cette équipe, administrateurs compris. Les identifiants numériques et textuels sont comparés avec leur type Firestore ; `targetUserUid`, lorsqu'il est présent, désigne exclusivement le compte correspondant. La fonction respecte les droits d'onglet et les préférences `notifTabs` et `restModeEnabled`, puis supprime les tokens FCM invalides. Le mode repos suit l'horaire du chantier (voir « Horaires de travail par chantier »).

La déconnexion retire le token de l'utilisateur et révoque l'inscription de l'appareil avant de fermer la session ; en cas d'échec, la session reste ouverte pour permettre une nouvelle tentative. À la connexion, les push déjà activés par cet utilisateur sur cet appareil sont resynchronisés. Si un ancien token appartient à un autre compte, il est révoqué et remplacé, sans modifier son propriétaire dans Firestore ; son ancien document pourra être supprimé lors d'un prochain envoi rejeté par FCM.

### Rappels du planning et des rendez-vous

`sendScheduledReminders` s'exécute chaque minute en région `europe-west9`, fuseau `Europe/Paris`. Il vérifie les dates des feuilles `plans` et les dates de RDV des `reclamations` existantes, puis crée les notifications via une transaction avec une marque persistante par occurrence. Les tâches doivent commencer leur champ horaire par une heure lisible, par exemple `08h00 - 12h00`, `8h` ou `08:00`. Un RDV doit avoir une date et une heure ; les RDV supprimés, annulés, terminés ou archivés sont ignorés. Pour un RDV sans équipe, seul son auteur est ciblé ; sinon, seules les équipes indiquées le sont.

Par défaut, les rappels sont activés à l'heure prévue. Pour les configurer, créer ou modifier `functions/.env`, puis redéployer les fonctions :

```env
SCHEDULED_REMINDERS_ENABLED=true
SCHEDULED_REMINDER_LEAD_MINUTES=0
```

Le délai est un nombre entier de minutes de 0 à 1440 ; `false` désactive la création des rappels. Une exécution en retard rattrape seulement les cinq dernières minutes, afin de ne pas envoyer de vieux rappels après une panne. Les heures locales inexistantes au changement d'heure sont ignorées ; pour une heure répétée, la première occurrence est utilisée. Les préférences d'onglet et le mode repos s'appliquent aussi aux rappels, y compris si un délai les place hors horaires.

La transaction empêche les créations concurrentes en double et une seule tentative FCM est réclamée par notification. Comme FCM n'offre pas de transaction avec Firestore, une panne après cette réclamation peut empêcher la livraison ; les échecs sont journalisés et ne sont pas automatiquement renvoyés. La vérification parcourt chaque minute les feuilles et RDV des dates concernées, ce qui entraîne des lectures Firestore proportionnelles à leur nombre.

Déploiement : `firebase deploy --project batirplus --only functions:sendScheduledReminders,functions:sendNotificationPush`, puis redéployer le client web. Le déploiement planifié nécessite Cloud Scheduler et la facturation Firebase.

## Accueil personnalisable

Bouton « Personnaliser » de l'accueil : modèle par rôle (Chef d'équipe, Conducteur, Admin), liste unique des widgets permis (recherche, catégories, aperçu, « Actif » / « Ajouter », ordre des actifs par poignée ou flèches), réinitialisation. Bouton « Réorganiser » : déplacement direct des cartes sur l'accueil, à la souris ou au doigt par leur poignée, ou avec les flèches (`DashboardReorder.jsx`) ; hors de ce mode, aucun geste n'est actif. Échap annule le geste en cours. Rien n'est enregistré avant « Enregistrer ».

- **Widgets et modèles** : `src/utils/dashboardLayout.js`. Un modèle ne change que l'affichage : un widget hors droits n'est ni affiché ni proposé. Ajouter un widget : une entrée dans `DASHBOARD_WIDGETS` (droit exigé, catégorie, taille) et dans chaque modèle, son rendu dans `src/components/dashboard/DashboardWidgets.jsx` ou dans `panels` (`App.jsx`), son icône et sa couleur dans `widgetStyle.js` (pêche = matériel, lilas = heures pointées, vert = équipe terrain, bleu / ardoise = le reste, dont les réclamations ; contrastes WCAG AA testés), son nom dans `dashboard.widgets` et sa description dans `dashboard.customize.description` (4 langues).
- **Données** : dérivées des lectures déjà en place dans `App.jsx` (aucune requête ajoutée). Les heures suivent les règles de l'onglet Pointage (`src/utils/dashboardData.js`).
- **Préférences** : champ `dashboardPrefs` de `users/{uid}`, lu avec le profil à la connexion, une écriture par enregistrement. Copie dans le stockage local (`btp:dashboard:{uid}`), utilisée si l'écriture est refusée ou impossible ; la version la plus récente gagne. Les préférences de la version 1 sont reprises à la lecture (`upgradePreferences`), sans écriture ; l'ancien widget `rdvToday` y est fusionné dans « Réclamations » (`reclamationsOpen`).
- **Déploiement** : `firebase deploy --project batirplus --only firestore:rules` avant le client web. Sans cette règle, les préférences restent sur l'appareil.

## Quitus

Onglet `quitus` (`src/components/quitus/`), partagé entre les membres du chantier et indépendant du module Réhab, qui reste réservé à son compte.

- **Dossiers** (`chantiers/{code}/quitusForms`) : un dossier = un formulaire. Il se crée d'une page blanche ou d'un modèle (`quitusModel.js`, textes dans `translations.js`, 4 langues). Jamais supprimé, il s'archive : il n'est plus proposé, mais ses quitus restent consultables.
- **Réclamations** : le dossier « Réclamations » (`RECLAMATION_FORM_ID`, quitus « Levée de réclamation ») existe d'office sur chaque chantier, sans document ni lecture en plus : il n'est enregistré que s'il est personnalisé. Un quitus fait depuis une réclamation y est classé, sauf si un responsable désigne un autre dossier (`forReclamations`). Le dossier désigné ne s'archive pas dans l'écran.
- **Quitus** (`chantiers/{code}/quitus`) : créé dans un dossier existant et non archivé (contrôle des règles Firestore, une lecture par création). Chaque quitus garde une copie des champs de son formulaire. Une fois signé, il ne peut plus être modifié ni supprimé ; le champ `revision` refuse un enregistrement parti d'une version dépassée. Les quitus créés directement depuis un modèle avant cette règle restent dans un dossier « Ancien modèle ».
- **Droits** : les dossiers, les formulaires et le suivi reviennent aux administrateurs du chantier et aux membres à qui ils cochent « Peut gérer les quitus » (`chantier_members.canManageQuitus`, pour ce chantier seulement, remis à zéro à chaque validation d'accès). Tout membre approuvé crée, complète et fait signer un brouillon.
- **Écrans** : gestion sur ordinateur (64rem et plus) pour les responsables ; ailleurs, parcours terrain (choisir un dossier, remplir, signer, PDF, ses propres quitus). La taille d'écran ne change que l'affichage : les règles contrôlent le droit, et tout membre approuvé peut lire les quitus du chantier.
- **Liste** : dans un dossier, du plus récemment créé au plus ancien (`createdAt`, puis identifiant) ; `createdAt` ne change jamais. Tableau à colonnes au choix (ID, enregistré par, dates, statut, client et lieu, champs du formulaire), choix gardé par dossier dans `users/{uid}.quitusColumns` avec repli localStorage. Dossiers, recherche et filtres ne portent que sur les quitus déjà chargés (« 50+ » s'il en reste) ; rien n'est copié dans Documents.
- **En-tête du PDF** : réglé par dossier dans l'éditeur (`quitusForms.header` : logo, entreprise, titre, introduction, pied de page avec la mention BÂTIR+ PRO, masquable). Facultatif : il s'ajoute comme un champ et reprend alors les informations d'entreprise d'un autre dossier du chantier. Un brouillon suit l'en-tête du dossier ; la signature en copie une version dans le quitus (`header`), figée ensuite. Logo : Storage `quitusLogos/{code}/{dossier}/`, JPEG de 600 px au plus, jamais remplacé ni supprimé car un quitus signé peut y faire référence. Aucune lecture Firestore ajoutée dans l'application ; une lecture côté règles par envoi de logo pour le dossier, une pour l'adhésion.
- **Modèles personnels** : « Enregistrer comme modèle » dans l'éditeur, 20 au plus, dans `users/{uid}.quitusTemplates` (profil déjà lu à la connexion : aucune lecture ajoutée), donc disponibles sur tous les chantiers du compte. Le logo n'est pas copié : son fichier appartient au chantier.
- **Photos** : Storage `quitus/{code}/{id}/`, JPEG de 1 600 px au plus, figées à la signature.
- **Coûts** : aucune lecture hors de l'onglet ouvert ; 50 quitus par page dans l'ordre de création, les plus anciens à la demande. Seule la première page est suivie en direct ; un quitus plus ancien est actualisé localement après son enregistrement.
- La signature au doigt n'est pas une signature électronique certifiée.

Tests : `node --test src/components/quitus/quitus.test.js` et `npm run test:quitus-rules`.
