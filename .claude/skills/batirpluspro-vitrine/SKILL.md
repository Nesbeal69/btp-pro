---
name: batirpluspro-vitrine
description: Concevoir, réécrire ou auditer la vitrine publique de BÂTIR+ PRO (batirpluspro.com), la landing page du SaaS de coordination de chantier. À utiliser pour toute modification de src/vitrine, des textes landing.* des traductions, des sections accueil, profils, fonctionnalités, offres, FAQ ou appel final, du pied de page public, et pour toute demande sur le design, le ton, le responsive, le contraste ou la performance de la page de présentation. Ne concerne pas les écrans de l'application connectée.
---

# Vitrine BÂTIR+ PRO

La page doit convaincre un conducteur de travaux ou un patron de PME du bâtiment, souvent sur son téléphone, entre deux rendez-vous. Il doit comprendre en quelques secondes ce que fait l'outil, vérifier que c'est sérieux, voir le prix et créer son chantier.

« Premium » veut dire ici : précis, lisible, rapide, sans rien de superflu. Pas : spectaculaire.

## Avant de commencer

1. Lire [references/tokens.md](references/tokens.md) : couleurs, tailles, rayons et contrastes réels. Ne pas introduire une valeur absente de ce fichier sans le dire.
2. Lire `src/vitrine/Vitrine.jsx`, `src/vitrine/HeroShowcase.jsx` et les clés `landing.*` de `src/i18n/translations.js`. Le code fait foi sur ce skill.
3. Respecter le périmètre demandé. Une refonte complète a déjà été annulée (`32827ef`) : pour un changement de direction visuelle, montrer une section et obtenir un accord avant d'étendre.

Contraintes techniques :

- React 19, Tailwind 4, icônes `lucide-react`. Pas de nouvelle dépendance pour un effet visuel.
- Tout texte visible passe par `t('landing.…')` et existe en **français, anglais, portugais et roumain**. Le français est la version de référence.
- Un nouveau token se déclare dans `@theme` (`src/index.css`), jamais dans `tailwind.config.js`, qui n'est pas chargé.

## 1. Positionnement et ton

**Ce que c'est** : un logiciel de coordination de chantier. Un espace par chantier réunit planning, demandes de matériel, réclamations et réserves, effectifs, outillage, pointage, causeries sécurité et tchat.

**Pour qui** : conducteurs de travaux, chefs d'équipe, entreprises du BTP. Les compagnons l'utilisent, mais ce sont les responsables qui décident.

**Nom** : « BÂTIR+ PRO » dans la page, `batirpluspro.com` pour le domaine.

### Écrire comme quelqu'un du métier

- Vouvoiement, phrases courtes, verbes d'action : piloter, affecter, valider, relancer, lever une réserve.
- Le vocabulaire du chantier : feuille de route, compagnon, réserve, dépôt, causerie, intérimaire.
- Un fait plutôt qu'un adjectif. Si la phrase reste vraie pour n'importe quel logiciel, la réécrire.
- Un bouton dit ce qui se passe : « Créer mon chantier », « Rejoindre avec un code ». Garder le même libellé partout pour la même action.

| À éviter | À écrire |
|---|---|
| Révolutionnez la gestion de vos chantiers | Pilotez vos chantiers. Vos équipes suivent. |
| Une solution tout-en-un innovante | Planning, réserves, matériel et pointage dans un espace par chantier. |
| Boostez votre productivité | Demandes de matériel suivies jusqu'à la réception. |
| Collaboration fluide et intuitive | L'alerte arrive sur le téléphone du compagnon concerné. |

Mots bannis : révolutionner, booster, libérer le potentiel, nouvelle génération, écosystème, expérience fluide, solution innovante, sans effort, « propulsé par l'IA ». Pas de point d'exclamation, pas d'emoji, pas de titre en « X. Y. Z. » répété d'une section à l'autre.

### Ne rien affirmer sans preuve

