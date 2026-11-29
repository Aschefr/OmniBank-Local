# 📈 Documentation Page : Synthèse Financière & Export PDF

La page **Synthèse** offre une vue consolidée de vos finances sur une période donnée : ce mois-ci, 3, 6, 12 ou 24 mois glissants, une année, tout l'historique ou une période personnalisée. Elle se lit de deux façons, choisies en haut de la page avec le sélecteur **Tableaux | Graphiques** (le choix est retenu pour chaque profil) :
- **Tableaux** : la répartition détaillée de vos revenus et dépenses par type et par catégorie, mois par mois ;
- **Graphiques** : répartition des dépenses, recettes et dépenses par mois, évolution du solde, moyennes et rythme.

Elle exporte aussi des rapports PDF.

> [!NOTE]
> L'ancienne page **Tendances** a été retirée : sa courbe du solde et ses moyennes sont dans l'affichage **Graphiques** de la Synthèse.

---

## 📸 Illustrations

![Page Synthèse](../../../screenshots/04_synthèse.png)
*Vue en tableaux de la synthèse financière, ventilée par catégories et par mois.*

![Synthèse en graphiques](../../../screenshots/04_synthèse_graphiques.png)
*Affichage « Graphiques » : répartition des dépenses en barres, recettes et dépenses par mois, moyennes et rythme.*

![Évolution du solde](../../../screenshots/04_synthèse_graphiques_solde.png)
*Évolution du solde, comparable aux années précédentes.*

![Export PDF - Aperçu](../../../screenshots/04_synthèse_export_pdf.png)
*Génération du rapport financier PDF de la synthèse.*

![Export PDF - Impression](../../../screenshots/04_synthèse_export_pdf_print.png)
*Interface d'impression / sauvegarde PDF du document de synthèse.*

---

## 🛠️ Composants & Fonctionnalités

### 1. Filtres & sélection de période
Les filtres s'appliquent aux tableaux comme aux graphiques :
- **Sélection des comptes** : un ou plusieurs comptes, ou le cumul de tous les comptes.
- **Statut de rapprochement** : toutes les sommes, opérations rapprochées uniquement, ou non rapprochées uniquement.
- **Période** : « Ce mois-ci », 3, 6, 12 ou 24 mois glissants, une année calendaire, « Tout l'historique ».
- **Période personnalisée** : une plage exacte, de date à date.

### 2. Affichage « Tableaux » : matrice catégories × mois
- **🛍️ Dépenses variables** : alimentation, loisirs, vêtements, etc.
- **📋 Dépenses fixes** : loyer, abonnements, assurances, impôts.
- **💰 Revenus** : salaires, allocations, ventes.
- **🔁 Transferts & virements internes** : mouvements entre vos comptes. Avec des comptes choisis, le tableau des virements montre leur sens (+ reçu, − envoyé) et un total signé ; un virement entre deux comptes choisis ne compte dans aucun des deux. Sur « Tous les comptes », le résultat net global (`Revenus - Dépenses`) reste neutre.

Chaque catégorie parent s'affiche avec ses sous-catégories. Pour chaque ligne : la somme par mois, le **Total** et la **Moyenne mensuelle**. Les en-têtes de colonnes restent visibles pendant le défilement.

### 3. Affichage « Graphiques »
- **Répartition des dépenses** : par catégorie, en **barres** classées par montant (par défaut) ou en **anneau**, au choix (« Affichage de la répartition », retenu pour chaque profil). Toutes les catégories sont comprises (« Afficher les n catégories ») ; barres et anneau partagent 12 couleurs vérifiées pour les daltoniens, les plus petites catégories sont grises, comme « Autres ». Survolez ou touchez une barre, une part ou un mois pour lire ses montants.
- **Recettes et dépenses par mois** : en barres. Avec des comptes choisis, il devient **Entrées et sorties par mois** : les virements reçus et envoyés s'empilent dans une teinte plus pâle.
- **Évolution du solde** : suit la période, les comptes et le filtre de pointage. **Comparer aux années précédentes** (périodes d'un an au plus) ajoute l'année d'avant et celle d'encore avant, en pointillés, avec un tableau du début, de la fin, de l'écart et de la moyenne. Sur « Tous les comptes », les prêts sont laissés de côté (une mention le dit) ; un prêt coché reste compté. La courbe part du premier jour connu.
- **Moyennes et rythme** : par mois, semaine, jour et heure, sur la période et les comptes choisis.

Le mode confidentialité floute aussi les montants des graphiques.

### 4. Génération & exportation de rapport PDF
Pour la tenue de compte personnelle, l'analyse ou la présentation du bilan d'une association / CSE (mode Organisation) :
1. Cliquez sur **Exporter en PDF**.
2. Une fenêtre permet de configurer le rapport : sections, colonnes, types d'opérations, orientation, ou un modèle prêt à l'emploi (**Bilan Annuel Ménage**, **Relevé Détaillé**, **Grand Livre & Audit**, **Modèle Assemblée Générale**).
3. L'aperçu applique les mêmes règles que le PDF : nombre de pages estimé, lignes de coupe, saut de page ajoutable.
4. Utilisez le dialogue d'impression du système pour enregistrer le document en PDF.

Dans le PDF :
- la répartition suit votre choix Barres ou Anneau, avec 12 couleurs et un « Autres (n) » qui nomme les catégories regroupées ;
- le graphique par mois empile les virements quand des comptes sont filtrés ;
- deux sections, **Évolution du solde** et **Moyennes et rythme**, sont activées dans le modèle Bilan Annuel Ménage et désactivées dans les autres ;
- les rapports du mode Organisation ont la même répartition (barres par défaut).
