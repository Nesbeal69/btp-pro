# Lot 4 : pré-production

## Ce qui change

| Point | Règle |
|---|---|
| Page blanche | Un fichier absent renvoie une vraie erreur 404 (`vercel.json` n'envoie vers l'application que `/login`, `/onboarding` et `/entreprise`). `public/recovery.js` recharge la page une seule fois, jamais quand une fenêtre de saisie est ouverte. |
| 7 | En-têtes : pas d'affichage dans un autre site, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. La CSP complète est en mode rapport : elle signale sans bloquer. |
| 23 | Mentions légales : statut d'entrepreneur individuel, SIRET en cours. Les paiements restent ouverts. |
| 24 | Erreurs du navigateur envoyées à la fonction `clientReport`, sans lecture Firestore, e-mails et numéros masqués. Tests automatiques sur chaque PR. |
| 25 | `firebase` et `vite` mis à jour. `xlsx` reste en l'état : seul l'import Réhab, fermé, l'utilise. À remplacer avant de rouvrir Réhab. |
| 32 | `robots.txt`, page 404, titre et description, logo de 12 Ko au lieu de 1,4 Mo, README. |

Toute nouvelle adresse de l'application doit être ajoutée à `vercel.json`, sinon elle renvoie une 404.

## Mise en service, dans cet ordre

1. Fonction : `firebase deploy --only functions:clientReport --project batirplus`.
2. Site : fusion dans `main`.
3. Contrôle : une adresse inconnue et un fichier inconnu répondent 404 ; `/login` répond 200.

## Dès la réception du SIRET

Compléter `src/legalIdentity.js` : `owner` (prénom, nom et « EI »), affiché `[NOM_PRENOM_EI]` d'ici là, et `siret` (14 chiffres), puis publier. Reporter la même identité dans Stripe (informations de l'entreprise et factures) et dans l'onglet Entreprise.

## Suivi des erreurs

Dans Cloud Logging, créer une alerte par e-mail sur :

    severity>=ERROR AND jsonPayload.alert="client"

Les alertes CSP sont au niveau avertissement : `jsonPayload.type="csp"`. Les scripts, les objets et les formulaires sont déjà bloqués (`Content-Security-Policy`) ; le reste signale seulement. Après une à deux semaines sans alerte légitime, passer toute la valeur de `Content-Security-Policy-Report-Only` dans `Content-Security-Policy`.

## Retour arrière

Republier la version précédente du site dans Vercel. La fonction `clientReport` peut rester.
