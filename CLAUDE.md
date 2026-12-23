Projet BÂTIR+ PRO (btp-pro) :
- Coûts Firestore : aucune lecture supplémentaire ; persistance des préférences dans users/{uid} avec repli localStorage.
- RBAC : l'affichage et les presets ne changent jamais les permissions réelles du rôle.
- UI : palette lilas/ardoise de l'aperçu validé, définie par `.app-theme` dans `src/index.css` (application connectée seulement ; vitrine, connexion et onboarding gardent leurs couleurs) :
  - plein écran sans cadre, un seul défilement (celui de la page), barre latérale collée au bord ; fond lilas clair `#f5f5fb`, cartes blanches à bordure fine et ombre douce ;
  - texte `#14151f` / `#4d5166`, liens et sélection pervenche `#454db5`, action principale en pilule sombre `#151a29` (`app-cta`) ;
  - modules sur l'accueil : pêche = matériel, bleu = réclamations, lilas = heures pointées, vert = équipe terrain ;
  - police Mulish hébergée avec l'application ; textes en contraste AA (testé).
- UI : chiffres tabulaires, responsive desktop/tablette/mobile (1 colonne sous mobile).
- Workflow : travailler sur branche dédiée depuis main, garder les tests applicatifs et règles Firestore au vert, ne pas déployer/fusionner sans validation explicite.
