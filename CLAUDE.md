# Finance

Appli desktop perso (Windows, 1920 × 1080), 4e de la suite Workflow / Career / Atelier : tout le volet financier d'Axel dans une seule appli — perso (opérations, budget, récurrents, dettes, Tricount), micro-entreprise (ventes STL, factures, Urssaf), investissement (PEA, PEL, cours, simulation) et capital (réel / théorique).

## Où sont les choses
- **Code** : `E:\Dev_Projects\Finance` (dépôt Git, ce fichier à la racine).
- **Conception** : ce dossier de migration (`C:\Users\Axel\Downloads\Finance_Conception\migration\`), copié ou lu sur place :
  - `cahier-des-charges.md` — la spec (règles, modèle de données, imports, écrans). Fait foi.
  - `ECRANS.md` — fenêtres, menus, animations, comportements écran par écran + **points de vigilance**.
  - `maquettes/*.dc.html` — maquettes cliquables **hors ligne** (ouvrir `index.html`). Moteur maison dans `maquettes/_moteur/` (React 18 + interpréteur de gabarit) : sert à les lire, pas à coder l'appli.
  - `captures/*.png` — une capture 1920 × 1080 par écran.
  - `prototypes-import/` — parseurs Python testés (CA CSV + PDF, Fortuneo PDF) à porter en TypeScript.
  - `README-depot.md` — brouillon du README du dépôt, au format de Workflow.
- **Données réelles** (relevés, exports) : `C:\Users\Axel\Downloads\Finance_Conception\Datas\` — **lire sur place**, ne jamais les copier dans le dépôt.
- **Projets de référence** (code à reprendre : coque, store JSON, zod, sauvegardes, ECharts, build, CI) : `C:\Users\Axel\Downloads\Finance_Conception\base_material\`
  - `Workflow-main\Workflow-main\` (Dashboard à widgets, zoom ECharts, `parseDuration`, README, captures `npm run screenshots`)
  - `Career-main\Career-main\` (Paramètres, `settings.css`, couche données)
  - `Atelier-main\Atelier-main\`
  En lecture seule ; ne pas versionner.
- **Données de l'appli installée** : `E:\Finance\finance-data.json` + sauvegardes du jour ; programme dans `E:\Finance\programme\` (une livraison ne remplace que `programme\`).

## Fin de vie et sécurité
- À terme le dossier `E:\Dev_Projects\Finance` sera **supprimé** : seul `E:\Finance\` reste sur le PC (exe, données, sauvegardes). Le code vit sur GitHub, qui doit donc contenir de quoi tout reprendre : copier ce dossier de migration dans `docs/conception/` du dépôt, **sauf** ce qui est sensible.
- Sensible = reste en local, jamais sur GitHub : relevés et exports, `finance-data.json`, sauvegardes, factures PDF, `.env`, jetons, noms et numéros réels. Le nom du titulaire et les noms Tricount sont des **paramètres**, jamais en dur.
- Dépôt privé, Dependabot actif, aucun secret dans la CI. Un secret poussé par erreur se **révoque** (le supprimer du fichier ne suffit pas).

## Stack
TypeScript, Electron, React, Vite, Zustand, zod, date-fns, lucide-react, ECharts, exceljs, Manrope embarquée ; Vitest ; electron-builder (cible `dir` + `scripts/install.cjs`). Après un `npm install` neuf : `node node_modules/electron/install.js`.

## Git et GitHub
- Dépôt privé `aelhn/Finance`, branche `main`.
- Authentification par **jeton** : Axel le saisit lui-même. Pour déclencher la fenêtre d'identification (Git Credential Manager), **tenter un `git push`** une fois le dépôt distant configuré ; ne jamais demander le jeton dans la conversation ni l'écrire dans un fichier.
- `.gitignore` dès le premier commit : `node_modules/`, sorties de build, `.env*`, `*.csv`, `*.CSV`, `*.pdf`, `*.xlsx`, `Datas/`, `base_material/`, `finance-data*.json`. Vérifier `git status` avant chaque commit : **aucun relevé ni donnée perso sur GitHub**.
- **CI GitHub Actions** à chaque push / PR : `npm ci` → `npm run lint` → `npm run typecheck` → `npm test` (Vitest) → `npm run build`. Un push rouge ne se livre pas.
- **Tests** obligatoires (fixtures **anonymisées**, montants et noms inventés) : soldes, virements internes neutres, débit différé, Tricount, capital réel / théorique, impôts PEA, CA et Urssaf, simulation, parsing des montants, **chaque format d'import** (CA CSV, CA PDF avec contrôle des soldes, PayPal multi-devises, Tricount, Fortuneo PDF), schéma et migrations.
- CLI npm : `dev`, `build`, `test`, `lint`, `typecheck`, `screenshots`, `install-app`.

## Icône
- À créer dès la mise en place, **cohérente avec Workflow et Career** : même recette que leur `app/electron/icon.cjs` (à reprendre tel quel), un SVG 512 × 512 rendu par Electron en `app/build/icon.png` :
  - carré `rect x=16 y=16 width=480 height=480 rx=120`, rempli de la teinte de l'appli : **#6FA3D9** pour Finance (Workflow #D2B072 or, Career vert) ;
  - la lettre dessinée **au trait**, couleur **#1E1F21**, `stroke-width` 44 à 48, bouts et angles arrondis, comme le W de Workflow. Pour Finance, un **F** : `M176 400V112h176 M176 256h144` (à ajuster à l'œil pour l'équilibre).
- Script `npm run icon`, plus `app/build/icon.ico` multi-tailles (16 à 256 px) pour electron-builder, la fenêtre et le raccourci. Même logo en petit dans la barre latérale.
- La faire valider par Axel avant de l'intégrer.

## Méthode de travail
- Faire valider chaque étape avant la suivante ; un écran à la fois, en suivant la maquette et `ECRANS.md`.
- Vérifier chaque écran en capture (1920 × 1080) avant de le dire fini.
- Chat court ; le détail va dans les docs. Tutoyer Axel ; l'interface reste au **vouvoiement**. Pas de symbole « § » dans les réponses.
- UI en français ; code et identifiants en anglais.
- Fichiers : relire un fichier en entier avant de le réécrire, petites modifications par édition, jamais de boucle d'écritures qui échoue.
- README du dépôt : **même présentation que Workflow** (bloc centré icône + titre + accroche + badges, Aperçu en captures, Ce que fait l'appli, Données, Démarrer, Stack, Arborescence, Avancement). Captures générées par l'appli avec des données de démonstration.

## Reprise et imports faits avec Claude
Règles fixées avec Axel pendant la reprise de l'historique ; à appliquer quand il envoie les relevés d'un mois (banque + PayPal, + Fortuneo s'il y en a). Elles ne valent pas pour sa saisie manuelle dans l'appli.
- **On suit l'argent qui part et qui arrive**, pas son chemin. La banque fait foi pour les soldes ; une saisie de ses Excel sans ligne bancaire n'est pas ajoutée, sauf pour détailler un débit global (carte sans détail, virement vers une autre plateforme).
- **PayPal est un intermédiaire** : ses achats et paiements reçus vont sur le compte chèque, « via PayPal » en note ; aucun virement chèque ↔ PayPal. Rapprochement PayPal ↔ banque au montant, à 1 ou 2 jours près.
- **Paiement en plusieurs fois** : une dette « en N fois » dont le titre est l'**objet** (pas la boutique, qui va dans Organisme) ; échéances « Objet k/N », numérotées dans l'ordre des dates, sur le compte qui paie (la carte si PayPal est alimenté par la carte). Acompte et solde d'une précommande = deux dettes (« · acompte », « · balance »).
- **Notes de ses Excel** : « k/N » ou « Nx » = échéances ; « xN » seul = quantité ; « cadeau … 1/4 », « trajet … 1/4 » = quantités. Sa catégorie et sa note l'emportent sur les règles.
- **Carte à débit différé** : un achat passé après l'arrêté (avant-dernier jour ouvré du mois) compte dans le mois suivant (`budgetMonth`).
- **Virement vers Revolut** = dépense, catégorie Imprévu.
- Ne modifier que les lignes qu'Axel désigne ; proposer avant de remanier en masse. Un écart de solde ne devient jamais une notification.

## Limites
- **Demander** : nouvelle dépendance, changement de schéma, suppression de données, nouvelle source de cours / indices.
- **Jamais** : données perso dans le dépôt · écraser un JSON invalide · supprimer les sauvegardes · se connecter aux banques (la synchro DSP2 est une idée pour plus tard, cahier 14 bis) · valeurs de marché inventées · présenter une simulation comme un conseil.
