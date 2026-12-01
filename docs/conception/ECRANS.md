# Finance · Écrans, fenêtres et comportements

Référence pour coder l'interface. À lire avec les maquettes (`maquettes/*.dc.html`, ouvrables hors ligne) et les captures (`captures/*.png`). Les règles générales (ergonomie, espacements, données sensibles) sont dans `cahier-des-charges.md`, sections 2, 2 bis, 2 ter, 2 quater : elles s'appliquent à **tous** les écrans et ne sont pas répétées ici.

Les montants, noms et dates des maquettes sont **des exemples** : seuls la mise en page et les comportements font foi.

---

## 0. Commun à toutes les fenêtres

### Coque
- Fenêtre unique 1920 × 1080 (appli à instance unique : un second lancement remet la fenêtre existante au premier plan).
- **Barre latérale** (248 px, fond #0A0C0F) : logo « F Finance », puis Accueil, Opérations, Budget, Récurrents, Entreprise, Investissement, Capital, Dettes et créances, Comptes. En bas : bloc « Date du jour », bloc « Heure » (mise à jour à la minute), puis Paramètres. L'élément actif est une pilule bleue (#6FA3D9, texte foncé).
- **En-tête de page** : titre 38 px ancré en haut à gauche, sélecteur éventuel (mois, placement, année) juste à droite, actions à droite (bouton principal bleu en dernier).
- **Cartes du haut** (4 colonnes) : libellé en capitales 12 px, petite icône « i » si une explication existe (au survol), montant 28 px **jamais coupé**, sous-titre court. La carte la plus importante a le fond bleu nuit + liseré (#1B2633 / #34506E).
- Rien ne défile en entier sauf Paramètres ; seules les listes défilent dans leur cadre.

### Couleurs de sens
Vert #7FCB9A gain / revenu / baisse de dépense · orangé #F0A08A hausse / dépassement / dette · jaune #E6C36E « à vérifier » · bleu #6FA3D9 action, sélection · teal #5FC4B8 investissement · violet #C9A0DC micro-entreprise / PayPal.

### Animations
| Où | Animation | Valeurs maquette |
|---|---|---|
| Chargement d'un mois / d'une liste | **squelettes** gris animés (reflet qui glisse) à la place des montants et des lignes | `@keyframes sh` 1,2 s linéaire infini, puis données |
| Apparition des lignes de tableau | fondu + montée de 8 px, ligne par ligne | `@keyframes rowin` 0,38 s ease, léger décalage entre lignes |
| Mode « Réorganiser » / « Personnaliser » | cartes qui oscillent légèrement (comme iOS) | `@keyframes jig` ±0,2–0,25°, 0,35 s alterné infini, une carte sur deux décalée de 0,15 s |
| Interrupteurs (Paramètres) | pastille qui glisse | `transform` 0,15 s |
| Changement de mois / placement / onglet | rechargement avec squelettes, pas de glissement de page | |
| Survol | fond de ligne ou de carte un ton plus clair, pas de zoom | |
Reprendre les durées de Workflow si elles diffèrent.

### Fenêtres (modales)
- Fond assombri + flou (`rgba(5,7,10,.66)`, `blur(3px)`), fenêtre centrée, coins 24 px. Le fond est **bloqué** pendant qu'une fenêtre est ouverte.
- Échap ou « Annuler » ferme sans rien changer ; Entrée valide quand le bouton principal est actif.
- Titre en haut à gauche, boutons en bas à droite : « Annuler » (gris) puis action principale (bleu) ou destructive (fond #3A2420, texte orangé).

### Menus contextuels (clic droit)
- Petite boîte flottante à la position du pointeur (fond #1A1E24, liseré), fermée par un clic ailleurs ou Échap.
- Les actions rares vont dans le clic droit ; les fréquentes sont des boutons visibles. Double-clic = ouvrir le détail.

### Graphes dans le temps (règle commune)
- Axe des X : **du début des données disponibles à aujourd'hui**, pas de boutons de période.
- **Molette** : zoom / dézoom centré sur le pointeur ; **double-clic** ou bouton « Tout afficher » (visible seulement une fois zoomé) : vue complète.
- Au zoom à l'échelle d'un mois ou moins : un point par jour, dates au jour sur l'axe.
- Infobulle au survol : date + valeurs exactes **au centime**, point de couleur sur chaque courbe.
- En code : ECharts (`dataZoom` type inside), comme Workflow.

### Saisie
- Montant : chiffres seulement, `€` affiché, `12,5` = `12.50` = `12,50 €`.
- Date : sélecteur au clic.
- Comptes, catégories, volets : listes venant de Paramètres.
- Libellé : autocomplétion avec les libellés du mois, **Tab** pour accepter.

---

## 1. Accueil · « Vue d'ensemble »
Capture : `captures/Accueil.png`.
- Grille de **widgets** 4 colonnes × 5 rangées (tailles 1×1, 1×2, 2×2). Le titre de chaque widget mène à l'écran concerné.
- Widgets par défaut : capital réel (mis en avant), capital théorique, mois en cours (reste à dépenser, récurrents prévus, barre), micro-entreprise (CA de l'année, échéance Urssaf), soldes des comptes, évolution du capital, **À faire**, budget du mois écoulé, épargne par mois, PEA.
- **À faire** : lignes d'import à vérifier, relevé à importer, versement PEA du mois, échéances de dettes, Tricount à récupérer, déclaration Urssaf. Chaque ligne ouvre l'écran concerné ; une ligne disparaît quand la chose est faite.
- Bouton **« Personnaliser »** (en haut à droite) → mode édition : cartes qui oscillent, poignée ⠿, glisser-déposer pour réordonner, × pour retirer, « + Ajouter un widget » (menu des widgets retirés), « Terminer » enregistre (disposition mémorisée).

## 2. Opérations
Captures : `Main.png` (mois rempli), `OperationsMoisVide.png` (nouveau mois).
- **Sélecteur de mois** mis en avant (‹ Novembre 2026 ›) à côté du titre. Le mois budgétaire suit la règle du salaire de fin de mois (cahier, 4.4).
- Actions : recherche, « Importer un relevé », « Nouvelle opération » (aussi **Ctrl+N**).
- Cartes : Revenus, Dépenses, Épargne du mois (mise en avant), À confirmer.
- **Colonne gauche** : anneau « Dépenses par catégorie » (survol d'une part = les autres s'estompent, idem dans la légende ; clic = filtre), légende ≤ 6 lignes avec écart vs mois précédent (flèche + %, détail en infobulle), séparateur, « À venir ce mois-ci » ≤ 4 lignes avec bouton **Confirmer**.
- **Tableau** : Date · Montant · Libellé · Catégorie · Compte · Solde après ; colonnes ajustées au contenu, Libellé prend le reste. Dates identiques **fusionnées**. Volet signalé par une petite pastille verticale 4 × 26 px dans la cellule montant (violet Entreprise, teal Investissement). Tri par clic sur l'en-tête. Badges dans le libellé : Récurrent, Partagée · ma part, Dette 2/4, Achat DCAM lié, Déclarée. Lignes « à confirmer » grisées avec bouton Confirmer.
- **Filtres** au-dessus : Tout / Dépenses / Revenus / Virements, comptes, volets, catégories, Réinitialiser (mémorisés).
- **Sélection** : clic = une ligne ; **Maj + clic** = plage ; le clic droit agit sur toute la sélection.
- **Clic droit** : Détails, Dupliquer, Partager sur un Tricount (choix du groupe), Rattacher à une dette, Supprimer / « Supprimer les N lignes ».
- **Double-clic** ou Détails → **fenêtre Détail / Nouvelle opération** : bascule Dépense / Revenu (Virement si deux comptes), date, montant, libellé, catégorie, compte, volet, partage (Tricount + part en % ou montant), note, origine (import, récurrent, lien).
- **Nouveau mois vide** : message « Décembre 2026 n'a encore aucune opération » + « Récupérer les paiements récurrents » et « Dupliquer le mois précédent » ; les lignes ajoutées arrivent « à confirmer ». Par défaut (paramètre), les récurrents sont ajoutés tout seuls au premier jour du mois.

## 3. Budget
Capture : `Budget.png`.
- Même sélecteur de mois. Bouton principal **« Copier le mois précédent »**.
- Enveloppes par catégorie, groupées Essentiel / Envies / Épargne : enveloppe modifiable en ligne, dépensé, barre (orangée si dépassement), reste, écart vs mois précédent. Icône « i » à côté de la catégorie : moyenne des 3 derniers mois.
- Droite : « Répartition du revenu » vs repère 50/30/20 (le repère dans le « i ») ; « Épargne possible ce mois-ci » recalculée en direct (revenu − enveloppes − dépassements) + suggestions en texte. Aucune action automatique.
- Les **virements** (livret, PEA) ne sont jamais des dépenses ; une ligne « Mis de côté ce mois-ci » peut les montrer à titre d'information.

## 4. Récurrents
Capture : `Recurrents.png`.
- Modèles **indépendants des mois** : jour, montant, libellé, catégorie, compte, fréquence (mensuel, trimestriel, annuel), interrupteur **Actif**.
- Cartes : Chaque mois, Actifs, Annuels et trimestriels (≈ / mois), Coût sur un an.
- Calendrier « Jours de prélèvement » 1–31 (pastilles sur les jours occupés, survol = liste).
- Clic droit : Modifier, Activer / Désactiver, Dupliquer, Supprimer → fenêtre « Supprimer « … » ? » (les opérations déjà créées restent). Maj + clic pour plusieurs.

## 5. Entreprise (micro-entreprise)
Captures : `Entreprise.png`, `EntrepriseFactures.png`, `EntrepriseUrssaf.png`.
- Sélecteur d'année pour les cartes et tableaux ; cartes : CA déclaré de l'année, Ce mois-ci, Meilleur mois, Versé à l'Urssaf (mis en avant).
- **Chiffre d'affaires par mois** : barres depuis le premier mois de vente, zoom molette ; mois en cours en bleu, meilleur mois en vert.
- **Prochaine échéance Urssaf** : trimestre, CA, taux 22,9 % (« i » : 21,2 % BIC + 1,7 % versement libératoire, réglables), montant à payer, date limite.
- Onglets **Ventes** (toutes les ventes, canal, déclarée, facture), **Factures** (uniquement les ventes facturées, PDF Odoo joint), **Urssaf** (historique par période : CA déclaré, dû, payé, statut).
- Ventes par canal (barre de répartition + liste).

## 6. Investissement
Captures : `Investissement.png` (Portefeuille), `InvestissementSimulation.png`, `InvestissementIndice.png` (clic droit sur Tendance), `InvestissementTous.png`, `InvestissementLignes.png` (PEA à 2 lignes), `InvestissementLignesSimulation.png`.
- **Sélecteur de placement** façon sélecteur de mois (‹ PEA Fortuneo ›) + points : Tous les placements → PEA → PEL… (les placements viennent de Comptes). Écran adapté au type (PEA = titres ; PEL = contrat à taux fixe).
- Onglets **Portefeuille** / **Simulation**. Boutons PEA : « Ajuster le cours » (fenêtre : cours + date, prioritaire sur l'automatique), « Nouvel achat » (fenêtre : date, titre, parts, cours, frais, total, espèces restantes / manquantes en couleur). PEL : « Nouveau versement ».
- Cartes : valeur (dont espèces), versé, plus-value € et %, cours (variation du jour) ou nombre de lignes.
- **Portefeuille, une ligne** : courbe valeur + versé (pointillés, en marches).
- **Portefeuille, plusieurs lignes** : **deux courbes par titre**, valeur (plein) et versé dans ce titre (pointillés), couples de couleurs proches (vert / bleu, orange / rouge) ; pas de légende ; tableau « Lignes détenues » (pastille du titre, nom, parts · prix moyen → cours, barre de poids, valeur, gain) avec une **icône œil** par ligne qui masque / affiche ses courbes et recalcule l'échelle.
- Mouvements (versements, achats), encadré « Si je retire aujourd'hui » (net d'impôt).
- **Simulation** : versement mensuel (champ + boutons « Objectif 100 €/mois » et « Rythme actuel »), horizon 1 / 5 / 15 ans, Brut / Net d'impôt, deux graphes (sans versement, avec versements) avec repère des 5 ans du PEA (le net fait un saut à cette date), scénarios cochables (Prudent 3 %, Médian 6 %, Optimiste 8 %, Tendance), tableau valeur / gain / net à l'horizon. Plusieurs lignes : second sélecteur ‹ ligne › (Toutes les lignes, puis chaque titre) affiché seulement s'il y a plus d'une ligne.
- **Clic droit sur « Tendance »** → menu des indices (MSCI World, S&P 500, Nasdaq-100, Euro Stoxx 50, CAC 40, MSCI EM…) avec rendement annuel et **étendue des données** ; choix mémorisé par placement et par ligne. Les rendements sont **téléchargés et calculés**, jamais codés en dur (cahier, 11).

## 7. Capital
Capture : `Capital.png`.
- Rien ne s'y saisit. Cartes : Capital réel, **Capital théorique** (mis en avant, net d'impôts par défaut), Impôts si je vendais, Épargné dans l'année ; chacune avec son « i ».
- **Évolution** : capital théorique et capital réel, écart entre les deux coloré en vert. **Épargne par mois** : barres vertes / orangées + ligne de cumul (échelle propre). Les **deux graphes zooment ensemble** (seul écran où le zoom est synchronisé) ; au jour près à l'échelle d'un mois.
- **Du réel au théorique** : cascade réel → + placements → − impôts si je vendais → + parts sociales → + on me doit → − je dois → = théorique.
- **Où est mon argent** : barre de répartition + liste des comptes (clic = écran Comptes / Investissement).

## 8. Dettes et créances
Captures : `Dettes.png` (Tricount), `DettesNFois.png` (paiement en 4 fois), `DettesPret.png` (prêt).
- Cartes : On me doit, Je dois, Solde net (mis en avant), Prochaine échéance.
- Liste groupée **Tricount** / **Paiements en plusieurs fois** / **Prêts**, filtre En cours / On me doit / Je dois / Soldées. Montant positif affiché « + », négatif compté en dette.
- Détail à droite, onglets **Détail** / **Toutes les échéances** : mouvements avec statut, barre d'avancement pour les N fois.
- **Solder** (Tricount, prêt) → fenêtre : montant réel du remboursement, écart enregistré comme ajustement.
- Pas de bouton Modifier : clic droit (Modifier, Solder, Archiver, Supprimer).

## 9. Comptes
Captures : `Comptes.png`, `Import.png` (fenêtre d'import ouverte).
- Cartes : Disponible, Placements, Parts sociales, Dernier import (« i » pour les détails).
- Une carte par compte : nom masqué (···412), type en pastille, solde 22 px, **courbe depuis le début de l'historique** (zoom molette commun à toutes les cartes), ligne de rapprochement (« Rapproché au 30/11 · écart 0,00 € » ou alerte jaune).
- **« Ajouter un compte »** → fenêtre (nom, type, banque, solde de départ) ; la grille passe à 3 / 4 / 5 colonnes selon le nombre de comptes.
- **« Réorganiser »** (comme l'accueil de Workflow) → cartes qui oscillent, glisser-déposer, « Terminer ». Ordre repris partout.
- Clic droit sur une carte : renommer, archiver, ajuster le solde.
- **« Importer un relevé »** → **fenêtre d'import** :
  - étapes Fichier ✓ → Vérification → Terminé ; source, compte, période, nombre de lignes ;
  - filtres Tout / À vérifier / Nouvelles et virements / Rapprochées / Ignorées (compteurs) ;
  - chaque ligne : date, montant, **libellé brut de la banque** (chasse fixe) au-dessus du **libellé retenu** (modifiable), catégorie (liste), « Reconnu par » (récurrent, opération déjà saisie, règle, ressemblance, virement, aucune), statut cliquable (ignorer / reprendre) ; « i » sur le libellé brut quand il y a une explication (SumUp, Square, Amazon…) ;
  - choix d'une catégorie sur une ligne à vérifier → case « Retenir pour la prochaine fois » (cochée) qui crée la règle ;
  - panneau « Règles de reconnaissance » + « Intermédiaires retirés du libellé » ;
  - pied : récapitulatif + Annuler / Valider l'import ; les lignes encore à vérifier partent dans « À faire ».

## 10. Paramètres
Capture : `Parametres.png`. Présentation identique à Workflow / Career : une page qui défile (barre de défilement visible), cartes sur deux colonnes, **enregistrement immédiat**.
- Gauche : **Catégories** (pastille, groupe, nombre d'opérations, ⋮ ; ligne « Nouvelle catégorie… » + palette + Ajouter), **Règles de reconnaissance** (suppression), **Intermédiaires de paiement** (étiquettes, × pour retirer, Entrée pour ajouter).
- Droite : **Données** (fichier, Ouvrir l'emplacement, sauvegarde du jour, Sauvegarder maintenant, Restaurer…), **Saisie et automatismes** (liens entre volets Proposer / Automatique, récurrents au nouveau mois, autocomplétion, doublons, mise à jour des cours au lancement, partage Tricount par défaut), **Micro-entreprise** (taux BIC + VL, total), **Investissement** (impôts avant / après 5 ans, déduction des impôts du capital théorique on / off, scénarios, versements visés), **Indices** (rendement 10 ans, étendue des données, titre qui le suit, source au survol, Actualiser, + Indice).
- Pas de carte Thème (sombre uniquement).

---

## Points de vigilance
1. **Données perso** : aucun relevé, export, Excel, capture de données réelles ni `base_material/` dans le dépôt. Fixtures de test **anonymisées** uniquement. Vérifier `.gitignore` avant le premier commit.
2. **Virements internes** : classer selon le destinataire, pas selon le mot « virement » (cahier 4.3). Compte chèque ↔ Livret A, → PEA, ↔ PayPal = neutres ; vers ou depuis quelqu'un d'autre = dépense / revenu (sauf remboursement de dette). Jamais compter deux fois le débit différé (achats carte = dépenses, prélèvement de fin de mois = virement).
3. **Imports** : contrôler les soldes (PDF CA : ancien + crédits − débits = nouveau ; CSV : solde affiché ; Tricount : summary). Un fichier qui ne tombe pas juste n'est pas importé. Encodages : CA en Windows-1252, PayPal UTF-8 avec BOM. PayPal multi-devises : un seul mouvement en EUR.
4. **Montants en centimes entiers** partout (jamais de float), arrondis au centime à l'affichage seulement.
5. **Fichier JSON invalide** : bandeau, lecture seule, jamais écrasé ; écriture atomique ; sauvegarde du jour.
6. **Indices et cours** : téléchargés dans le processus principal, mis en cache, date affichée ; hors ligne = dernière valeur connue ; **jamais** de valeur inventée. Simulation = hypothèse, jamais un conseil.
7. **Fiscalité** : PEA ouvert le **07/04/2026** (5 ans le 07/04/2031 ; les maquettes disent encore « mars 2031 »). Taux 31,4 % / 18,6 % en paramètres.
8. **Texte** : pas de phrase d'aide dans l'UI (« i » au survol), montants jamais coupés, libellés longs tronqués avec infobulle. Tester avec des libellés très longs.
9. **Comportements à ne pas oublier** : Maj + clic, clic droit sur la sélection, Ctrl+N, Tab pour l'autocomplétion, Échap ferme, double-clic ouvre le détail, molette zoome les graphes, filtres et dispositions mémorisés.
10. **Rendu** : 1920 × 1080 sans défilement de page (sauf Paramètres) ; vérifier chaque écran en capture avant de le dire fini.
