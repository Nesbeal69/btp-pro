Projet BÂTIR+ PRO (btp-pro) :
- Coûts Firestore : aucune lecture supplémentaire ; persistance des préférences dans users/{uid} avec repli localStorage.
- RBAC : l'affichage et les presets ne changent jamais les permissions réelles du rôle.
- UI : palette bleu/ardoise, chiffres tabulaires, responsive desktop/tablette/mobile (1 colonne sous mobile).
- Workflow : travailler sur branche dédiée depuis main, garder les tests applicatifs et règles Firestore au vert, ne pas déployer/fusionner sans validation explicite.
