# Lot 1 : droits par chantier, mise en service

Rien de ce qui suit ne s'exécute seul. Chaque commande lit ou écrit la production : à lancer après sauvegarde et validation.

## Ce qui change

| | Avant | Après |
| --- | --- | --- |
| Droits par module | sur le compte, valables sur tous les chantiers | sur l'adhésion `chantier_members/{uid}_{code}` |
| Personne venue d'une autre entreprise | gardait ses droits, impossibles à restreindre | droits du rôle choisi, réglables par l'administrateur du chantier |
| `canAddRequest` | sans effet | appliqué par les règles |

Champs : `canViewPlanning`, `canViewRequests`, `canViewReclamations`, `canViewWorkers`, `canViewTools`, `canViewPointage`, `canAddReclamation`, `canAddRequest`.

**Repli temporaire** : un champ absent de l'adhésion reprend celui du compte. `canAddRequest` absent suit la lecture du matériel, comme dans l'usage réel. Personne ne perd ni ne gagne d'accès au déploiement. Le repli existe à trois endroits, à retirer ensemble : `firestore.rules`, `functions/memberAccess.js`, `src/utils/memberAccess.js`.

## Avant de déployer (lecture seule)

Identifiants : Application Default Credentials avec accès Firestore.

1. Numéros de compte en double (point 1) : `npm --prefix functions run audit:numeric-ids -- --project batirplus`
   - `duplicates` : numéros partagés ; `exposed` : ceux dont les comptes sont sur un même chantier, à traiter en premier.
   - Un compte en double ne peut plus être validé sur un nouveau chantier (`duplicate-account-number`). Ses accès existants restent : attribuer un nouveau numéro à la main, compte et adhésions ensemble. Ne pas changer celui d'une personne qui a d'anciens pointages sans `userUid`.
2. Droits (point 2), simulation : `npm --prefix functions run migrate:member-access -- --project batirplus --review`
   - `eligible` : adhésions à compléter ; `granted` : droits accordés par module ; `review` : adhésions de personnes présentes dans plusieurs entreprises, dont les droits hérités sont à vérifier.

## Ordre de mise en service

1. **Index** : `firebase deploy --project batirplus --only firestore:indexes`, puis attendre qu'il soit prêt. Sans lui, la clôture des missions et la limite de demandes échouent.
2. **Droit Réhab**, avant les règles, sinon le module se ferme : `npm --prefix functions run set:rehab-claim -- --project batirplus --uid <uid>` puis avec `--apply`. Effet après reconnexion, ou sous une heure.
3. **Fonctions**, puis **règles** Firestore et Storage, puis **site**, dans la foulée.
   Une page restée ouverte sur l'ancienne version ne peut plus modifier les coordonnées d'un autre membre ni refuser une inscription : il suffit de la recharger. Tout le reste continue de fonctionner.
4. **Migration** : la simulation de nouveau, puis `--apply`. Le script ne modifie jamais un droit déjà présent et se relance sans risque.
5. Revoir les adhésions listées par `review` dans Effectifs > Modifier.
6. **App Check** : quand la console montre des jetons valides pour les appels légitimes, passer `ENFORCE_APP_CHECK=true` dans `functions/.env.batirplus` et redéployer les fonctions.
7. **Retrait du repli**, dans un changement séparé, quand la simulation affiche `eligible: 0` plusieurs jours de suite.

## Retour arrière

Redéployer les règles, les fonctions et le site précédents. Les champs ajoutés aux adhésions sont ignorés par l'ancienne version. Les réglages faits depuis sur les adhésions ne s'y appliqueraient plus : ils sont à reporter sur le compte si nécessaire.

## Limites connues

- La liste des pointages d'un compagnon se fait encore par numéro, pour garder ses anciennes fiches : la protection vient du numéro daté de l'inscription et du refus des doublons. L'ouverture et la modification d'une fiche, elles, vérifient le compte.
- La limite de fréquence (60 appels par minute et par compte) est tenue par instance, sans coût Firestore : elle freine un abus, ce n'est pas un compteur exact.
- L'e-mail de vérification est envoyé à l'inscription, mais n'est pas exigé pour entrer.
- Un compte qui porte un chantier, une entreprise ou un abonnement ne se supprime pas seul : la demande passe par contact@batirpluspro.com.
