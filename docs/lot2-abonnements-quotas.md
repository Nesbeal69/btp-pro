# Lot 2 : abonnements et quotas

## Ce qui change

| Point | Règle |
|---|---|
| 3 | Avant de créer une page de paiement, le serveur ferme les pages ouvertes d'une autre offre, réutilise celle de la même offre et relit les abonnements chez Stripe. Plusieurs abonnements en cours lèvent une alerte ; la plus grande formule payée est appliquée. |
| 14 | Paiement sans entreprise retrouvée : journal en erreur et fiche `billingAlerts`. |
| 15 | Chaque webhook relit Stripe et recommence si un autre a écrit entre-temps (`companies.stripeSyncVersion`). |
| 16 | Fin d'abonnement ou formule plus petite : 15 jours pour choisir, puis chantiers en trop en lecture seule (`chantiers.status = "readonly"`). Impayé : à la fin du délai de grâce, sans second délai. Sans choix, les plus récents restent actifs. Une formule suffisante rouvre tout. |
| 17 | Stockage par entreprise : Essentiel 1 Go, Équipe 10 Go, Pro 50 Go, Entreprise 200 Go. Valeur sur mesure : `companies/{id}.storageLimitBytes` (formules payantes). |
| 18 | Chantiers comptés par entreprise. Un chantier sans `billingPlan` est Essentiel. |

## Mise en service, dans cet ordre

Le défaut « sans formule = Essentiel » ferme l'outillage et les quitus d'un chantier sans `billingPlan`. **Ne pas déployer avant les étapes 1 à 3.**

1. Connexion Google : `gcloud auth application-default login`.
2. Audit, lecture seule : `npm --prefix functions run audit:billing-plans -- --project batirplus --details`. À regarder : `toDecide` (chantiers sans abonnement), `affected` (chantiers qui perdraient quelque chose), `overLimit`.
3. Formule explicite sur ces chantiers. Simulation : `npm --prefix functions run migrate:billing-plans -- --project batirplus --default <formule>`, puis la même commande avec `--apply`.
4. Fonctions, puis règles Firestore et Storage, puis site, sans délai entre les trois : dès que les règles Storage sont en ligne, un navigateur resté sur l'ancienne version ne peut plus envoyer de document avant d'être rechargé.
5. Le total de stockage part de zéro et devient exact après la première tâche de nuit (`recountStorage`, 3 h).

Entreprises déjà résiliées avant ce lot : aucun passage en lecture seule n'est programmé automatiquement. L'audit les liste dans `overLimit` ; pour appliquer la règle à l'une d'elles, poser `companies/{id}.projectsLockAt` à la date voulue.

## Alertes de facturation

Dans Cloud Logging, créer une alerte par e-mail sur `jsonPayload.alert="billing"` avec `severity=ERROR`.

- `unmatched-payment` : renseigner `companies/{id}.stripeCustomerId` avec le `customerId` de l'alerte, puis « Renvoyer » l'événement dans Stripe. L'alerte se ferme seule.
- `duplicate-subscription` : résilier l'abonnement en trop dans Stripe et rembourser si besoin. L'application ne résilie et ne rembourse rien d'elle-même. Passer ensuite `status` à `resolved`.

## Limites connues

- Les photos de quitus et de réclamations comptent dans le total mais ne sont jamais refusées (les règles Storage sont limitées à deux lectures Firestore).
- Un envoi abandonné occupe sa place jusqu'au recomptage de nuit.

## Retour arrière

Redéployer règles, fonctions et site précédents. Les chantiers `readonly` redeviendraient modifiables (l'ancien code ne connaît que `archived`) ; aucune donnée n'est perdue.
