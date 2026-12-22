# Tokens réels de la vitrine

Relevé du code le 22 décembre 2026. Rien n'est proposé ici : ce fichier décrit l'existant. Si le code a changé, le code fait foi ; mettre ce fichier à jour dans le même commit.

Sources : `src/vitrine/Vitrine.jsx`, `src/components/PrivacyFooter.jsx`, `src/i18n/LanguageSelector.jsx`, `src/index.css`, `index.html`, `public/manifest.json`, `node_modules/tailwindcss/theme.css` (Tailwind 4.3.5).

## À savoir avant de toucher aux styles

- **Aucune variable CSS propre au projet.** `src/index.css` ne contient pas de bloc `@theme`. Toutes les couleurs, tailles et ombres viennent du thème par défaut de Tailwind, via les classes utilitaires.
- **Aucune police de marque.** Ni `@font-face`, ni Google Fonts, ni `font-family` : la vitrine s'affiche dans la police système.
- **`tailwind.config.js` n'est pas chargé.** Tailwind 4 l'ignore sans directive `@config`, absente de `src/index.css`. Il est vide de toute façon (`extend: {}`). Un nouveau token se déclare dans un bloc `@theme` de `src/index.css`.
- Les noms `brand`, `brand-hover`, `steel` et `steel-soft`, visibles dans l'historique Git, viennent de la refonte `76c552e`, annulée par `32827ef`. **Ils n'existent plus** : ne pas les utiliser.

## Couleurs

Les variables sont celles générées par Tailwind. La valeur `oklch` est la vraie ; l'hexadécimal est sa conversion sRGB arrondie, pour les outils de design.

### Bleu : couleur d'action et de marque

| Variable | oklch | Hex | Emploi actuel |
|---|---|---|---|
| `--color-blue-50` | `97% .014 254.604` | `#eff6ff` | Fond des pastilles d'icônes, survol des boutons blancs, texte de l'offre Pro |
| `--color-blue-100` | `93.2% .032 255.585` | `#dbeafe` | Bordures douces, texte secondaire sur bleu |
| `--color-blue-200` | `88.2% .059 254.128` | `#bedbff` | Bordure du badge d'accueil, filet des étapes |
| `--color-blue-400` | `70.7% .165 254.624` | `#51a2ff` | Milieu du filet des étapes |
| `--color-blue-500` | `62.3% .214 259.815` | `#2b7fff` | Anneau de focus du sélecteur de langue |
| `--color-blue-600` | `54.6% .245 262.881` | `#155dfc` | « PRO » du logo texte, coches |
| `--color-blue-700` | `48.8% .243 264.376` | `#1447e6` | **Accent principal** : boutons, surtitres, icônes, contour de focus, offre Pro, appel final |
| `--color-blue-800` | `42.4% .199 265.638` | `#193cb8` | Survol des boutons, seconde ligne du titre d'accueil, texte sur bouton blanc, dégradés |
| `--color-blue-900` | `37.9% .146 265.522` | `#1c398e` | Ombres teintées seulement (`/5`) |
| `--color-blue-950` | `28.2% .091 267.935` | `#162456` | **Section sombre** « Pensé pour le terrain », logo texte, ombres |

### Ciel : appui, sur fond sombre

| Variable | oklch | Hex | Emploi actuel |
|---|---|---|---|
| `--color-sky-200` | `90.1% .058 230.902` | `#b8e6fe` | Surtitre et coches de l'offre Pro, badge « Un périmètre clair » |
| `--color-sky-300` | `82.8% .111 230.318` | `#74d4ff` | Surtitre et icônes sur `blue-950` |
| `--color-sky-400` | `74.6% .16 232.661` | `#00bcff` | Halo de l'appel final, fond d'icône `/10` |
| `--color-sky-500` | `68.5% .169 237.323` | `#00a6f4` | Halo flou `/15` |

### Ardoise : neutres