Aucun témoignage, logo client, note, nombre d'utilisateurs, gain de temps ou certification inventés, même en texte provisoire. S'il manque une preuve, demander au propriétaire du projet ou retirer l'emplacement.

Où vérifier un fait :

| Fait | Source |
|---|---|
| Limites des formules | `functions/billingPlans.js` |
| Prix affichés | `landing.proPrice`, à garder alignés sur Stripe |
| Modules existants | `moduleCatalog` dans `Vitrine.jsx`, et l'application elle-même |
| Hébergement, données | Textes légaux de `src/components/PrivacyFooter.jsx` |

## 2. Direction artistique

### Décisions du propriétaire (24 décembre 2026)

En ligne depuis cette date. Elles priment sur les règles générales ci-dessous ; ne pas les défaire sans accord.

- **Accueil en deux colonnes** dès 1024 px : textes à gauche, aperçu du produit à droite. En dessous, textes centrés puis aperçu.
- **Deux couches, jamais une image unique** : un fond bleu et cyan très clair avec le chantier et la grue estompés, puis l'aperçu dessiné en HTML dans `HeroShowcase.jsx`. Aucun texte d'interface dans une image, aucun cadre de capture d'écran.
- **Aperçu** : un téléphone et quatre cartes (feuille de route, planning du jour, matériel et réclamations, causerie signée) qui mordent sur ses bords, sans cacher ses textes. Données d'exemple traduites ; rien n'y est cliquable.
- **Navbar en languette blanche** découpée dans le cadre arrondi de l'accueil, liens à droite, bouton noir en pastille. Les liens restent visibles sur ordinateur dès 1024 px : ne pas les replier dans un menu.

**Principe : un document de chantier bien tenu.** Des surfaces claires, des alignements nets, une seule couleur qui signifie « agir ici », et le produit montré tel qu'il est.

### Surfaces

- Blanc et `slate-50` en alternance, séparés par un filet `slate-200` ou par l'espace, pas les deux.
- **Une seule section sombre pleine largeur**, en `blue-950`, au milieu de la page : « Pensé pour le terrain ». Elle marque un temps fort ; une deuxième l'annulerait.
- Une bordure ou une ombre par carte, pas les deux au repos. Les ombres larges sont réservées à l'aperçu du produit, dont les cartes gardent aussi une bordure pour se détacher du téléphone.

### Accent unique

- `blue-700` porte l'action : bouton principal, lien, état actif. `blue-800` au survol. Exception : « Créer mon chantier » est en `slate-950` dans la navbar.
- `sky-300` est la traduction de l'accent sur `blue-950`, pas une seconde couleur. Jamais en texte sur fond clair.
- L'émeraude signale un statut (« Gratuit »), l'ambre une alerte dans l'aperçu de l'accueil, jamais une décoration. Pas de violet, d'orange « chantier » ni de rayures jaune et noir.
- Un seul bouton plein par écran visible, sans compter la pastille de la navbar ; les autres actions sont en contour ou en lien.

### Typographie : deux rôles, bien séparés

- **Titres** : graisse forte, interlettrage serré, interligne de 1,05 à 1,2, trois lignes maximum à 360 px.
- **Texte** : graisse normale, 16 px pour les introductions, 14 px minimum pour les cartes, interligne de 1,5 à 1,75, 65 caractères par ligne environ.
- Aujourd'hui, les deux rôles utilisent la police système. Adopter un vrai duo de polices est une **décision de marque à faire valider**, pas un détail à glisser dans une autre tâche. Critères :
  - une police de titre à caractère net, une police de texte très lisible à 14 px ;
  - diacritiques français, portugais et roumains complets (`â ç ã õ ă î ș ț`) et chiffres tabulaires ;
  - fichiers WOFF2 hébergés dans le projet, deux au maximum, `font-display: swap`, polices de secours aux proportions proches ; pas d'appel à Google Fonts ;
  - déclaration dans `@theme`, puis mise à jour de `tokens.md`.

