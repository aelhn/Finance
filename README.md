<div align="center">

<img src="app/build/icon.png" width="96" alt="" />

# Finance

**Tout mon argent au même endroit : dépenses, micro-entreprise, placements et capital.**

Comptes, budget, paiements récurrents, Tricount et dettes, ventes STL et Urssaf, PEA et simulation —
une seule appli de bureau pour savoir où est l'argent, ce qui part, ce qui rentre et ce que ça peut devenir.

![Statut](https://img.shields.io/badge/statut-v0.1%20utilisable-6FA3D9?style=flat-square)
![Tests](https://img.shields.io/badge/tests-Vitest-6FBF73?style=flat-square)
![Plateforme](https://img.shields.io/badge/Windows-.exe%20portable-1E1F21?style=flat-square)
![Stack](https://img.shields.io/badge/Electron%20%C2%B7%20React%20%C2%B7%20TypeScript-1E1F21?style=flat-square)

</div>

---

## Aperçu

![Vue d'ensemble](docs/screenshots/accueil.png)

| Opérations | Budget |
|---|---|
| ![Opérations du mois](docs/screenshots/operations.png) | ![Enveloppes du mois](docs/screenshots/budget.png) |
| **Investissement** | **Simulation** |
| ![Portefeuille PEA](docs/screenshots/investissement.png) | ![Simulation à 1, 5 ou 15 ans](docs/screenshots/simulation.png) |
| **Capital** | **Dettes et créances** |
| ![Capital réel et théorique](docs/screenshots/capital.png) | ![Tricount, paiements en plusieurs fois, prêts](docs/screenshots/dettes.png) |
| **Entreprise** | **Récurrents** |
| ![Chiffre d'affaires et Urssaf](docs/screenshots/entreprise.png) | ![Paiements récurrents](docs/screenshots/recurrents.png) |
| **Comptes** | **Paramètres** |
| ![Soldes et historique des comptes](docs/screenshots/comptes.png) | ![Paramètres](docs/screenshots/parametres.png) |

> Captures générées par l'appli elle-même avec des données de démonstration inventées (`npm run screenshots`).

## Ce que fait l'appli

- **Vue d'ensemble** — widgets déplaçables : capital réel et théorique, mois en cours, micro-entreprise, soldes, évolution, à faire, budget, épargne, PEA.
- **Opérations** — le mois en un coup d'œil : dépenses par catégorie, à venir, tableau filtrable, saisie rapide, clic droit, sélection multiple, doublons signalés.
- **Budget** — enveloppes par catégorie, répartition 50 / 30 / 20, épargne possible du mois.
- **Récurrents** — modèles de paiements ajoutés à chaque nouveau mois.
- **Entreprise** — ventes, factures, chiffre d'affaires déclaré, échéances et historique Urssaf.
- **Investissement** — PEA (une ou plusieurs lignes), PEL, cours du jour et indices (Yahoo Finance, saisie manuelle prioritaire), simulation à 1, 5 ou 15 ans, brut ou net d'impôts.
- **Capital** — capital réel et théorique (net d'impôts), évolution et épargne mois par mois, du réel au théorique, où est l'argent.
- **Dettes et créances** — Tricount, paiements en plusieurs fois, prêts.
- **Comptes** — soldes, historique, import des relevés (Crédit Agricole, PayPal, Tricount, Fortuneo) avec règles de reconnaissance.
- **Cloche** — éléments en attente (à confirmer, à catégoriser, Urssaf, échéances, versement visé, Tricount à solder), qu'on peut retirer d'une croix.

## Données

Un seul fichier `finance-data.json` (dans `E:\Finance\`, le programme est dans `programme\`), enregistré à chaque modification, montants en centimes.
Une copie est faite chaque jour à la première ouverture dans `backups/finance-data_AAAA-MM-JJ.json` ; Paramètres permet d'en faire une à la main et de restaurer.
Le fichier est validé à l'ouverture — un fichier invalide n'est jamais écrasé. Aucun numéro de compte complet, aucun relevé conservé ; rien n'est envoyé nulle part, sauf la récupération des cours et des indices.

## Démarrer

```bash
cd app
npm install
node node_modules/electron/install.js
npm run dev          # appli en développement (données de démonstration)
```

| Commande | Rôle |
|---|---|
| `npm test` | tests automatisés (Vitest) |
| `npm run lint` · `npm run typecheck` | ESLint, vérification des types |
| `npm run build` | vérification des types + build de l'interface |
| `npm run install-app` | appli Windows installée dans `E:\Finance\programme\` (ou `FINANCE_HOME`), données dans `E:\Finance\`, raccourci sur le bureau |
| `npm run screenshots` | régénère les captures de ce README (après `npm run build`) |
| `npm run icon` | régénère l'icône de l'appli |

## Stack

TypeScript · Electron · React · Vite · Vitest · electron-builder — Zustand pour l'état, zod pour valider le fichier de données, ECharts pour les graphes, pdf.js pour les relevés PDF, lucide pour les icônes, Manrope embarquée.

## Arborescence

```
Finance/
├─ app/                 code de l'appli
│  ├─ electron/         fenêtre, fichier de données, sauvegardes, captures, icône
│  ├─ scripts/          dev, installation
│  └─ src/
│     ├─ data/          schéma, état, calculs (capital, budget, Urssaf, investissement, dettes, cloche)
│     ├─ import/        relevés CA (CSV, PDF), PayPal, Tricount, Fortuneo
│     └─ pages/         un écran par fichier, et ses fenêtres
├─ docs/conception/     cahier des charges, écrans, maquettes, prototypes d'import
└─ docs/screenshots/    captures du README
```

## Avancement

- [x] Conception et maquettes
- [x] Socle : fenêtre, fichier de données, sauvegarde du jour, navigation, icône
- [x] Opérations, Comptes et imports
- [x] Budget, Récurrents, Dettes et créances
- [x] Entreprise, Investissement, Capital
- [x] Vue d'ensemble, Paramètres
- [x] `.exe` portable
- [ ] Reprise de l'historique