| Variable | oklch | Hex | Emploi actuel |
|---|---|---|---|
| blanc (`--color-white`) | – | `#ffffff` | Fond de page, cartes |
| `--color-slate-50` | `98.4% .003 247.858` | `#f8fafc` | Fond des sections alternées et du pied de page |
| `--color-slate-100` | `96.8% .007 247.896` | `#f1f5f9` | Fond de l'accueil sous la photo, filets du menu |
| `--color-slate-200` | `92.9% .013 255.508` | `#e2e8f0` | Bordure standard |
| `--color-slate-300` | `86.9% .022 252.894` | `#cad5e2` | Bordure des boutons secondaires, texte sur `blue-950` |
| `--color-slate-400` | `70.4% .04 256.788` | `#90a1b9` | Icône de fermeture de la fenêtre légale |
| `--color-slate-500` | `55.4% .046 257.417` | `#62748e` | Légendes, mention sous les offres |
| `--color-slate-600` | `44.6% .043 257.281` | `#45556c` | Texte courant |
| `--color-slate-700` | `37.2% .044 257.287` | `#314158` | Listes, liens du menu |
| `--color-slate-800` | `27.9% .041 260.031` | `#1d293d` | Texte sur la photo d'accueil |
| `--color-slate-900` | `20.8% .042 265.755` | `#0f172b` | Couleur de texte par défaut de la page |
| `--color-slate-950` | `12.9% .042 264.695` | `#020618` | Titres, cadre du téléphone |

### Émeraude : statut uniquement

| Variable | oklch | Hex | Emploi actuel |
|---|---|---|---|
| `--color-emerald-50` | `97.9% .021 166.113` | `#ecfdf5` | Fond du badge « Gratuit » |
| `--color-emerald-200` | `90.5% .093 164.15` | `#a4f4cf` | Contour du badge « Gratuit » |
| `--color-emerald-600` | `59.6% .145 163.225` | `#009966` | Icône du pied de page sans logo (hors vitrine) |
| `--color-emerald-700` | `50.8% .118 165.612` | `#007a55` | Texte du badge « Gratuit » |

### Valeurs en dur

- `theme-color` et `theme_color` : `#0f172a` (`index.html`, `public/manifest.json`)
- `background_color` : `#ffffff` (`public/manifest.json`)

### Contrastes calculés (WCAG 2)