### Chiffres

`tabular-nums` sur les prix, quantités, heures, dates et compteurs. Format français : `89 €`, `1 250 €`, `7 h 30`, avec espace insécable avant l'unité. Dans les autres langues, suivre leur usage.

### Anti-clichés

À ne pas ajouter, et à retirer quand la section est retravaillée :

- texte en dégradé, halos flous, formes abstraites, effet verre ;
- grille de cartes identiques « icône, titre, deux lignes » comme réponse à tout ;
- surtitre en capitales espacées au-dessus de chaque titre ;
- encadrés qui flottent en boucle autour d'une capture ;
- cartes qui se soulèvent au survol alors qu'elles ne sont pas cliquables ;
- tout centré, tout arrondi, tout animé ;
- images générées, ouvriers de banque d'images souriants, faux tableaux de bord montrant des fonctions qui n'existent pas.

Tests : si on masque le logo, reconnaît-on un outil de chantier ? Si on retire un élément, perd-on une information ? Sinon, le retirer.

### Images

Dans l'accueil, l'aperçu reste en HTML : net à toutes les tailles et traduit. Il ne montre que des fonctions existantes. Ailleurs, de vraies captures, avec des données crédibles et **anonymisées avant export**. Un flou CSS ne protège rien : le fichier reste téléchargeable. Ni nom d'occupant, ni téléphone, ni adresse réelle. Une photo de chantier doit montrer un vrai travail et ne jamais gêner la lecture.

### Mouvement

Une apparition discrète au défilement suffit. `prefers-reduced-motion` toujours respecté, contenu visible sans JavaScript d'animation, aucune boucle infinie nouvelle.

## 3. Architecture de la page

Ordre cible. Chaque section répond à une question du visiteur ; si elle n'y répond pas, elle sort.

| # | Section | Question | Contenu |
|---|---|---|---|
| 1 | Accueil | C'est quoi, pour moi ? | Titre, une phrase, deux actions, aperçu du produit |
| 2 | Réassurance terrain | C'est sérieux ? | 3 ou 4 faits vérifiables |
| 3 | Scènes d'usage | Ça change quoi dans ma journée ? | 3 situations concrètes |
| 4 | Terrain (sombre) | Mes gars vont s'en servir ? | Alertes, mode repos, 4 langues, mobile |
| 5 | Démarrage et accès | C'est long ? Qui voit quoi ? | 3 étapes, droits par rôle, hébergement |
| 6 | Offres | Combien ? | Essentiel et Pro côte à côte |
| 7 | FAQ | Et si… ? | 4 à 6 questions |
| 8 | Appel final | Je fais quoi ? | Une phrase, un bouton, un contact |

État actuel : les scènes d'usage sont des onglets par profil suivis d'une grille de huit modules, et **la FAQ n'existe pas**. Conserver les ancres existantes (`#accueil`, `#profils`, `#fonctionnalites`, `#demarrage`, `#offres`, `#securite`, `#contact`) ou mettre à jour le menu en même temps.

### Accueil

- Le titre annonce le résultat en moins de dix mots ; la phrase d'appui nomme les objets concrets.
- Action principale « Créer mon chantier », secondaire « Voir les fonctionnalités ». « Rejoindre avec un code » reste un lien : c'est le chemin des équipes invitées.
- Après une modification de l'aperçu ou de la navbar, vérifier dans les quatre langues qu'aucune carte ne cache un texte et que rien ne déborde, notamment à 1024, 1184 et 1280 px, où la disposition change.
- À 360 × 740, le titre, la phrase et l'action principale sont visibles sans défiler.

### Réassurance

Uniquement du vérifiable : accès validés par le responsable, droits par rôle et par équipe, quatre langues, base de données à Paris. Dire « base de données située en région Paris », pas « 100 % français » : le site est hébergé par Vercel, une société américaine.

### Scènes d'usage

