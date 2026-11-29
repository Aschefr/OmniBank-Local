# Fiche de Connaissances : Reste à Vivre, Cycles de Paie et Cadence Journalière

## 1. Concept Fondamental du Reste à Vivre
Dans OmniBank, le **Reste à Vivre** est l'indicateur central de santé financière. Il représente la somme d'argent réellement disponible pour les dépenses courantes et discrétionnaires (alimentation, loisirs, imprévus), après déduction de toutes les charges fixes et engagements incompressibles du cycle.

## 2. Formules et Calculs
- **Solde Actuel** : Solde cumulé en temps réel du compte bancaire courant.
- **Charges Fixes Restantes du Cycle** : Somme de tous les prélèvements et échéances récurrentes programmés dans le cycle en cours qui n'ont pas encore été prélevés ou pointés (`is_reconciled = False`).
- **Reste à Vivre Immédiat / Disponible** :
  $$\text{Reste à Vivre Disponible} = \text{Solde Actuel} - \text{Charges Fixes Restantes du Cycle}$$
- **Recettes Restantes du Cycle** : Salaire ou revenus attendus avant la clôture du cycle (basés sur la date de paie prédite).
- **Dépenses Variables Estimées** :
  $$\text{Dépenses Variables Estimées} = \text{Cadence Journalière de Référence} \times \text{Nombre de Jours Restants dans le Cycle}$$
- **Reste à Vivre Projeté (Fin de Cycle)** :
  $$\text{Reste à Vivre Projeté} = \text{Solde Actuel} + \text{Recettes Restantes} - \text{Charges Fixes Restantes} - \text{Dépenses Variables Estimées}$$

## 3. Cadence Budgétaire (€/jour)
- **Cadence Réelle Constatée** :
  $$\text{Cadence Constatée} = \frac{\text{Total des Dépenses Variables Réelles du Cycle}}{\text{Nombre de Jours Écoulés dans le Cycle}}$$
- **Cadence Moyenne de Référence** : Moyenne lissée des dépenses courantes mensuelles (sur 3 à 6 mois), calculée hors charges fixes, hors transferts internes et **hors dépenses exceptionnelles (outliers)**.
- **Jauge Analogique du Cockpit** :
  - Minimum (0°) : 0 €/jour.
  - Centre (90°) : Cadence moyenne de référence (rythme d'équilibre).
  - Maximum (180°) : 2 × la moyenne (zone de surconsommation critique).

## 4. Gestion des Cycles Temporels
- **Mode Personnel (Cycle de Paie)** : Le cycle financier ne suit pas le mois civil mais la date de versement du salaire (`predict_next_paycheck`). Le cycle commence le jour de la paie (ex. le 28) et se termine la veille de la paie suivante (le 27 du mois d'après).
- **Mode Organisation (Mois Civil)** : Le cycle est calé du 1er au dernier jour de chaque mois civil.

## 5. Traitement des Dépenses Exceptionnelles (Outliers)
Les achats majeurs et non répétitifs (achat d'un véhicule, caution immobilière, gros électroménager) sont identifiés statistiquement par l'algorithme d'isolation des anomalies. Ils sont exclus du calcul de la cadence quotidienne afin de ne pas fausser le reste à vivre prévisionnel futur.

## 6. Le point du Cockpit (mode personnel)
Sous les jauges du Cockpit, « le point » résume la période de paie en deux ou trois phrases, toujours dans le même ordre :
1. La capacité de la période : reste à vivre jusqu'à la paie et ce qu'il donne par jour, ou le danger (découvert prévu, reste à vivre négatif). Un mois d'habitude plus cher (décembre) nuance un reste à vivre élevé en début de période.
2. Ce qui change par rapport à la période précédente, charges fixes seulement : échéance trimestrielle, semestrielle ou annuelle qui tombe, prix d'une charge fixe qui change (après un prix d'abord stable : au moins deux échéances identiques, une pour une annuelle ; écart d'au moins 1 € et 3 %), nouvelle charge fixe.
3. Un point d'attention : échéance pas encore passée (en retard ou résiliée, OmniBank ne peut pas trancher), creux de trésorerie couvert par une recette prévue, dépenses courantes au-dessus de l'habitude au même stade de la période (médiane des six dernières périodes), grosse échéance dans les 45 jours.
Dans les sept derniers jours, il annonce la période suivante (effort d'épargne à prévoir, ou tout va bien). « Voir le détail » liste une ligne par fait. Avec l'IA, un court paragraphe relie les faits ; il ne reçoit que les faits calculés. Le point remplace les bilans périodiques en mode personnel ; en mode Organisation, le bilan périodique reste une notification construite sur les mêmes faits.

## 7. Une échéance qui ne passe plus
Une échéance récurrente jamais prélevée (contrat résilié, frais bancaires remplacés par une nouvelle formule) reste d'abord « en retard », puis, une période complète et trois jours après sa date, n'est plus déduite du reste à vivre. Quand une nouvelle charge démarre dans la même catégorie, il s'agit souvent d'un remplacement : clôturer l'ancienne récurrence et créer la nouvelle, sinon les prévisions gardent l'ancienne.