| Texte / fond | Ratio | ≥ 4,5 |
|---|---|---|
| `slate-950` / blanc | 20,17 | oui |
| `slate-600` / blanc | 7,56 | oui |
| `slate-600` / `slate-50` | 7,23 | oui |
| `slate-500` / blanc | 4,77 | oui, de peu |
| `slate-500` / `slate-50` | 4,55 | oui, à la limite |
| `slate-400` / blanc | 2,63 | **non** |
| `blue-700` / blanc (ou l'inverse) | 6,82 | oui |
| `blue-700` / `slate-50` | 6,52 | oui |
| `blue-700` / `blue-50` | 6,26 | oui |
| blanc / `blue-600` | 5,26 | oui |
| blanc / `blue-500` | 3,76 | **non** |
| blanc / `blue-800` | 8,84 | oui |
| blanc / `blue-950` | 14,72 | oui |
| `slate-300` / `blue-950` | 9,92 | oui |
| `sky-300` / `blue-950` | 8,84 | oui |
| `sky-200` / `blue-700` | 5,14 | oui |
| `sky-300` / blanc | 1,67 | **non** |
| `emerald-700` / `emerald-50` | 5,09 | oui |

Accueil, voile `bg-white/75` au-dessus d'un pixel noir (pire cas théorique) : `slate-950` 11,00 ; `slate-800` 7,99 ; `blue-800` 4,82 ; `blue-700` 3,72 (**non**).

## Typographie

`--default-font-family: var(--font-sans)`, avec :

```css
--font-sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', 'Noto Sans', Arial,
  sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji';
```

| Rôle | Classes actuelles |
|---|---|
| Titre d'accueil (h1) | `text-[2rem] sm:text-5xl 2xl:text-6xl font-black leading-[1.05] tracking-tight` (32 / 48 / 60 px) |
| Titre de section (h2) | `text-3xl sm:text-4xl font-black tracking-tight` (30 / 36 px) |
| Titre de l'appel final | `text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight` (30 / 36 / 48 px) |
| Titre de carte (h3) | `text-base font-black` ; profils `text-2xl sm:text-3xl` ; offres `text-2xl` |
| Surtitre | `text-xs font-bold uppercase tracking-[0.2em]` |
| Introduction de section | `text-base leading-7` |
| Texte de carte | `text-sm leading-6` |
| Boutons | `text-sm font-black` ou `font-bold` |
| Plus petits textes | `text-[11px]` (badges des offres) |

Graisses utilisées : 300 (« PRO » du logo), 500, 600, 700, 900. `tabular-nums` est utilisé dans l'application, **pas encore dans la vitrine**.

## Formes et mise en page

| Élément | Valeur actuelle |
|---|---|
| Largeur de contenu | `max-w-7xl` (80rem), marges `px-4 sm:px-6 lg:px-8` |
| Espacement de section | `py-20 lg:py-24` (80 / 96 px) |
| En-tête | collant, `h-[72px]`, `bg-white/90 backdrop-blur-md` ; ancres en `scroll-mt-24` |
| Points de rupture utilisés | `sm` 40rem, `md` 48rem, `lg` 64rem, `xl` 80rem, `2xl` 96rem |
| Boutons, pastilles d'icônes | `rounded-xl` (`--radius-xl` : 0.75rem) |
| Cartes | `rounded-2xl` (`--radius-2xl` : 1rem) |
| Grands panneaux, offres | `rounded-3xl` (`--radius-3xl` : 1.5rem) |
| Appel final | `rounded-[2rem]` |
| Badges | `rounded-full` |
| Ombres | `shadow-sm` à `shadow-2xl`, teintées `blue-700/25` ou `/30`, et `blue-950/20` à `/60` |

## Mouvement (`src/index.css`)

| Nom | Définition |
|---|---|
| `[data-reveal]` | opacité `0.7s ease`, translation de 18 px en `0.7s cubic-bezier(0.2, 0.7, 0.2, 1)` ; actif seulement sous `.vitrine-reveal-ready` |

`prefers-reduced-motion: reduce` le désactive. Les éléments d'une grille se décalent de 70 à 90 ms (`transitionDelay`).

## Icônes et images

Icônes : `lucide-react` exclusivement, de 14 à 22 px.

| Fichier (`public/`) | Dimensions | Poids | Emploi |
|---|---|---|---|
| `logo-vitrine.webp` | 120 × 120 | 5 Ko | En-tête (40 px) et pied de page (32 px) |
| `logo-off.png` | 2000 × 2000 | 1 400 Ko | Application et écran de connexion, plus dans la vitrine |
| `hero-chantier-fond.webp` | 960 × 640 | 78 Ko | Fond de l'accueil, `blur-sm` + voile `bg-white/75` |
| `hero-chantier.jpg` | 1920 × 1280 | 341 Ko | Original net du précédent, non chargé par la page |
| `mobile-preview.webp` | 780 × 1640 | 77 Ko | Téléphone, seule capture affichée sous 640 px |
| `vitrine-dashboard.webp` | 1600 × 993 | 60 Ko | Maquette du tableau de bord, à partir de 640 px |

`mobile-preview.webp` est une capture de l'application lancée en local. `vitrine-dashboard.webp` est une **maquette composée** à la demande du propriétaire : le graphique des heures et la liste d'équipe n'existent pas sur l'accueil réel. Chantier et noms fictifs dans les deux.

Le logo est bleu marine et bleu ciel, avec une maison, un immeuble et un casque. `logo.png` porte le nom « BÂTIR+ PRO » ; `logo-off.png` est la version sans texte. Ses teintes ne sont définies nulle part dans le code : ne pas en déduire de tokens.