Une scène = un moment, une personne, un geste, un résultat, avec la capture correspondante. Trois scènes valent mieux que huit cartes. Exemples appuyés sur des fonctions existantes :

- **La veille au soir**, le chef d'équipe prépare la feuille de route ; le compagnon reçoit l'alerte.
- **Sur place**, une réserve est localisée par bâtiment, étage et logement, puis affectée à une équipe.
- **En fin de semaine**, les heures sont saisies et le responsable les contrôle.

La liste complète des modules peut suivre, en version compacte.

### Offres

- Deux formules, prix visible sans clic, différence compréhensible en cinq secondes : un chantier et son équipe, ou plusieurs.
- Le prix est l'élément le plus lisible de la carte après le nom, pas un petit badge.
- Mensuel et annuel affichés ensemble. Préciser HT ou TTC dès que le propriétaire l'a confirmé ; ne pas le deviner.
- Dire les limites d'Essentiel aussi clairement que ses avantages. Pas de fausse urgence, de prix barré ni de « le plus populaire » sans donnée.

### FAQ

Réponse directe dès le premier mot, trois phrases maximum. Éléments natifs `<details>` et `<summary>`. Questions dont la réponse est déjà établie dans le projet :

- Essentiel est-il vraiment gratuit ? (limites, pas de carte bancaire à l'inscription)
- Mes compagnons doivent-ils installer une application ? (ajout à l'écran d'accueil, sans store)
- Qui voit les informations du chantier ? (validation, rôle, équipe)
- Dans quelles langues ? (français, anglais, portugais, roumain)
- Où sont hébergées les données ?

Résiliation, engagement, fonctionnement hors connexion, assistance : demander la réponse avant de publier la question.

### Appel final

Une phrase, le même bouton qu'à l'accueil, « Rejoindre avec un code » et l'adresse de contact. Aucun nouvel argument.

## 4. Standards techniques

### Responsive : 360 px d'abord

- Vérifier à **360**, 390, 768, 1024, 1184, 1280 et 1536 px. Aucun défilement horizontal ; `overflow-x-clip` sur la racine peut masquer un débordement, donc mesurer les éléments.
- Zones tactiles de 44 × 44 px minimum, espacées de 8 px. Corps de texte à 16 px pour les introductions ; rien d'utile sous 12 px.
- Boutons d'action en pleine largeur sous `sm`. Aucune information réservée au survol ou à l'ordinateur.
- Tester les quatre langues : le portugais et le roumain peuvent allonger les libellés.

### Accessibilité

- Contraste **≥ 4,5:1 pour tout texte**, gros titres, survol et états actifs compris ; ≥ 3:1 pour les icônes porteuses de sens, les contours de champs et le focus.
- Dans l'accueil, texte en `slate-800`, `slate-950`, `blue-700` ou `blue-800`, et décor assez estompé pour ne jamais gêner la lecture.
- Focus clavier visible sur chaque élément interactif, un seul `h1`, niveaux de titres sans saut, `alt` utile ou vide si décoratif.
- Onglets : flèches du clavier, `aria-controls` et `aria-labelledby`, pas seulement `role="tab"`.
- Page utilisable avec un zoom de 200 %.

### Performance

Objectifs sur mobile, en 4G simulée : **LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms**.

- Images en WebP ou AVIF, à deux fois la taille affichée au plus, avec `width` et `height`. Une image d'accueil : 200 Ko maximum ; un logo : 20 Ko maximum.
- `fetchPriority="high"` sur l'image LCP seulement ; `loading="lazy"` sous la ligne de flottaison.
- La vitrine ne doit pas faire télécharger l'application : charger à la demande ce qui n'est pas nécessaire au visiteur.
- Animer seulement `transform` et `opacity`. Éviter les grands flous CSS, coûteux sur les téléphones d'entrée de gamme : préférer une image déjà floutée.

### Référencement et partage

`<title>` descriptif, meta description, URL canonique, balises Open Graph avec image dédiée.

## 5. Écarts connus

Relevés dans le code le 24 décembre 2026. Vérifier qu'ils existent encore. Les corriger quand la tâche touche la zone concernée, sinon les signaler sans élargir le périmètre.

| Écart | Où |
|---|---|
| Les CGU annoncent un accès gratuit « pendant la phase de lancement » et des offres « Multi-chantiers » et « Sur-mesure » sur devis ; la page vend Pro à 89 €/mois. **À faire trancher par le propriétaire.** | `PrivacyFooter.jsx`, section 5 des CGU |
| Logo de 2000 × 2000 px et 1,4 Mo affiché à 40 px | `public/logo-off.png` |
| Halos flous, surtitre à chaque section, cartes non cliquables qui se soulèvent au survol | `Vitrine.jsx` |
| Textes de 9 et 11 px | Signature du logo, surtitres et badges des offres |
| Zones tactiles sous 44 px : sélecteur de langue (40 px), liens et boutons du menu mobile (environ 40 px) | `LanguageSelector.jsx`, `Vitrine.jsx` |
| Onglets « Pour qui » sans flèches du clavier ni `aria-controls` | `Vitrine.jsx` |
| Rendu jamais vérifié sous Safari et iPhone (bords de la navbar, fondus) | Accueil |
| Images inutilisées : `hero-batir-plus.webp`, `hero-chantier.jpg`, `mobile-preview.webp`, `vitrine-dashboard.webp` | `public/` |
| Pas de FAQ, pas de `tabular-nums` sur les prix | `Vitrine.jsx` |
| Pas de meta description ni d'Open Graph ; titre réduit au nom | `index.html` |
| Vitrine importée directement dans `App.jsx`, donc livrée avec le paquet principal (1,94 Mo avant compression) | `App.jsx` |

## 6. Audit avant livraison

Ouvrir la page dans un navigateur, en visiteur déconnecté. Ne cocher que ce qui a été réellement vérifié ; déclarer le reste « non vérifié ».

**Message**
- [ ] En cinq secondes, on sait ce que c'est, pour qui et quoi faire.
- [ ] Aucun mot banni, aucune phrase valable pour n'importe quel logiciel.
- [ ] Chaque affirmation, chiffre et limite a une source dans le projet.
- [ ] Prix et limites identiques dans la page, le code, Stripe et les CGU.

**Design**
- [ ] Une section sombre pleine largeur, un accent, un bouton plein par écran visible (hors navbar).
- [ ] Aucun cliché de la liste ajouté.
- [ ] Couleurs, rayons et tailles présents dans `tokens.md`, ou ajout signalé.
- [ ] Prix et quantités en `tabular-nums`.
- [ ] Aperçu fidèle aux fonctions existantes ; captures réelles et anonymisées à la source.

**Responsive et accessibilité**
- [ ] 360, 390, 768, 1024, 1184, 1280 et 1536 px contrôlés, sans débordement.
- [ ] À 360 × 740, action principale visible sans défiler.
- [ ] Contrastes calculés, survol et texte sur le décor compris.
- [ ] Parcours complet au clavier, focus visible, menu mobile compris.
- [ ] Mouvement réduit et zoom de 200 % testés.

**Technique**
- [ ] Quatre langues complètes et affichées sans casse.
- [ ] « Créer mon chantier », « Rejoindre avec un code » et « Se connecter » ouvrent le bon écran.
- [ ] Ancres du menu, liens légaux et adresse de contact fonctionnels.
- [ ] Images dans le budget ; LCP, CLS et INP mesurés ou déclarés non mesurés.
- [ ] `npm run lint` et `npm run build` passent, console sans erreur.
- [ ] `tokens.md` et les écarts connus mis à jour si nécessaire.

**Compte rendu** : ce qui a changé, ce qui a été vérifié et comment, ce qui reste à décider. Joindre une capture à 360 px et une à 1280 px.
