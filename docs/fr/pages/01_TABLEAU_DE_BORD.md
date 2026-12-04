# 📊 Documentation Page : Cockpit et Journal

OmniBank Local propose deux vues complémentaires pour suivre le cycle en cours (d'une paie à la suivante) :

| Vue | Rôle | Accès |
|---|---|---|
| **🎛️ Cockpit** | L'essentiel en un coup d'œil : reste à vivre, dépenses pointées, rythme de dépense, le point de la période, soldes et prévisions. **Écran d'accueil** de l'application. | Menu principal, clic sur le logo, onglet mobile |
| **📒 Journal** | La liste des opérations du cycle, pour saisir, rapprocher et filtrer. | Menu principal, onglet mobile |

Le Cockpit est toujours disponible : il ne se désactive pas dans la Configuration.

> [!NOTE]
> L'ancien **Tableau de bord** a été retiré. Ses informations se trouvent désormais ailleurs : patrimoine net sur le Cockpit, opérations à rapprocher dans le Journal, moyennes et rythme dans la **Synthèse** (affichage « Graphiques »), budgets et épargne dans **Budgets**.

---

## 📸 Illustrations

![Le Cockpit](../../../screenshots/01_cockpit.png)
*Le Cockpit : les trois jauges et le point de la période.*

![Le point, détail ouvert](../../../screenshots/01_cockpit_point.png)
*Le détail du point : une ligne par fait.*

![Évolution de la période et Cap sur la prochaine période](../../../screenshots/01_cockpit_previsions.png)
*Les tuiles, l'évolution de la période et le cap sur la prochaine période.*

![Journal des opérations](../../../screenshots/02_dashboard.png)
*Le Journal : opérations du cycle, soldes et rapprochement.*

![Saisie d'une opération](../../../screenshots/02_dashboard_saisie_operation.png)
*Modale de saisie rapide d'une nouvelle opération.*

---

## 🎛️ 1. Le Cockpit

Vue pensée pour un contrôle quotidien rapide. De haut en bas :

### Les trois jauges
- **Reste à vivre** : pourcentage restant et montant restant sur le reste à vivre initial du cycle. Les lignes sous la jauge (échéances en retard déduites, par exemple) sont cliquables.
- **Dépenses pointées** : part des dépenses prévues déjà rapprochées, avec le reste à venir.
- **Rythme de dépense (€/jour)** : jauge à aiguille comparant votre dépense quotidienne à votre moyenne, avec un verdict (ex. « Dans les clous »). En début de cycle, ou sans dépense, elle affiche « Pas encore assez de recul ».

### 🧭 Le point (mode personnel)
Sous les jauges, deux ou trois phrases résument la période de paie en cours, toujours dans le même ordre :
1. **La capacité de la période** : le reste à vivre jusqu'à la paie et ce qu'il donne par jour, ou le danger s'il y en a un (découvert prévu, reste à vivre négatif). Si ce mois coûte d'habitude plus cher en dépenses courantes (décembre, par exemple), un reste à vivre élevé en début de période est nuancé.
2. **Ce qui change par rapport à la période précédente**, charges fixes seulement : une échéance trimestrielle, semestrielle ou annuelle qui tombe (la facture d'eau, un abonnement annuel), le prix d'une charge fixe qui change (après un prix d'abord stable), une nouvelle charge fixe.
3. **Un point d'attention** : une échéance pas encore passée (en retard ou résiliée : OmniBank ne peut pas trancher), un creux de trésorerie couvert par une recette prévue, des dépenses courantes au-dessus de l'habitude au même stade de la période, une grosse échéance dans les 45 jours.

Dans les sept derniers jours de la période, le point annonce la suivante : recettes, dépenses prévues et marge, puis « un effort d'épargne à prévoir » ou « tout va bien ».

- **Voir le détail** liste une ligne par fait. Une ligne de récurrence ouvre les **Récurrences** sur cette récurrence dépliée, avec un bouton **Retour** vers le Cockpit ; la ligne « n opérations à vérifier » ouvre l'Historique.
- **Avec l'assistant IA** (réglage « Rédiger avec l'IA » de la carte « Le point du Cockpit », dans Configuration › Assistant IA) : un court paragraphe relie les faits. L'IA ne reçoit que les faits calculés, jamais une opération brute ; le paragraphe est réécrit en tâche de fond quand la situation change, ou une fois par jour. **Approfondir avec l'IA** ouvre une conversation qui commence par le point.
- **Sans IA** : les phrases calculées s'affichent ; le détail est le même.
- Une ligne sous les phrases indique l'ancienneté des données (dernier relevé ou dernier rapprochement).

Le point remplace les bilans périodiques en mode personnel. En mode Organisation, il ne s'affiche pas sur le Cockpit : le bilan périodique reste une notification, construite sur les mêmes faits.

### Les trois tuiles
- **Solde** du compte choisi, ou **Patrimoine net** sur « Tous les comptes » ; un clic ouvre la page Comptes.
- **Fin de cycle, opérations prévues seules** : solde prévisionnel à la prochaine paie, à partir de votre trésorerie (comptes courants et livrets, sans le capital restant dû des prêts).
- **À rapprocher** : nombre d'opérations en attente de rapprochement ; un clic ouvre le Journal.

### Évolution de la période
Cette carte compare votre solde à la prévision enregistrée au début de la période (le cycle de paie en mode personnel, l'exercice en mode Organisation). Une phrase dit où vous en êtes, avec une marge de tolérance pour ne pas alerter pour rien, et un repère compare votre rythme habituel à celui qui permet de finir à 0 €. La courbe se masque ; elle est repliée par défaut sur téléphone.

### 🔮 Cap sur la prochaine période
Recettes prévues, charges fixes, dépenses variables estimées et **marge nette estimée** de la prochaine période de paie. Son badge donne les dates de la période ; le mois projeté (celui qui en couvre le plus de jours) est indiqué en info-bulle. En mode Organisation, ou sans cycle de paie connu, la carte s'appelle **Cap sur le mois prochain** et projette le mois calendaire suivant. Chaque ligne ouvre une fiche détaillée avec son graphique. Sur téléphone, les quatre lignes se lisent comme un relevé, la marge nette en bas.

### ⏳ Chiffres provisoires
Tant qu'OmniBank connaît moins de quatre mois complets de vos opérations, certaines charges régulières ne sont pas encore repérées : la jauge « Reste à vivre » indique « Estimation provisoire : historique encore court », la fin de cycle porte un badge « Provisoire » et la jauge de rythme affiche « Rythme à confirmer ». Tout disparaît une fois l'historique assez long.

### ⚡ Un Cockpit prêt d'avance
Le cycle de fond (toutes les minutes) prépare ce qu'affiche le Cockpit dès que ce n'est plus prêt : à l'ouverture, les tuiles arrivent ensemble. Juste après une modification, avant le passage suivant, le point peut encore se calculer à l'ouverture ; sa place est déjà réservée, rien ne saute.

Dans l'en-tête du Cockpit : choix du compte affiché, bouton **Auto-Pilote** et **Nouvelle opération**.

## 📒 2. Le Journal

La liste des opérations du cycle en cours, l'outil de travail quotidien. Le cycle est la même période de paie que sur le Cockpit et les Budgets : du jour de paie à la veille de la suivante ; une paie en retard le prolonge, et après **Clôturer le mois en cours** il part du lendemain de la clôture.
- **Colonnes** : date, libellé, catégorie, montant, rapprochement et actions ; d'autres colonnes (comptes, enveloppe, récurrence, pièces jointes…) s'activent via le bouton **Colonnes**.
- **Filtres** : recherche, période, type, catégorie et « Non-rapproché avant paie ».
- **Actions** : **Importer un relevé**, **Relever en ligne** (si une banque est connectée), **Auto-Pilote** (ce qu'il fait seul quand un relevé arrive : rapprocher, enregistrer, fermer le sas ; seulement quand il est actif) et **Nouvelle opération**. Sur mobile, les trois premières sont dans le menu **⋯**, les filtres derrière le bouton **Filtres** (avec le nombre de filtres actifs) et **Nouvelle opération** est le bouton rond **＋** en bas à droite. L'Historique suit le même principe.
- **Rapprochement** : bouton **Rapprocher** sur chaque opération ; les opérations rapprochées s'affichent en retrait avec leur date de rapprochement. Sur mobile, chaque opération tient sur deux lignes : un bouton rond **✓** rapproche, un appui sur la carte ouvre la modification (avec **Dupliquer**, **Ignorer** et **Supprimer**), le compte est indiqué par sa pastille de couleur et les icônes 🔁 📎 🗂️ signalent récurrence, pièce jointe et enveloppe.
- **Barre « Période »** : navigation entre les cycles (◀ 📅 ▶) et bouton **Clôturer le mois en cours**. Sur ordinateur, elle reste en bas de la liste ; sur mobile, elle s'affiche dans l'en-tête via le bouton **📅 Période**.

Pour consulter toutes les opérations, toutes périodes confondues, utilisez l'**Historique**.

## ➕ 3. Saisie rapide (Nouvelle opération)

Le bouton **Nouvelle opération** ouvre la modale de création :
- **Compte(s)** : « Depuis » et/ou « Vers » selon le sens (dépense, recette ou virement).
- **Montant** et **date**.
- **Libellé** et **catégorie**.
- **Statut de rapprochement** : coché ou non.

Sur mobile, la saisie s'ouvre dans une fenêtre adaptée au téléphone : montant, libellé, comptes « Depuis » et « Vers » côte à côte (choix « — » pour aucun compte), date et catégorie, puis **Plus d'options** pour la récurrence, l'enveloppe, la date de rapprochement, le bordereau et les pièces jointes (ouvert d'office si l'opération les utilise). Le menu **⋯** de l'en-tête regroupe Mode Auto-Pilote, Dupliquer, Ignorer et Supprimer.

Pour une opération qui fait partie d'une récurrence, la fiche propose **Modifier la récurrence**, **Récurrences** et, si l'opération est pointée, **Retirer de la série** (voir la page Récurrences).

## 🤖 4. Bouton Auto-Pilote

La tuile Auto-Pilote du Cockpit a été retirée : l'état de l'Auto-Pilote (actif ou en veille), le compte à rebours avant le prochain relevé et le menu d'accès au Centre de contrôle sont dans le bouton **Auto-Pilote**, en haut du Cockpit.

## 🧭 5. Navigation et contrôles d'en-tête

- **Sur ordinateur** : menu horizontal en haut de l'écran.
- **Sur mobile** : barre d'onglets en bas de l'écran (Cockpit, Journal, Auto-Pilote, Chat IA s'il est activé, et **Plus** pour toutes les autres vues).
- **Annuler / Rétablir** : flèches ↩️ / ↪️ (ou `Ctrl+Z` / `Ctrl+Y`) pour annuler ou rétablir une action entière, en un seul appui.
- **Centre de notifications (🔔)** : alertes de budget, rappels d'échéances et, en mode Organisation, bilans périodiques.
- **Sélecteur de profil** : bascule entre vos profils (ex. *Finances personnelles*, *Association*).
- **Mode discrétion (👁️)** : masque les montants (`••• €`) dans un lieu public.
- **Thèmes** : Classique sombre et clair, Titanium sombre et Albâtre clair.

---

## 💡 Astuces & Bonnes Pratiques

> [!TIP]
> Commencez la journée sur le Cockpit : les jauges et le point vous disent en un coup d'œil où vous en êtes. Passez ensuite au Journal pour rapprocher les nouvelles opérations.
