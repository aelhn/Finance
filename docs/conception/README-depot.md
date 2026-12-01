<div align="center">

<img src="app/build/icon.png" width="96" alt="" />

# Finance

**Tout mon argent au même endroit : dépenses, micro-entreprise, placements et capital.**

Comptes, budget, paiements récurrents, Tricount et dettes, ventes STL et Urssaf, PEA et simulation —
une seule appli de bureau pour savoir où est l'argent, ce qui part, ce qui rentre et ce que ça peut devenir.

![Statut](https://img.shields.io/badge/statut-en%20conception-6FA3D9?style=flat-square)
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
| **Entreprise** | **Import de relevé** |
| ![Chiffre d'affaires et Urssaf](docs/screenshots/entreprise.png) | ![Fenêtre d'import](docs/screenshots/import.png) |

> Captures générées par l'appli elle-même avec des données de démonstration (`npm run screenshots`).

## Ce que fait l'appli

- **Vue d'ensemble** — widgets déplaçables : capital, mois en cours, soldes des comptes, à faire, budget, épargne, PEA.
- **Opérations** — le mois en un coup d'œil : dépenses par catégorie, à venir, tableau filtrable, saisie rapide, clic droit, sélection multiple.
- **Budget** — enveloppes par catégorie, répartition 50 / 30 / 20, épargne possible du mois.
- **Récurrents** — modèles de paiements ajoutés à chaque nouveau mois.
- **Entreprise** — ventes, factures, chiffre d'affaires, échéances et historique Urssaf.
- **Investissement** — PEA (une ou plusieurs lignes), PEL, cours du jour, simulation avec indices réels.
- **Capital** — capital réel et capital théorique (net d'impôts), épargne mois par mois.
- **Dettes et créances** — Tricount, paiements en plusieurs fois, prêts.
- **Comptes** — soldes, historique, import des relevés (Crédit Agricole, PayPal, Tricount, Fortuneo) avec règles de reconnaissance.

## Données

Un seul fichier JSON (`E:\Finance\finance-data.json`), validé au chargement, sauvegardé chaque jour. Montants en centimes, aucun numéro de compte complet, aucun relevé conservé. Rien n'est envoyé nulle part, sauf la récupération des cours et des indices.

## Démarrer

```bash
cd app
npm install
node node_modules/electron/install.js
npm run dev          # appli en développement
npm test             # tests Vitest
npm run build        # build
npm run install-app  # installe dans E:\Finance\programme
```

## Stack

TypeScript · Electron · React · Vite · Zustand · zod · ECharts · date-fns · lucide-react · Vitest · electron-builder.

## Arborescence

```
app/
  electron/      processus principal (fichier de données, sauvegardes, cours et indices)
  src/
    data/        schéma, store, calculs (capital, Urssaf, investissement, simulation), imports
    pages/       Accueil, Opérations, Budget, Récurrents, Entreprise, Investissement, Capital, Dettes, Comptes, Paramètres
    components/  coque, cartes, graphes, fenêtres
  scripts/       install, captures
docs/screenshots/
```

## Avancement

- [x] Conception et maquettes
- [ ] Données et imports
- [ ] Écrans
- [ ] Livraison v0.1
