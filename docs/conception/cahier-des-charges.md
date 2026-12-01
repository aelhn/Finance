# Finance — Cahier des charges (v0.2, 01/12/2026)

> Brouillon issu des vocaux du 30/11 et du 01/12/2026. Source de vérité une fois validé : le relire avant tout module, le mettre à jour avant de changer le périmètre ou le schéma. Les questions encore ouvertes sont en section 15.

## 1. Objectif

Appli de bureau perso (Windows, 1920×1080), 4e de la suite Workflow / Career / Atelier, qui réunit **tout le volet financier** d'Axel dans **une seule appli** parce que les données se croisent :

- **Perso** : dépenses et revenus du quotidien, budget du mois, dettes, partages avec sa copine (Tricount).
- **Micro-entreprise** : ventes de STL, factures, Urssaf.
- **Investissement** : PEA (ETF), plus tard d'autres placements (PEL…), avec cours réels et simulation.
- **Capital** : vue de synthèse qui additionne tout (rien ne s'y saisit).

Elle remplace les Excel actuels : `2025.xlsx` / `2026.xlsx` (modèle Etsy, un onglet par mois), `Compta2025.xlsx` / `Compta2026.xlsx` (ventes par mois), `Investissement 2026.xlsx` (versements PEA).

But : savoir à tout moment **ce que j'ai, ce qu'on me doit, ce que je dois, ce qui est parti et où**, sans les angles morts actuels (débit différé, PayPal, Tricount, argent placé compté comme une dépense).

Ambition plus tard (hors V1) : toute la suite en ligne (Supabase) avec accès mobile. D'où des données rangées « comme une base » dès maintenant (section 8).

## 2. Même famille que Workflow et Career

Reprendre de **Workflow** et **Career** (dossier `base_material/`) : stack, arborescence, couche données (un JSON + sauvegarde du jour + validation zod), livraison (`E:\Finance\programme\` + données dans `E:\Finance\`), coque (barre latérale sombre, date et heure, Paramètres en bas), DA (anthracite, Manrope, rayons 20–24 px, sombre seulement), transitions et petites animations d'arrivée des graphes.

**Règles et erreurs déjà corrigées là-bas, à appliquer dès le départ :**
- Texte qui déborde d'une bulle / carte / cellule → toujours tronquer avec `…` + infobulle, ou passer à la ligne. Tester avec des libellés très longs.
- Un champ affiche **toujours** la valeur du store (pas d'état local qui diverge). Un champ en lecture seule reste un champ : même place, il ne bouge pas.
- Jamais de `prompt()` (Electron ne le gère pas) : champ en ligne ou fenêtre. `confirm()` / `alert()` marchent.
- Aucune page ne défile en entier : seules les listes défilent dans leur cadre (classe `.scroll`, barre décalée de 10 px). Les en-têtes de tableau restent visibles.
- Texte non sélectionnable hors des champs.
- Texte **centré verticalement** dans toutes les pilules, boutons et listes déroulantes. Une liste déroulante stylée (`select` avec `all: unset`) perd son centrage et `line-height` ne suffit pas (constaté 01/12/2026) : le texte affiché est un `<span>` dans un conteneur flex (`align-items: center`) avec la flèche ▾, et le vrai `select` est posé par-dessus, transparent (`position: absolute; inset: 0; opacity: 0`). Vérifier chaque contrôle d'une rangée côte à côte.
- Pas de texte explicatif dans l'interface (ni sous-titre, ni aide sous les champs, ni placeholder « ex. … »). Seulement les messages utiles (erreur, champ obligatoire, date de dernière mise à jour).
- Fichier de données invalide → bandeau d'erreur, appli en lecture seule, **jamais** écrasé.
- Filtres et choix d'affichage mémorisés (localStorage, comme `useStored`).
- Durée / montant tapés librement et compris (`12,5` = `12.50` = `12,50 €`), comme `parseDuration` de Workflow.
- Après un `npm install` neuf : `node node_modules/electron/install.js` (npm bloque le script d'Electron).
- Livraison qui ne remplace que `programme\` : jamais les données, sauvegardes, pièces jointes ni le `.env`.

### 2 bis. Règles d'ergonomie (décisions 01/12/2026, valables sur tous les écrans)
- **Une seule instance** de l'appli à la fois (relancer l'exe ramène la fenêtre ouverte au premier plan ; à ajouter aussi dans Workflow).
- **Chargement** comme Workflow : squelette (skeleton) à l'arrivée sur une page et à chaque changement de mois, puis données qui arrivent en douceur (lignes qui glissent, parts du camembert qui se remplissent, barres qui poussent, chiffres qui défilent jusqu'à leur valeur au format final).
- **Date** : un clic sur un champ date ouvre directement le calendrier.
- **Montant** : n'accepte que des chiffres et une virgule (2 décimales max), toujours en euros (symbole € fixe dans le champ).
- **Comptes, catégories, volets** : jamais saisis librement, toujours choisis dans une liste ; les listes se gèrent dans Paramètres.
- **Libellé** : autocomplétion à partir des libellés **du mois en cours** seulement ; la suggestion s'affiche en grisé, **Tab** l'accepte.
- **Tableaux** : tri par clic sur les en-têtes (alphabétique pour le texte, chronologique pour les dates, numérique pour les montants), choix mémorisé. Largeurs **calculées sur le contenu** (chaque colonne fait la largeur de sa plus longue valeur, `width: 1%` + `white-space: nowrap`) ; **le libellé prend toute la place restante** (`width: 100%; max-width: 0` pour que « … » fonctionne) ; date, catégorie, compte **centrées** ; montant aligné à droite. **Ordre des colonnes des opérations (décision 01/12/2026) : Date · Montant · Libellé · Catégorie · Compte** ; la saisie rapide suit le même ordre.
- **Volet** (perso / entreprise / investissement) : pas de colonne ; une **barre de couleur** au début de la ligne (aucune pour perso), modifiable dans la fenêtre de détail.
- **Barre du volet** : petite barre arrondie (4 × 26 px) **à l'intérieur** de la case Montant, centrée en hauteur ; jamais une ombre ou une bordure sur toute la hauteur de la case (elle déborde sur les traits de séparation).
- **Dates fusionnées** (décision 01/12/2026) : en tri par date, la date n'apparaît qu'une fois par jour, centrée sur les lignes du jour (comme une fusion de cellules) ; entre deux lignes du même jour, le trait de séparation commence à la colonne Montant ; trait plus marqué au changement de jour. Dans les autres tris, une date par ligne.
- **Actions** (décision 01/12/2026) : seules les actions fréquentes sont des boutons visibles (Solder, Payer une échéance, Ajouter…) ; le reste (Modifier, Renommer, Archiver, Supprimer, Rattacher…) passe par le **clic droit** ; le **double-clic** ouvre le détail.
- **Saisie d'une opération** (décision 01/12/2026) : plus de ligne de saisie rapide dans le tableau (doublon) ; le bouton **« Nouvelle opération »** (et Ctrl+N) ouvre la fenêtre de saisie (Dépense / Revenu, mêmes champs que le détail, autocomplétion du libellé). Clic droit → **« Dupliquer »** ouvre cette fenêtre pré-remplie avec la ligne copiée, datée du jour.
- **Factures** : l'onglet Factures ne liste que les ventes qui ont une facture (toutes n'en auront pas).
- **Nouveau mois** (décision 01/12/2026) : on peut aller sur un mois pas encore commencé. Par défaut (réglage dans Paramètres), à l'ouverture d'un mois vide, les **récurrents actifs** dont la fréquence tombe ce mois-là sont ajoutés automatiquement en lignes « à confirmer ». Si le mois est vide, le tableau affiche à la place des lignes deux boutons : **« Récupérer les paiements récurrents »** et **« Dupliquer le mois précédent »** (lignes « à confirmer », modifiables et supprimables).
- **Sélection multiple** : Maj + clic sélectionne une plage de lignes ; le clic droit agit sur toute la sélection (« Supprimer les 3 lignes »…).
- **Import de relevé** : bouton « Importer un relevé » → **fenêtre** (pas un panneau fixe) : stats (rapprochées, nouvelles ou virements, à vérifier), lignes brutes avec ce que l'appli a compris et leur statut, Annuler / Valider l'import.
- **Graphes plutôt que gros chiffres** : quand une carte a de la place, on préfère un graphe lisible à un grand nombre entouré de vide (ex. cartes de comptes : solde en 22 px, courbe sur 6 mois qui occupe la hauteur).
- **Le mois affiché** est mis en avant en haut de l'écran, à côté du titre.
- **Détail d'une ligne** : double-clic ou clic droit → « Détails et modification… » ouvre une **fenêtre modale** qui bloque l'arrière-plan (montant, libellé, date, catégorie, compte, volet, partage Tricount, dette, note ; Supprimer / Annuler / Enregistrer).
- **Comptes affichés masqués** : seulement les 3 derniers chiffres (« Chèque ···412 »).

### 2 quater. Règles d'espacement et de mise en page (UI classique, à appliquer sans qu'Axel ait à le demander)
- **Titre de carte toujours ancré en haut à gauche** ; seul le contenu dessous se centre.
- **Contenu d'une carte réparti avec régularité** : les blocs (graphe, légende, liste…) sont espacés de façon égale entre le titre et le bas (`justify-content: space-evenly` sur le contenu sous le titre) ; jamais tout tassé en haut avec du vide en bas.
- **Proximité** : l'espace entre deux groupes est toujours plus grand que l'espace à l'intérieur d'un groupe (un titre est plus proche de son contenu que du bloc précédent ; séparateur avec de l'air au-dessus et en dessous).
- **Échelle d'espacement fixe** : multiples de 4 / 8 px seulement (4, 8, 12, 16, 24, 32…) ; pas de valeurs arbitraires.
- **Alignements** : texte des contrôles centré verticalement ; colonnes de chiffres alignées à droite ; éléments d'une même rangée sur la même ligne de base.
- **Listes dans une carte** : nombre maximal de lignes visibles calculé pour que le reste de la carte tienne en 1080p (Opérations : légende 6 lignes, « À venir » 4 lignes), au-delà défilement dans la liste.
- **Couleurs de sens** : gain / revenu / baisse de dépense en **vert** (`#7FCB9A`), hausse de dépense en orange doux (`#F0A08A`).
- **Textes épurés** : pas de phrases d'explication à l'écran (style « assistant ») si elles n'aident pas à comprendre l'ensemble. Un libellé court suffit ; toute phrase d'explication va derrière une **petite icône « i » à côté du titre, affichée au survol**, jamais en sous-titre de carte. Les montants des cartes ne passent jamais à la ligne (« 4,31 € » reste d'un bloc). À repasser sur toutes les maquettes avant le développement.
- **Graphes dans le temps (tous les écrans)** : axe des X par défaut **du début des données disponibles jusqu'à la date du jour** ; pas de boutons de période (1 mois, 3 mois…) ; **zoom / dézoom à la molette** centré sur le pointeur (ECharts dataZoom) ; double-clic sur le graphe, ou bouton « Tout afficher » (il n'apparaît en haut de l'écran qu'une fois zoomé), pour revenir à la vue complète. **Granularité selon le zoom** : au-delà de deux mois affichés, un point par mois ; à l'échelle d'un mois ou moins, **un point par jour** et dates au jour sur l'axe. **Zoom synchronisé uniquement sur l'écran Capital** (évolution + épargne par mois ; l'épargne reste en barres mensuelles, posées sur la partie visible du mois).
- **Bas de la barre latérale** : deux blocs comme Workflow, « Date du jour » et « Heure », puis Paramètres.
- Passe de nettoyage du 01/12/2026 faite sur toutes les maquettes (textes épurés, « i » au survol, montants sur une ligne, axes de temps complets avec zoom dans Comptes et Entreprise, données d'exemple alignées entre écrans).
- Avant de livrer un écran : relire ces règles une par une.

- **Comptes** : « Ajouter un compte » (nom, type, banque, solde de départ) ajoute la carte à la grille, dont les colonnes s'adaptent au nombre de comptes (3 jusqu'à 6, 4 jusqu'à 8, puis 5). Bouton **« Réorganiser »** comme l'accueil de Workflow : les cartes deviennent déplaçables par glisser-déposer, « Terminer » enregistre l'ordre (repris partout où les comptes sont listés).

### 2 ter. Données sensibles (décision 01/12/2026)
- Aucune information bancaire stockée : ni IBAN, ni numéro de compte ou de carte complet, ni identifiant. Un compte = un nom + ses 3 derniers chiffres.
- Les relevés CSV / Excel importés sont **lus puis jamais conservés** : on garde seulement les opérations extraites (date, montant, libellé, compte, catégorie).
- Aucune clé payante ni service payant (cours de bourse : source gratuite).

## 3. Besoins (user stories)

### Perso
- P1 · Je saisis une dépense en 3 secondes : montant, catégorie, date (aujourd'hui par défaut), note, compte (carte par défaut).
- P2 · Mes dépenses récurrentes (loyer, abonnements, assurances…) apparaissent seules chaque mois : je n'ai plus à copier l'onglet du mois précédent et vider les lignes.
- P3 · Je vois la part de chaque catégorie dans les dépenses du mois (comme les camemberts de l'Excel).
- P4 · Je vois ce que j'ai économisé par mois et sur toute la durée.
- P5 · Je gère mes comptes : Crédit Agricole (compte chèque, Livret A, parts sociales), PEA Fortuneo, PayPal ; chacun a son solde. Le compte espèces Fortuneo (simple transit) n'est **pas** suivi : le versement va directement du compte chèque au PEA.
- P6 · Le débit différé de la carte ne fausse plus rien : la dépense compte le jour de l'achat, le gros prélèvement de fin de mois n'est pas une 2e dépense.
- P7 · J'enregistre une dette (ami qui prête 250 €, paiement en 3 / 4 / 7 fois PayPal, crédit) avec son nombre d'échéances ; chaque prélèvement que je saisis ou importe se **rattache** à sa dette (« échéance 2/4 »). Je vois ce qu'il reste à rendre.
- P7 bis · Un écran **Dettes** : grand tableau de toutes les dettes et échéances (date, montant, payée ou non), avec le total restant dû.
- P8 · Une dépense partagée avec ma copine (Tricount) compte pour **ma part** dans mes dépenses ; l'autre part devient une créance (elle me doit) ou une dette (je lui dois). Partage par défaut 50 %, sinon en % ou en montant. Le solde Tricount apparaît dans l'écran Dettes (créance ou dette selon le sens).
- P9 · Une enveloppe par catégorie, proposée automatiquement d'après le revenu, avec le reste à dépenser du mois (V1).
- P10 · Clic droit sur n'importe quelle ligne → « Ajouter une note ».
- P11 · J'importe chaque mois mes relevés (Crédit Agricole, PayPal, Tricount si possible) en CSV ; l'appli rapproche avec ce que j'ai déjà saisi, propose une catégorie, et je valide.

### Micro-entreprise
- E1 · Je saisis une vente : date, libellé, canal (Discord, Instagram, Cults3D, PayPal…), montant, **déclarée oui / non / à vérifier** (ancienne colonne « D »). Une vente non déclarée (ex. « Modifs zoro » du 11/01/2026, hors micro) n'entre **pas** dans le CA ni dans le calcul Urssaf, mais reste un revenu perso. La colonne « NB » de l'Excel est abandonnée (remplacée par la note du clic droit).
- E2 · Je range mes factures (PDF générés dans Odoo) : la facture est copiée dans le dossier de l'appli, un double-clic l'ouvre.
- E3 · Quand une vente / facture est encaissée, l'appli propose de créer le revenu sur le compte où l'argent arrive (PayPal ou compte chèque).
- E4 · Urssaf : pour chaque période (trimestre, bientôt mois), je vois le CA, le montant dû calculé, l'échéance ; j'enregistre le paiement (qui devient une dépense du compte chèque).
- E5 · Tableau de bord : mois les plus rentables, CA par canal, total versé à l'Urssaf depuis le début.

### Investissement
- I1 · J'enregistre un achat : date, titre, quantité, prix unitaire, frais. Le reste en espèces du PEA est calculé.
- I2 · À l'enregistrement d'un versement vers le PEA, une fenêtre propose de créer le virement depuis le compte chèque (lien gardé entre les deux).
- I3 · Les cours de **mes** titres sont mis à jour à chaque lancement (source en ligne), avec historique depuis mon premier achat.
- I4 · Je corrige un cours à une date donnée (si la source dit 5,00 € et que c'est 5,10 €) ; ma correction l'emporte.
- I5 · Je vois l'évolution : valeur du portefeuille vs somme investie, gain / perte dans le temps, sur la période choisie.
- I6 · Je simule la valeur à 1, 5, 15 ans (et à une date libre), en brut et en net d'impôts, sur **deux graphes** : (a) le portefeuille tel qu'il est aujourd'hui, sans nouveau versement ; (b) avec des versements réguliers **à mon rythme réel** (les mois sans versement comptent, voir 6.3).
- I6 bis · Scénarios : 3 % / 6 % / 8 % par an (modifiables) + un scénario **« Tendance »** calculé d'après l'historique réel de l'indice suivi.
- I7 · Plus tard : d'autres placements (PEL…) dans le même volet, avec leur propre simulation (taux fixe).

### Capital
- C1 · Je vois mon capital **disponible** (argent mobilisable) et mon **patrimoine** (tout compris, placements valorisés au cours), et leur évolution mois par mois.
- C2 · Un virement entre mes comptes (compte chèque → PEA, PayPal → compte chèque) ne change **pas** mon capital : ce n'est ni une dépense ni un revenu.

### Transverse
- T1 · Je retrouve n'importe quelle opération (recherche sans accents, filtres compte / volet / catégorie / période).
- T2 · L'historique depuis janvier 2025 est déjà là au premier lancement (reconstitué par Claude, section 9).
- T3 · Tout reste modifiable à la main.

## 4. Concepts (le cœur de la conception)

Tout repose sur **une seule notion : l'opération**, toujours rattachée à **un compte**. C'est ce qui permet aux trois volets de partager les mêmes données au lieu de vivre dans trois Excel.

### 4.1 Comptes
Un compte = un endroit où il y a (ou où l'on doit) de l'argent. Chaque compte a un type, qui dit comment il compte dans le capital :

| Type | Exemples | Disponible | Patrimoine |
|---|---|---|---|
| `checking` (courant) | CA compte chèque, PayPal | oui | oui |
| `card_deferred` (carte à débit différé) | Carte CA | oui (solde négatif = en-cours) | oui |
| `savings` (épargne dispo) | Livret A | oui | oui |
| `investment` (placement) | PEA Fortuneo (espèces + titres), PEL plus tard | non | oui, au cours du jour |
| `shares` (parts sociales) | Parts sociales CA (10–15 €, fixes) | non | oui |
| `shared` (partage) | Tricount avec [copine] | non (créance ou dette selon le sens) | oui, en + ou en − |
| `debt` (dette) | Prêt d'un ami, paiement 4× PayPal, crédit | non | en négatif |

Une dette s'affiche comme un **montant positif** (« je dois 250 € ») mais compte **en moins** dans le patrimoine.

Le solde d'un compte = solde d'ouverture + somme de ses opérations (jamais saisi à la main ; un **ajustement** daté sert à recaler sur le relevé si besoin).

### 4.2 Opérations
Trois genres, et seulement trois :
- **Dépense** (`expense`) : l'argent sort de mon patrimoine. Catégorie obligatoire.
- **Revenu** (`income`) : l'argent entre dans mon patrimoine. Catégorie (salaire, vente STL, remboursement…).
- **Virement** (`transfer`) : l'argent passe d'un de mes comptes à un autre. Deux lignes liées (sortie + entrée), **neutre pour le capital**, jamais compté en dépense ni en revenu.

Chaque opération porte : date, montant, compte, volet (`perso` / `business` / `invest`), catégorie, libellé / note, et un éventuel lien (vente, facture, ordre d'achat, dette, paiement Urssaf, modèle récurrent).

### 4.3 Comment les cas piégeux deviennent simples
- **Débit différé** : un achat carte = dépense sur le compte *Carte CA* à la date d'achat. Le prélèvement de fin de mois = **virement** compte chèque → Carte CA. Le mois de la dépense est donc celui de l'achat, et le gros débit n'est jamais compté deux fois. Le solde de la carte avant prélèvement = l'en-cours.
- **PayPal** : compte à part entière. Une vente encaissée sur PayPal = revenu sur PayPal. Patreon payé avec le solde PayPal = dépense sur PayPal (elle ne passe jamais par le compte chèque, et c'est normal). Quand PayPal complète avec le compte chèque = virement compte chèque → PayPal + dépense PayPal. Le transfert du solde vers le CA = virement. Résultat : le « +170 € » transféré n'est plus un mystère, on voit les 200 € de vente et les 30 € de Patreon.
- **Livret A ↔ compte chèque** (précision d'Axel du 01/12/2026, nombreux allers-retours, même banque) : toujours un **virement**. Gardé dans l'historique des deux comptes, mais **jamais compté** dans les dépenses, les revenus, le budget, l'épargne du mois ni les graphes de dépenses ; neutre pour les deux capitaux. À l'import, une ligne « VIR … LIVRET A » est reconnue d'office comme virement et rapprochée de sa ligne miroir sur l'autre compte (même montant, même jour ou ± 3 jours) ; sans ligne miroir (relevé du livret pas encore importé), l'appli crée les deux côtés.
- **Règle générale (Axel, 01/12/2026) : on classe selon le destinataire, pas selon le libellé de la banque.** Un « VIR » ou « VIREMENT » n'est un **virement** pour l'appli que si les deux côtés sont des comptes déclarés dans Comptes (compte chèque, livret, carte, PayPal, PEA…). Un virement vers quelqu'un d'autre = **dépense** (l'argent quitte le capital), sauf s'il rembourse une dette ou un Tricount (il est alors rattaché à cette dette). Un virement reçu de quelqu'un d'autre = **revenu**, sauf s'il rembourse une créance. À l'import, la reconnaissance se fait donc sur le compte en face (nom, IBAN masqué ···) et sur les règles, et l'utilisateur peut corriger.
- Les soldes par compte (Accueil, Comptes) montrent toujours **où est l'argent à un instant T**, virements internes compris.
- **Ce qui est « mis de côté »** n'est pas une dépense : l'écran Budget peut l'afficher à part (« Mis de côté ce mois-ci » = virements nets vers livret + PEA), à titre d'information, sans le retirer du reste à dépenser comme une dépense.
- **Investissement** : versement compte chèque → PEA = **virement** (l'argent reste du capital). L'achat d'ETF = ordre d'achat dans le PEA (espèces → titres), pas une dépense. Les frais de courtage, eux, sont une dépense (catégorie Frais).
- **Dette** : un ami prête 250 € = virement compte *Dette ami* → compte chèque (le patrimoine ne bouge pas : +250 dispo, +250 dû). Chaque remboursement = virement inverse, rattaché à une échéance.
- **Paiement en N fois** (PayPal 3× / 4× / 7×…) : on ne compte **pas** l'achat d'un coup. On crée une dette « [achat] en 4 fois » (montant total, N échéances, catégorie de l'achat). Chaque prélèvement = dépense de la catégorie de l'achat, **rattachée** à la dette (« 2/4 »). L'écran Dettes montre les échéances payées et à venir.
- **Tricount** : une dépense partagée payée par moi (courses 60 €, part 50 %) = dépense de 30 € (ma part, catégorie Courses) + 30 € sur le compte *Tricount* (on me doit). Payée par elle : dépense de 30 € sur le compte *Tricount* (je dois 30 €). Un remboursement entre nous = virement. Le solde du compte Tricount = l'équilibre réel entre nous, toujours visible.
- **Urssaf** : paiement = dépense volet `business`, catégorie Urssaf, rattachée à sa période.
- **Vente STL** : revenu volet `business` sur le compte qui encaisse (PayPal ou CA), rattaché à la vente / facture.

### 4.4 Mois budgétaire
Chaque opération compte dans le mois de sa date. **Seule exception, fixe (pas de réglage)** : le salaire reçu fin octobre ou début novembre compte pour **novembre**, puisque c'est lui qui paie les dépenses de novembre. Règle : un revenu de catégorie Salaire reçu dans les 7 derniers jours d'un mois compte pour le mois suivant. Le décalage constaté dans l'Excel (salaire mis en fin de mois) sera corrigé à la reprise de l'historique.

### 4.5 Récurrents
Un **modèle récurrent** (loyer, Spotify, assurance…) : libellé, montant, catégorie, compte, jour du mois, fréquence (mensuelle par défaut, annuelle possible), début / fin. Chaque mois, il crée une ligne **prévue** (grisée) ; je la **pointe** quand elle passe (montant modifiable), ou je la supprime pour ce mois. Plus de copier-coller d'onglet.

### 4.6 Capital (calculé, rien ne se saisit)
- **Disponible** = soldes des comptes `checking` + `card_deferred` + `savings`.
- **Capital théorique** (anciennement « patrimoine net ») = capital réel + placements au cours du jour **nets des impôts qu'une vente déclencherait** + parts sociales ± solde Tricount + créances − dettes (voir 4.7 et 6.3). **Paramètre on / off « Déduire les impôts sur les gains du capital théorique »** (activé par défaut) : désactivé, les placements comptent au cours du jour brut, la ligne « impôts si je vendais » disparaît de la cascade et la carte correspondante affiche « non déduits ».
- **Épargne du mois** = revenus − dépenses du mois (les virements n'y entrent jamais). C'est la courbe « argent économisé » demandée.

### 4.7 Liens entre volets, créances et Tricount (proposition du 01/12/2026, à valider)

**Règle générale des liens.** Une opération n'existe qu'une fois. Quand une saisie dans un volet a une contrepartie dans un autre, l'appli **propose** de la créer (fenêtre Oui / Plus tard), jamais en silence ; les deux restent liées (infobulle, fenêtre de détail). Modifier le montant d'un côté propose de mettre l'autre à jour ; supprimer l'un demande si l'autre part aussi.

| Je saisis… | …l'appli propose |
|---|---|
| Virement compte chèque → PEA (Opérations) | « Enregistrer l'achat de titres ? » (titre, parts, prix, frais pré-remplis). Plus tard : l'argent reste en espèces sur le PEA, signalé « 100 € non investis » dans Investissement. |
| Achat de titres (Investissement) | « Créer le virement compte chèque → PEA ? » si les espèces du PEA ne suffisent pas. |
| Vente / facture encaissée (Entreprise) | « Créer le revenu sur PayPal / compte chèque ? » |
| Revenu de catégorie Vente STL (Opérations, ou import) | « Créer la vente dans Entreprise ? » (déclarée oui / non). |
| Paiement Urssaf | Rattaché à sa période (montant dû proposé). |
| Prélèvement d'un paiement en N fois | Rattaché à l'échéance suivante de la dette. |
| Ligne importée d'un relevé | Rapprochée d'une opération existante ou d'un lien ci-dessus. |

**Dettes et créances (écran « Dettes » renommé « Dettes et créances »).** Un tiers (ami, Tricount, PayPal 4×, crédit) a un solde : **positif = on me doit (créance)**, **négatif = je dois (dette)**. Prêter 100 € à un ami : virement compte chèque → « Créance [ami] » ; être remboursé : virement inverse. Rien de cela n'est une dépense ni un revenu.

**Tricount.**
- Dépense partagée payée par moi (courses 46,20 €, 50 %) : **le compte affiche −46,20 €** (ce qui est réellement sorti, le solde colle à la banque) ; dans les dépenses, le budget et le camembert, **seule ma part (23,10 €)** compte ; les 23,10 € restants vont en créance Tricount (+23,10).
- Dépense partagée payée par elle (30 €, ma part 15 €) : aucune ligne bancaire ; une dépense de 15 € sur le compte « Tricount » (dette −15).
- Remboursement reçu (virement de 23,10 €) : rattaché à Tricount, **pas un revenu** ; la créance diminue d'autant.
- Bouton **« Solder »** sur Tricount : crée le remboursement (si de l'argent bouge) ou marque l'équilibre (compensation sans argent). L'historique garde la trace.

**Décisions du 01/12/2026 (après la proposition) :**
- Liens : par défaut l'appli **propose** ; un réglage dans Paramètres permet de passer en **automatique** (par type de lien).
- **Plusieurs Tricount** possibles (couple, vacances, amis…). Un Tricount est une **catégorie de dettes et créances** : un compte dont le solde va et vient.
- Partage d'une dépense : on choisit **la source** (« Tricount ») et **quel Tricount** ; la part de l'autre s'ajoute automatiquement à ce Tricount. Les exports Tricount importés alimentent aussi ces comptes.
- **« Solder »** remet un Tricount à l'équilibre quel que soit le montant réellement échangé (Tricount fait ses propres compensations) : on saisit le montant reçu ou versé (ou 0), l'écart est noté comme ajustement de solde.
- Un virement vers le PEA **n'implique pas** un achat de titres, ni que tout l'argent soit investi (il reste souvent un reliquat). Un achat se saisit dans Investissement et peut être **rattaché plus tard** à un ou plusieurs virements.
- L'écran « Dettes et créances » regroupe prêts, Tricount et paiements en N fois ; il est étroitement lié à Opérations.
- **Accueil : widget « À faire / en attente »** qui liste ce qui reste à compléter, par exemple : « 100 € versés sur le PEA, achat de titres non saisi », « 2 récurrents à confirmer », « 12 lignes importées à vérifier », « Tricount Couple à solder (+23,10 €) », « Vente du 25/11 sans facture », « Échéance Urssaf T4 le 31/01 ». Chaque ligne ouvre l'endroit où la compléter.

**Deux capitaux.**
- **Capital réel** = ce que j'ai aujourd'hui sur mes comptes (comptes bancaires, PayPal, livret, moins l'en-cours de la carte à débit différé ; **ni placements, ni créances, ni dettes, aucun impôt**).
- **Capital théorique** = capital réel + créances (Tricount positif, prêts accordés) − dettes (Tricount négatif, prêts reçus, restes des paiements en N fois) + parts sociales + placements au cours du jour **nets d'impôts** (plus-value × 31,4 % retirée tant que le PEA a moins de 5 ans : 12,8 % d'impôt sur le revenu + 18,6 % de prélèvements sociaux ; × 18,6 % ensuite).

## 5. Écrans

Barre latérale comme Workflow / Career. Proposition (à valider en maquette) :

| Écran | Rôle |
|---|---|
| **Accueil** | Synthèse des trois volets en **widgets paramétrables et déplaçables** (glisser-déposer, comme le Dashboard de Workflow) : soldes de chaque compte, capital disponible, patrimoine, mois en cours (dépensé / reste), prochaine échéance Urssaf, solde Tricount, dettes, valeur du PEA, petits graphes. Chaque widget ouvre son écran. |
| **Accueil (maquette 01/12/2026)** | « Vue d'ensemble » à la manière du Dashboard de Workflow : grille de widgets (4 colonnes × 5 rangées, tailles 1×1, 1×2, 2×2), chaque titre mène à l'écran concerné. Widgets par défaut : capital réel (mis en avant), capital théorique, mois en cours (reste à dépenser, récurrents prévus, barre), micro-entreprise (CA de l'année, prochaine échéance Urssaf), soldes des comptes, évolution du capital, **À faire** (lignes à vérifier, relevé à importer, versement PEA du mois, échéances, Tricount à récupérer, déclaration Urssaf ; clic = écran concerné), budget du mois écoulé par catégorie, épargne par mois, PEA. Bouton **« Personnaliser »** : les widgets deviennent déplaçables par glisser-déposer et retirables (×), « + Ajouter un widget » remet un widget retiré, « Terminer » enregistre la disposition. |
| **Opérations** | Maquette **validée en version D** (01/12/2026, voir `maquettes/Main.dc.html` du dossier de migration) : titre + mois en avant ; 4 compteurs (revenus, dépenses, épargne du mois, prévu à pointer) ; à gauche, camembert « Dépenses par catégorie » du mois (dépenses déjà passées), légende dessous ; survol d'une part ou d'une ligne de légende = le reste se grise, centre = catégorie, montant, % ; clic = filtre le tableau ; à droite, filtres (type, compte, volet, catégorie), saisie rapide, tableau trié, bouton Pointer pour les récurrents, menu clic droit, fenêtre de détail. |
| **Récurrents** | Décision 01/12/2026 : écran **indépendant du mois** (pas de sélecteur de mois). Liste des modèles : jour, montant, libellé, catégorie, compte, **fréquence** (mensuel, trimestriel avec ses mois, annuel avec son mois) et interrupteur **Actif / Inactif**. Compteurs : total chaque mois, actifs / désactivés, annuels et trimestriels (et leur équivalent mensuel), coût sur un an. Grille « Jours de prélèvement » (1 à 31) : un clic sur un jour liste ses récurrents. Clic droit : Modifier, Activer / Désactiver, Dupliquer, Supprimer (confirmation ; les opérations déjà créées restent). Un récurrent sert aux **mois à venir**, pas aux mois passés. |
| **Budget** | Enveloppes **par catégorie** (décision 01/12/2026). 4 compteurs (revenu du mois **repris d'Opérations**, enveloppes attribuées / reste à attribuer, dépensé, reste à dépenser + par jour) ; tableau des enveloppes groupées Essentiel / Envies / Épargne : **on modifie seulement le montant de l'enveloppe** ; à droite du nom de chaque catégorie, une icône **« i »** dont l'infobulle donne la **moyenne des 3 derniers mois** (aide à choisir une enveloppe réaliste ; les mois atypiques, comme une période sans emploi, faussent ponctuellement la moyenne), l'avancement en % se calcule seul (barre verte / jaune si en avance sur le mois / orange si dépassée), reste, variation vs mois précédent. Bouton « Copier le mois précédent ». **Pas de bouton « Appliquer la proposition »** : à droite, répartition vs repère 50 / 30 / 20, et carte **« Épargne possible ce mois-ci »** recalculée en direct = revenu − enveloppes de dépenses − dépassements à ce jour, avec des **suggestions** en texte (« Courses : enveloppe 160 €, moyenne des 3 derniers mois 150 € »), sans rien appliquer. |
| **Entreprise** | Haut : tableau de bord (CA par mois, par canal, cumul Urssaf). Onglets : Ventes · Factures · Urssaf. |
| **Investissement** | Maquette 01/12/2026. Boutons « Ajuster le cours » (fenêtre : cours + date, le cours saisi prime sur l'automatique) et « Nouvel achat » (date, parts, cours, frais, total, espèces restantes ou manquantes). Cartes : valeur du PEA (dont espèces), versé, plus-value (€ et %), cours du titre. Onglet **Portefeuille** : courbe valeur vs versé (1 mois / 3 mois / tout, infobulle au survol), ligne détenue (parts, prix moyen, cours, gain), mouvements (versements et achats), « Si je retire aujourd'hui » (net après impôt). Onglet **Simulation** : versement mensuel (bouton « rythme actuel »), horizon 1 / 5 / 15 ans, brut / net, 2 graphes (sans versement, avec versements) avec repère des 5 ans du PEA, scénarios activables, tableau valeur / gain / net à l'horizon. Compléments 01/12 soir : **sélecteur de placement** en haut, sur le modèle du sélecteur de mois (‹ PEA Fortuneo ›, points cliquables), avec « Tous les placements » (vue cumulée : répartition par placement, mouvements de tous les plans, simulation où le PEA suit les scénarios et le PEL son taux) ; un placement ajouté dans Comptes (type Placement ou Épargne réglementée à taux fixe) apparaît dans ce sélecteur. Écran adapté au type : PEA = titres, cours, achats ; PEL = contrat (taux, minimum, plafond), versements, intérêts, simulation au taux du contrat. **Plusieurs lignes dans un même PEA** : tableau « Lignes détenues » (titre, parts, prix moyen → cours, valeur, gain, part du portefeuille), choix du titre dans « Nouvel achat » et « Ajuster le cours ». Graphe avec plusieurs lignes : **deux courbes par titre**, valeur (trait plein) et versé dans ce titre (pointillés, en marches à chaque achat), dans un couple de couleurs proches par titre (vert / bleu, orange / rouge…) ; pas de zone remplie ; l'infobulle donne le total puis valeur et versé de chaque titre. Pas de légende (pointillés = versé, plein = valeur ; la couleur du titre est celle de sa pastille dans « Lignes détenues »). Une **icône œil** au bout de chaque ligne détenue affiche ou masque ses courbes ; le graphe et son échelle se recalculent à chaque changement. Axe des X par défaut de l'ouverture du PEA à aujourd'hui, zoom / dézoom à la molette. **Simulation avec plusieurs lignes** : second sélecteur ‹ ligne › à droite du sélecteur de placement (Toutes les lignes, puis chaque titre du placement choisi), affiché seulement dans l'onglet Simulation et seulement s'il y a plus d'une ligne. Chaque titre a sa valeur de départ, son versement visé et sa Tendance (indice suivi : MSCI World pour DCAM, S&P 500 pour ESE…) ; « Toutes les lignes » additionne. **Choix de l'indice** : clic droit sur la ligne « Tendance » du panneau Scénarios → menu des indices (MSCI World, S&P 500, Nasdaq-100, Euro Stoxx 50, CAC 40, MSCI Emerging Markets…, avec leur rendement annuel moyen sur 10 ans calculé depuis l'historique) ; le choix est retenu par placement et par ligne. Par défaut : l'indice suivi par le titre. Avec une seule ligne : courbe valeur + versé du PEA. Courbe de valeur : pas de bouton 1 mois / 3 mois ; affichage depuis l'ouverture jusqu'à aujourd'hui, **zoom à la molette** (ECharts dataZoom), double-clic ou « Tout afficher » pour revenir. |
| **Capital** | Maquette 01/12/2026, rien ne s'y saisit. Vocabulaire retenu : **capital réel** (argent sur les comptes, mobilisable) et **capital théorique** (réel + placements **nets des impôts qu'une vente déclencherait** + parts sociales + créances − dettes) ; pas « net » ni « patrimoine ». Impôt : 31,4 % des gains (12,8 % + 18,6 % de prélèvements sociaux) tant que le PEA a moins de 5 ans, 18,6 % ensuite ; taux dans Paramètres. Cartes : capital réel, **capital théorique** (mise en avant), impôts si je vendais (montant + règle), épargné dans l'année. **Évolution** mois par mois depuis le début de l'historique : capital théorique et capital réel, l'écart entre les deux coloré (vert) ; le théorique tracé est déjà net d'impôts ; infobulle au survol, zoom molette, double-clic ou « Tout afficher ». **Épargne par mois** (barres vertes / orangées, ligne de cumul sur sa propre échelle, mêmes mois et même zoom que l'évolution). **Du réel au net** : cascade capital réel → + placements → + parts sociales → + on me doit → − je dois → (cascade : capital réel → + placements → − impôts si je vendais → + parts sociales → + on me doit → − je dois → = capital théorique). **Où est mon argent** : barre de répartition + liste des comptes (clic → Comptes ou Investissement). |
| **Paramètres** | Maquette 01/12/2026, même présentation que Workflow et Career : une page, cartes sur deux colonnes, enregistrement immédiat. Gauche : **Catégories** (pastille de couleur, groupe Essentiel / Envies / Épargne, nombre d'opérations, menu ⋮, ligne « Nouvelle catégorie… » avec palette + Ajouter), **Règles de reconnaissance** de l'import (contient → libellé · catégorie, suppression), **Intermédiaires de paiement** (étiquettes + ajout). Droite : **Données** (fichier, ouvrir l'emplacement, sauvegarde du jour, sauvegarder maintenant, restaurer), **Saisie et automatismes** (liens entre volets Proposer / Automatique, récurrents au nouveau mois, autocomplétion, doublons, mise à jour des cours au lancement, partage Tricount par défaut), **Micro-entreprise** (taux BIC + versement libératoire, total), **Investissement** (taux d'impôt avant / après 5 ans, déduction des impôts du capital théorique on / off, scénarios, versements visés par placement), **Indices** (rendement sur 10 ans, étendue des données, titre qui le suit, Actualiser, + Indice). |
| **Dettes** | Grand tableau de toutes les dettes et créances (prêts, paiements en N fois, Tricount) : échéances, montants, dates, payées / à venir, total restant. |
| **Comptes** | Liste des comptes avec solde, ajustements sur relevé, **import des relevés CSV** (rapprochement). |
| **Paramètres** | Catégories, comptes, récurrents, taux Urssaf et périodicité, titres suivis, hypothèses de simulation, données (sauvegarde, restauration, export Excel). |

Réponse à « 3 volets, comment organiser le dashboard » : **un tableau de bord en haut de chaque écran de volet** + **l'Accueil qui les résume tous**, et **Capital** comme tableau de bord transverse. Pas un dashboard géant à widgets.

### 5.1 Fenêtres
- **Nouvelle opération / modifier** (dépense, revenu, virement ; case « partagée » → part en %).
- **Achat de titres** → à l'enregistrement : « Créer le virement compte chèque → PEA de X € ? » (Oui / Non).
- **Vente / facture** → « Créer le revenu sur [PayPal / compte chèque] ? ».
- **Paiement Urssaf** (période, montant proposé = dû).
- **Dette** (prêteur, montant, échéancier facultatif).

## 6. Règles fonctionnelles

### 6.1 Saisie
- Montants tapés librement (`12,5`, `12.50`, `12,50 €`), stockés en centimes.
- Compte et catégorie proposés d'après la dernière saisie au libellé proche (« Courses appoint » → Courses, Carte CA).
- Date du jour par défaut ; sélecteur de date natif.

### 6.2 Micro-entreprise
- Le CA d'une période = somme des ventes **encaissées** dans la période (régime micro : CA encaissé).
- Montant Urssaf **estimé** = CA déclaré × taux global **22,9 %** = deux composantes réglables, datées : **prestations de services BIC 21,2 %** + **versement libératoire 1,7 %** (décision 01/12/2026 ; pas de ligne CFP, l'écart de ~1 € par trimestre est accepté). Constaté en 2026 : T1 493 € → 114 €, T2 852,45 € → 198 €, T3 295,39 € → 69 €.
- Le montant **réellement payé** se saisit (ou s'importe) et c'est lui qui compte dans les stats ; l'estimé sert à prévoir l'échéance.
- Périodicité réglable (trimestrielle → mensuelle) à partir d'une date.

### 6.3 Investissement
- Cours : un par jour ouvré et par titre ; **correction manuelle prioritaire** sur la source.
- Valeur d'une ligne = quantité × cours du jour ; investi = somme (quantité × PU + frais).
- Fiscalité PEA (2026) : après 5 ans d'ancienneté du plan, gains exonérés d'impôt sur le revenu mais soumis aux prélèvements sociaux de **18,6 %** ; avant 5 ans, retrait = clôture + PFU de **31,4 %** (12,8 % + 18,6 %). Taux en paramètres (ils changent). Date d'ouverture du PEA : **07/04/2026** (relevé de titres Fortuneo), 5 ans atteints le **07/04/2031**. (Les maquettes disent encore « mars 2031 » : à corriger au développement.)

#### Simulation (hypothèses, jamais présentée comme une prévision)
Recalculée à chaque lancement avec le cours du jour. Deux graphes, mêmes scénarios, mêmes horizons (1 an, 5 ans, 15 ans, date libre), chacun en **brut**, **gain** (= valeur − total investi) et **net** (gain après prélèvements selon que l'horizon passe ou non les 5 ans du plan).

1. **Portefeuille actuel** : valeur du jour × (1 + r)^années. Aucun nouveau versement.
2. **Avec versements à mon rythme** : on part de la valeur du jour et on ajoute chaque mois le **versement mensuel moyen réel** = total versé ÷ nombre de mois écoulés depuis le premier versement (mois sans versement compris). Deux mois de pause font donc baisser la moyenne, et elle remonte quand les versements reprennent : la simulation suit ce que je fais vraiment, sans rien inventer. Un champ permet de forcer un montant pour tester (« et si je mettais 150 €/mois ? »), sans écraser le rythme réel. **Versement visé** (paramètre, 100 €/mois pour Axel) : valeur par défaut du champ ; deux boutons « Objectif » et « Rythme actuel » permettent de passer de l'un à l'autre.

**Scénarios** de rendement annuel r :
- Prudent 3 %, Médian 6 %, Optimiste 8 % (modifiables).
- **Tendance** : rendement annuel moyen réel de l'indice suivi par le titre (MSCI World pour DCAM) sur les 10 dernières années, calculé à partir des cours historiques. DCAM n'existe que depuis mars 2025 : trop court pour une tendance fiable, donc on prend l'historique de l'indice via un ETF MSCI World plus ancien (proxy réglable par titre). Affiché avec la période utilisée et la mention « performances passées ». Une bande autour de la courbe (± l'écart observé d'une année sur l'autre) rappelle que ça varie.

Placement à taux fixe (PEL, plus tard) : intérêts composés au taux du contrat, mêmes deux graphes.

### 6.4 Tricount
- Partage par défaut 50 % ; modifiable par opération, en % ou en montant (comme Tricount : « par parts » ou « par montant »).
- Le solde = l'équilibre entre nous (pas de cagnotte versée d'avance). Il doit pouvoir être comparé au solde affiché dans l'app Tricount (ajustement daté si écart).
- L'app Tricount annonce un export des données ; format exact à vérifier par Axel. S'il existe en CSV / Excel, il rejoint l'import mensuel (6.6).

### 6.5 bis Dettes
- Une dette : prêteur / libellé, montant total, nombre d'échéances (facultatif), montant par échéance (calculé, modifiable), date de début, catégorie (pour les paiements en N fois).
- Rattacher une opération : depuis la fenêtre d'opération (liste « Dette » filtrée sur les dettes ouvertes) ou au rapprochement d'import (proposé si le libellé et le montant correspondent).
- Une dette est soldée quand le restant dû est à 0 ; elle passe dans « Terminées ».

### 6.6 Import des relevés (CSV)
- Sources vérifiées ou probables : **PayPal** (CSV jusqu'à 12 mois par demande, historique 7 ans), **Crédit Agricole** (export des opérations depuis l'espace en ligne, format à confirmer avec un vrai fichier), **Tricount** (à confirmer). Fortuneo : peu d'opérations, saisie à la main suffit en V1.
- Un format de lecture par source (colonnes, séparateur, format de date), testé sur un vrai fichier (anonymisé en fixture).
- Rapprochement : une ligne de relevé = une opération existante si même compte, même montant, date à ± 3 jours. Sinon, nouvelle opération proposée avec catégorie devinée (règles apprises du libellé : « SPOTIFY » → Abonnements). Rien n'est écrit avant validation.
- Les prélèvements de la carte à débit différé et les alimentations PayPal sont reconnus et proposés comme **virements**, pas comme dépenses.
- **Fenêtre d'import** (maquette 01/12/2026) : étapes Fichier → Vérification → Terminé ; source, compte, période et nombre de lignes ; filtres Tout / À vérifier / Nouvelles et virements / Rapprochées / Ignorées ; une ligne = date, montant, **libellé brut de la banque** (police à chasse fixe) au-dessus du **libellé retenu** (modifiable), catégorie, « Reconnu par » (récurrent, opération déjà saisie, règle, ressemblance, virement, aucune), statut (clic = ignorer / reprendre). Récapitulatif en bas ; les lignes « à vérifier » restantes partent dans « À faire » si l'on valide.
- **Interprétation des libellés** : la banque écrit souvent le nom du **prestataire de paiement** au lieu du commerçant (« CB SUMUP *BAR DU PORT », « SQ *LA FROMAGERIE », « PAYPAL *STEAM », « GOCARDLESS BASIC-FIT »). Règles :
  1. retirer les préfixes techniques (CB, PRLV SEPA, VIR SEPA, date de l'achat, référence) et la **liste des intermédiaires** connus (SUMUP *, SQ *, PAYPAL *, GOCARDLESS, ZETTLE, STRIPE, LYDIA…, modifiable dans Paramètres) pour proposer un libellé propre ;
  2. chercher dans l'ordre : opération déjà saisie (même compte, montant, date ± 3 jours) → récurrent → **règle** « contient X → libellé · catégorie » → ressemblance avec un libellé des mois précédents → sinon « À vérifier » ;
  3. quand on choisit la catégorie d'une ligne à vérifier, case **« Retenir pour la prochaine fois »** (cochée par défaut) qui crée la règle ; les règles se gèrent dans Paramètres ;
  4. les marchands « fourre-tout » (Amazon, Cdiscount, PayPal sans détail…) ne créent pas de règle : catégorie à choisir à chaque fois.
- Doublons : une ligne déjà importée (même identifiant de source ou même date / montant / libellé) est ignorée.

### 6.6 bis Formats d'export réels (analysés le 01/12/2026 sur les fichiers de `Datas/`)
Lecture **sans IA** : règles fixes + vérification par les soldes. Prototypes Python testés dans `conception/prototypes-import/` (à porter en TypeScript, avec fixtures **anonymisées** pour les tests).

**Crédit Agricole · CSV** (export « année glissante », un seul fichier pour tous les comptes)
- Encodage **Windows-1252**, séparateur `;`, montants `1 254,00` (espace milliers, virgule), dates `JJ/MM/AAAA`, colonnes Débit / Crédit séparées (jamais les deux sur une ligne).
- Plusieurs **sections** dans le même fichier, repérées par leur en-tête :
  - « Compte de Dépôt carte n° … » / « Livret A carte n° … » / « Compte Sur Livret carte n° … » : en-tête `Date d'opération;Date valeur;Libellé;Débit euros;Crédit euros;` puis les opérations. Le numéro sert à choisir le compte (stocké masqué ···416).
  - « Encours débité le 31 mars 2026;-724,44 € » + `Date;Libellé;Débit euros;Crédit euros;` : **détail des achats carte** du mois (débit différé). Chaque ligne = dépense sur le compte *Carte* à sa date ; la ligne « Prélèvement carte · DEPENSES CARTE X0000 AU … » du compte chèque = **virement** compte chèque → Carte (même montant que l'encours). Le détail carte n'existe dans l'export que depuis mars 2026.
  - « Solde au JJ/MM/AAAA … € » de chaque compte : contrôle du solde après import.
- Libellé **multi-lignes entre guillemets** (jusqu'à 6 lignes) : 1re ligne = type (Prélèvement, Virement émis, Virement en votre faveur, Prélèvement carte, Cotisation, Frais, Retrait au distributeur, Intérêts créditeurs), 2e ligne = contrepartie (« WEB MONSIEUR <NOM> <PRÉNOM> », « VIR INST vers … », « DE … », « PayPal Europe S.a.r.l. … », « BASIC FIT FRANCE »…), lignes suivantes = références (ICS, RUM, n° de transaction) : gardées dans la note, ignorées pour la reconnaissance.
- **Virement interne** reconnu quand la contrepartie est le titulaire lui-même (son **nom de titulaire**, réglé dans Paramètres, ex. « MONSIEUR <NOM> <PRÉNOM> », « VIR INST … <NOM> ») **et** qu'une ligne miroir existe sur un autre compte déclaré (Livret A, CSL) ; sinon on demande. Les prélèvements « PayPal Europe » = virement compte chèque → PayPal (la dépense réelle est dans l'export PayPal).

**Crédit Agricole · relevés PDF** (historique avant l'année glissante : compte chèque, Livret A, CSL depuis 2023)
- `pdftotext -layout`, une opération = ligne `JJ.MM JJ.MM Type Libellé … montant` (l'année vient de la période du relevé), lignes de détail en dessous ; colonne Débit ou Crédit déduite de la position du montant sous les en-têtes « Débit » / « Crédit » de la page.
- **Contrôle obligatoire** : ancien solde + crédits − débits = nouveau solde. Testé sur les **61 relevés fournis : 61 justes**. Un relevé qui ne tombe pas juste n'est pas importé (message clair).

**PayPal · CSV** (« Relevé d'activité », jusqu'à 3 ans)
- UTF-8 avec BOM, séparateur `,`, champs entre guillemets, montants `-9,60`, colonnes : Date, Heure, Fuseau horaire, Description, Devise, Brut, Frais, Net, Solde, N° de transaction, Adresse e-mail, Nom, …, N° de la transaction de référence.
- Règles par « Description » : paiement (préapprouvé, standard, mobile, Express Checkout, sur site, abonnement) **négatif** = dépense, catégorie selon « Nom » (Patreon, Spotify, Crunchyroll…) ; **positif** (Paiement mobile / standard / groupés reçus) = revenu, souvent une vente STL → volet Micro-entreprise ; « Virement bancaire sur le compte PayPal » = virement compte chèque → PayPal (approvisionnement automatique, rapproché du prélèvement CA) ; « Retrait initié par l'utilisateur » = virement PayPal → compte chèque ; « Remboursement de paiement » / « Annulation » = annule la dépense liée (via n° de référence) ; « Crédit des acheteurs PayPal » / « Paiement 4X » = **paiement en plusieurs fois** → dette.
- **Devises** : un paiement en USD est suivi de deux lignes « Conversion de devise standard » (USD +, EUR −) liées par le n° de référence : on garde **un seul** mouvement, au montant en **EUR**. Les lignes « Solde » sont par devise : ne pas les additionner.
- Frais PayPal (colonne Frais, rares) = dépense catégorie Frais, ou déduits de la vente (volet Micro-entreprise).

**Tricount · CSV** (un groupe = 4 fichiers)
- `…_expenses.csv` : `date (AAAA-MM-JJ), type, description, category, paid_by, total, <une colonne par membre>` (montants en point décimal, part vide = 0). Ma part = colonne à mon nom (nom Tricount réglé dans Paramètres). Si payé par moi : dépense de ma part + créance de (total − ma part) ; si payé par l'autre : dépense de ma part sur le compte Tricount (je dois).
- `…_reimbursements.csv` : mêmes colonnes, type `reimbursement` = **virement** entre moi et l'autre (solde la dette), à rapprocher du virement bancaire (« WEB <prénom nom> », « VIR INST de <nom> »).
- `…_summary.csv` / `…_settlements.csv` : solde final de chaque membre → **contrôle** du solde du compte Tricount après import.
- Lignes saisies comme dépense mais qui sont des remboursements (description « Remboursement », part d'un seul membre) : proposées comme remboursement.

**Fortuneo** (pas d'export tableur)
- **Avis d'opéré PDF** (un par achat, format constant) : lus par `pdftotext -layout` + expressions régulières : titre + ISIN (« … (FR001400U5Q4) »), date et heure, sens (Achat / Vente), quantité, cours, montant brut, courtage, montant net, référence. Testé sur les 4 avis fournis. La référence évite les doublons.
- **Relevé de titres PDF** (trimestriel) : date d'ouverture du PEA, cumul des versements, et par ligne : ISIN, quantité, cours, date du cours, valorisation, prix de revient, plus-value latente → **contrôle** des quantités et du prix moyen calculés par l'appli.
- Les versements espèces vers le PEA viennent du relevé Crédit Agricole (virement compte chèque → PEA).

### 6.5 quater Icône
Icône de l'appli à créer au début du code, **cohérente avec Workflow et Career** (même script `electron/icon.cjs`) : carré arrondi rx 120 sur 512 px, teinte de l'appli **#6FA3D9**, lettre **F** tracée au trait #1E1F21 (épaisseur 44–48, bouts arrondis) comme le W de Workflow ; `icon.png` 512 px (README) + `icon.ico` multi-tailles (electron-builder, fenêtre, barre des tâches, raccourci), générés par script. Validation d'Axel avant intégration.

### 6.5 ter Fin de vie du projet local et sécurité (décision du 01/12/2026)
- À terme, **le dossier de code local est supprimé** : il ne reste sur le PC que `E:\Finance\` (programme, `finance-data.json`, sauvegardes, pièces jointes). Le code vit **uniquement sur GitHub** (dépôt privé), d'où il peut être recloné pour une évolution.
- Le dépôt doit donc se suffire à lui-même pour reprendre le travail : code, tests, CI, README, `CLAUDE.md`, et la conception **non sensible** (`docs/conception/` : cahier des charges, ECRANS.md, maquettes hors ligne, captures de démonstration, prototypes d'import sans données).
- **Ne vont jamais sur GitHub** : relevés et exports (CSV, PDF, Excel), `finance-data.json`, sauvegardes, pièces jointes (factures PDF), `.env`, jetons, noms et numéros réels. Tout ce qui est sensible reste en local, **sauvegardes comprises** (`E:\Finance\sauvegardes`).
- Règles élémentaires : dépôt privé ; aucun secret dans le code ni dans l'historique Git (si ça arrive : révoquer le secret, pas seulement supprimer le fichier) ; `.gitignore` posé avant le premier commit ; données de test et captures uniquement avec des données inventées ; noms propres à l'utilisateur (titulaire, membres Tricount) en **paramètres**, jamais en dur ; dépendances à jour (Dependabot) ; la CI ne reçoit aucun secret.

### 6.5 Validation
- Un virement a toujours ses deux lignes ; supprimer l'une supprime l'autre (confirmation).
- Supprimer un ordre d'achat / une vente lié à une opération : demander si l'opération liée est supprimée aussi.

## 7. Tableaux de bord (contenu, détail en maquette)
- **Budget** : donut des catégories du mois ; barres dépenses par mois (12 derniers) ; reste à dépenser.
- **Entreprise** : CA par mois (barres), par canal (donut), cumul versé à l'Urssaf (grand chiffre), meilleur mois.
- **Investissement** : courbe valeur vs investi (zoom molette comme Workflow), gain / perte en € et %, simulation 1 / 5 / 15 ans (brut / net).
- **Capital** : courbe mensuelle disponible / patrimoine net ; épargne par mois (barres, négatif en rouge) + cumul ; répartition par compte.

## 8. Données (contrat)

### 8.1 Fichiers
- Livraison : `E:\Finance\programme\Finance.exe` ; données `E:\Finance\finance-data.json` ; `E:\Finance\backups\` (une sauvegarde par jour) ; `E:\Finance\pieces\` (factures et justificatifs copiés) ; `E:\Finance\exports\`. En dev : `%APPDATA%\finance\dev-data\` (données inventées seulement).
- Cours en cache dans le JSON (`prices`), la source n'est interrogée que pour les jours manquants.

### 8.2 Schéma (deviendra `app/src/data/schema.ts`, en zod) — pensé pour passer tel quel en tables Supabase
Conventions : chaque collection = une future table ; id texte stable (`uuid`) ; montants en **centimes entiers** (`amountCents`, signé : − sortie, + entrée) ; dates `AAAA-MM-JJ` ; horodatage ISO pour `createdAt` / `updatedAt` ; liens par id, jamais par nom ; pas d'objet imbriqué profond.

```ts
FinanceData = {
  version: 1,
  settings: {
    currency: 'EUR',
    categories: Category[],          // { id, name, kind: 'expense'|'income', volet, color, archived }
    channels: string[],              // Discord, Instagram, Cults3D, PayPal…
    urssaf: { rates: UrssafRate[], periodicity: Periodicity[] },   // datés
    tax: { peaSocialRate: 0.186, pfuIncomeRate: 0.128 },
    simulation: { scenarios: { pessimistic: 0.03, median: 0.06, optimistic: 0.08 }, monthlyContributionCents: 0 },
  },
  accounts:     Account[],      // { id, name, type, institution, openingBalanceCents, openingDate, openedOn?, archived }
  operations:   Operation[],    // { id, date, budgetMonth?, accountId, kind: 'expense'|'income'|'transfer', amountCents,
                                //   categoryId?, volet, label, note, transferId?, sharedPct?, status: 'planned'|'done',
                                //   links: { recurringId?, saleId?, invoiceId?, tradeId?, debtId?, urssafPeriodId? }, source: 'manual'|'import'|'recurring' }
  recurrings:   Recurring[],    // { id, label, amountCents, categoryId, accountId, day, frequency, start, end? }
  budgets:      Budget[],       // { id, month, categoryId, amountCents }        (si enveloppes retenues)
  debts:        Debt[],         // { id, label, lender, accountId, totalCents, installments?, installmentCents?, startDate, categoryId?, closedOn? }
  sales:        Sale[],         // { id, date, label, channel, amountCents, declared: 'yes'|'no'|'unsure', note?, invoiceId?, operationId? }
  imports:      ImportBatch[],  // { id, source: 'ca'|'paypal'|'tricount', file, importedAt, lineCount }
  rules:        CategoryRule[], // { id, pattern, categoryId, accountId?, kind? }  (catégorie devinée à l'import)
  invoices:     Invoice[],      // { id, number, date, client, amountCents, file, paidOn? }
  urssafPeriods: UrssafPeriod[],// { id, start, end, dueDate, revenueCents (calculé, figé à la déclaration), rate, dueCents, paidCents, paidOn? }
  assets:       Asset[],        // { id, name, isin?, ticker?, kind: 'etf'|'stock'|'fixed_rate', accountId, rate? }
  trades:       Trade[],        // { id, date, assetId, quantity, unitPrice (décimal, 4 chiffres), feesCents, operationId? }
  prices:       Price[],        // { assetId, date, close, source: 'api'|'manual' }
}
```

### 8.3 Règles de stockage (comme Workflow / Career)
JSON indenté 2 espaces, ordre de clés stable ; écriture atomique (`.tmp` + renommage) ; sauvegarde quotidienne ; validation zod au chargement (invalide → bandeau, lecture seule, jamais écrasé) ; rechargement à chaud si le fichier change ; version + migration à chaque changement de schéma.

## 9. Reprise de l'historique (par Claude, hors appli)

Comme pour Workflow et Career : Claude construit `finance-data.json` à partir de :
- `2025.xlsx` / `2026.xlsx` (dépenses par mois, depuis septembre 2025), `Compta2025.xlsx` / `Compta2026.xlsx` (ventes depuis octobre 2025), `Investissement 2026.xlsx` (achats PEA depuis avril 2026) ;
- **relevés bancaires Crédit Agricole** janvier 2025 → aujourd'hui (à fournir) ;
- **relevés PayPal** même période (à fournir) ;
- éventuellement un export Tricount.

Cas connus à traiter : **prêt étudiant de 7 000 €, soldé**, dont une partie a été remboursée depuis un ancien compte non fourni → l'historique ne contient pas tous les remboursements : créer la dette avec un **solde d'ouverture / ajustement daté** pour qu'elle apparaisse soldée et cohérente. D'autres petits recalages de ce type sont attendus (historique volontairement limité à 2025+).
Méthode : relevés = vérité pour les montants et les dates ; Excel = catégories et notes. Rapprochement ligne à ligne, détection des doublons (achat carte + prélèvement différé), reclassement des virements (PEA, PayPal, Livret A) qui étaient comptés en dépenses, correction du décalage du salaire. **Rapport + validation avant écriture.** Données perso jamais dans le dépôt.

## 10. Direction artistique
Celle de Workflow / Career (sombre seulement, anthracite, Manrope, chiffres tabulaires, rayons 20–24 px, pastilles pastel), avec **une teinte propre à Finance** (Workflow = or, Career = vert, Atelier = jaune) : **bleu** validé le 01/12/2026, point de départ `#6FA3D9` (nuance exacte en maquette). Montants : sorties en texte normal, entrées en accent ; négatifs du capital en rouge doux.

## 11. Technique

### Stack (reprise de Career)
TypeScript, Electron, React, Vite, Vitest, electron-builder (cible `dir` + `scripts/install.cjs`). Zustand, zod, date-fns, lucide-react, Manrope embarquée. `exceljs` (export Excel). Graphes : **ECharts** (validé 01/12/2026) — courbes zoomables à la molette des années aux semaines (le jour possible mais secondaire).

### Cours de bourse
- Appel dans le **processus principal Electron** (pas de clé dans l'interface), une fois par lancement, puis cache.
- Source pressentie : données de fin de journée gratuites (ex. Yahoo Finance pour `DCAM.PA`, Amundi PEA Monde MSCI World, ISIN FR001400U5Q4, Euronext Paris). Source non officielle : prévoir une source de secours et, en dernier recours, la saisie manuelle (I4). À vérifier au moment de coder, avec réponses enregistrées en fixtures pour les tests (comme Career).
- Hors ligne : l'appli marche avec le dernier cours connu et affiche sa date.
- **Indices de la simulation : récupérés dynamiquement, jamais codés en dur (exigence forte d'Axel).** Au lancement (au plus une fois par jour), le processus principal télécharge l'historique mensuel de chaque indice de la liste et calcule son **rendement annuel moyen sur 10 ans** : (dernière clôture / clôture d'il y a 10 ans)^(1/10) − 1. Utiliser de préférence une version **dividendes réinvestis** (indice « net return » ou ETF capitalisant qui le réplique), sinon le rendement est sous-estimé ; le **menu des indices** (clic droit sur Tendance) affiche pour chaque indice **l'étendue des données disponibles dans le temps** (« données de 1985 à nov. 2026 ») ; rien de plus sur la ligne Tendance elle-même ; la source et le ticker sont dans l'infobulle. Si l'historique fait moins de 10 ans, le calcul porte sur la période disponible et l'affiche (« sur 6 ans »).
- **Liste des indices** dans Paramètres : nom, ticker de la source, éventuel ETF de remplacement ; MSCI World, S&P 500, Nasdaq-100, Euro Stoxx 50, CAC 40, MSCI Emerging Markets proposés par défaut, ajout libre par ticker. Chaque titre détenu est rattaché à son indice (DCAM → MSCI World).
- Même source, même cache et mêmes règles hors ligne que les cours : si le téléchargement échoue, on garde la dernière valeur calculée et on affiche sa date ; jamais de valeur inventée. Réponses enregistrées en fixtures pour les tests.

### Structure
```
Finance/
├─ CLAUDE.md
├─ conception/        # ce document, maquettes, migration
└─ app/
   ├─ electron/       # main.cjs (fichier, sauvegardes, cours, pièces jointes) · preload.cjs
   └─ src/
      ├─ data/        # schema.ts, store.ts, ops.ts, balances.ts, capital.ts, urssaf.ts, invest.ts, simulate.ts (+ *.test.ts)
      ├─ pages/       # Home, Operations, Budget, Business, Invest, Capital, Accounts, Settings
      └─ ui.tsx
```
Toute la logique de calcul est **pure** dans `data/` (réutilisable telle quelle côté web / mobile plus tard).

### Tests (Vitest, logique pure)
Soldes, virements neutres, débit différé, Tricount, capital, CA par période et Urssaf, valorisation, simulation brut / net, parsing des montants, import CSV (fixtures anonymisées), schéma et migrations.

### Dépôt, CI et ligne de commande (décision 01/12/2026)
- Dépôt GitHub privé `aelhn/Finance`, branche `main`, créé au début du code. Authentification par jeton saisi par Axel lui-même : la session de code **tente un `git push`** pour faire apparaître la fenêtre d'identification (Git Credential Manager) ; le jeton n'est jamais demandé dans la conversation ni écrit dans un fichier. Code dans `E:\Dev_Projects\Finance` ; la conception et les relevés restent dans `Téléchargements\Finance_Conception` (lus sur place, jamais versionnés).
- **Pipeline GitHub Actions** à chaque push et pull request : `npm ci` → `npm run lint` → `npm run typecheck` → `npm test` (Vitest) → `npm run build`. Un push rouge ne se livre pas.
- Tests unitaires automatisés sur toute la logique de `data/` (voir ci-dessus), plus un test de bout en bout minimal comme `npm run e2e` de Workflow si utile.
- Commandes en ligne (`app/`) : `npm run dev:vite` + `npm run dev:electron`, `npm test`, `npm run build`, `npm run build:exe`, `npm run check` (lint + types + tests, la même chose que la CI).
- `.gitignore` : `base_material/`, données, `.env*`, sorties de build. Aucune donnée perso dans le dépôt (fixtures anonymisées seulement).

## 12. Limites
- **Demander** : nouvelle dépendance, changement de schéma, suppression de données, nouvelle source de cours.
- **Jamais** : données perso dans le dépôt (relevés, montants réels, factures) · écraser un JSON invalide · supprimer les sauvegardes · se connecter aux banques (pas d'agrégateur, pas d'identifiants bancaires) · présenter une simulation comme un conseil d'investissement.

## 13. Critères de réussite V1
1. L'historique depuis janvier 2025 est importé et les soldes collent aux relevés à fin de mois.
2. Saisir une dépense prend moins de 5 secondes.
3. Un mois neuf n'exige aucune recopie : les récurrents sont là.
4. Un versement PEA ou un transfert PayPal ne change pas le capital.
5. Le solde Tricount de l'appli correspond à celui de l'app Tricount.
6. Le montant Urssaf dû de la prochaine échéance est affiché sans calcul à la main.
7. La valeur du PEA est à jour au lancement et la simulation 1 / 5 / 15 ans s'affiche en brut et en net.
8. Aucun texte ne déborde (test avec libellés très longs).

## 14. Feuille de route (proposée)
1. Conception : ce document validé + maquettes de chaque écran (canevas Claude, validées une par une) + dossier de migration (maquettes HTML autonomes + captures + spec + CLAUDE.md).
2. Socle : `app/` repris de Career, schéma zod, store, fichier + sauvegardes.
3. Reprise de l'historique (rapport → validation → écriture).
4. Coque + Opérations (+ comptes, virements, débit différé).
5. Budget (récurrents, catégories, enveloppes si retenues).
6. Entreprise (ventes, factures, Urssaf).
7. Investissement (achats, cours, courbe, simulation).
8. Capital + Accueil.
9. Paramètres, export Excel, exe.

## 14 bis. Idées pour plus tard (pas en V1)
- **Synchronisation bancaire automatique (DSP2)**, idée du 01/12/2026, à envisager plus tard. Pas d'accès direct à la banque pour un particulier : passer par un agrégateur agréé (AISP). Piste : **Enable Banking**, mode « restreint » gratuit pour un usage personnel (uniquement ses propres comptes, liés au préalable dans leur portail) ; GoCardless / Nordigen fermé aux nouvelles inscriptions depuis juillet 2025. Fonctionnement envisagé : bouton « Synchroniser » dans Comptes, les opérations récupérées passent par la **même fenêtre d'import** que les CSV (rapprochement, règles, doublons). Contraintes : renouveler l'autorisation environ tous les 6 mois (règle DSP2) ; une clé et une adresse de retour à déclarer une fois ; les données transitent par l'agrégateur, Finance ne stocke toujours que montants, dates et libellés. À vérifier : couverture Crédit Agricole, Fortuneo (compte espèces probablement, pas le détail des titres), PayPal. L'import CSV reste la base.

## 15. Décisions et questions ouvertes

Décidé (30/11/2026) :
- Une seule appli, trois volets + Capital ; données partagées via comptes et opérations.
- V1 = bureau, JSON ; schéma pensé pour Supabase plus tard.
- Livret A = épargne disponible, **pas** dans l'investissement.
- Historique à partir de janvier 2025, reconstitué par Claude.
- Maquettes : canevas Claude pendant la conception ; copie HTML autonome + captures dans le dossier de migration à la fin.

Décidé (01/12/2026) :
- Salaire de fin de mois = mois suivant, règle fixe sans réglage (4.4).
- Ventes : colonne « déclarée » gardée (oui / non / à vérifier) ; « NB » supprimée ; notes par clic droit.
- Urssaf : prestations BIC + versement libératoire, composantes de taux réglables, montant payé saisi (6.2).
- Parts sociales CA comptées dans le patrimoine.
- Compte espèces Fortuneo non suivi.
- Tricount : solde d'équilibre, partage en % ou en montant, affiché dans l'écran Dettes.
- Paiements en N fois : dette + échéances rattachées, pas d'achat compté d'un coup ; nouvel écran Dettes.
- Enveloppes dès la V1.
- Import CSV des relevés dans l'appli dès la V1.
- Simulation : deux graphes (portefeuille actuel / versements au rythme réel) ; scénarios 3 / 6 / 8 % + Tendance.
- ECharts ; couleur bleue ; nom « Finance ».

Reste à faire en conception (ordre prévu) :
1. Maquettes des autres écrans : Accueil (widgets), Budget, Récurrents, Entreprise, Investissement (expliquer les graphes de simulation), Capital, Dettes (+ Tricount, à approfondir), Comptes, Paramètres.
2. Axel envoie relevés CA / PayPal, export Tricount et Excel → normalisation des formats d'import.
3. Dossier de migration (maquettes HTML autonomes + captures + spec + CLAUDE.md), puis création du dépôt GitHub et du jeton par Axel, puis développement.

Ouvert :
- Date exacte d'ouverture du PEA (mars 2026 ?) — Axel vérifie.
- Format réel des exports Crédit Agricole et Tricount — à voir sur un vrai fichier.
- Algorithme d'enveloppes (base : revenu moyen 3 derniers mois, puis dépenses moyennes par catégorie) — à valider en maquette Budget.
