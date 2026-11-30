# 🔁 Documentation Page : Récurrences & Échéancier

La page **Récurrences** automatise la gestion et le suivi de vos opérations périodiques (abonnements, loyers, salaires, prélèvements d'énergie, assurances, échéances de prêt, virements récurrents) grâce à des modèles de récurrence et à deux affichages complémentaires : **Tableau** et **Chronogramme**. La page s'ouvre dans le dernier affichage choisi.

---

## 📸 Illustrations

![Gestion des Récurrences](../../../screenshots/08_recurrences.png)
*Vue d'ensemble des récurrences avec cartes de KPI, filtres et sélecteur d'affichage.*

![Chronogramme des Récurrences](../../../screenshots/08_recurrences_chronogramme.png)
*Affichage Chronogramme : une ligne par récurrence, une case par échéance.*

![Modification d'une Récurrence](../../../screenshots/08_recurrences_modification.png)
*Fenêtre d'édition des paramètres d'un modèle récurrent.*

![Propagation des Récurrences](../../../screenshots/08_recurrences_modification_propagé.png)
*Confirmation de mise à jour et régénération automatique des échéances.*

---

## 🛠️ Composants & Fonctionnalités

### 1. Indicateurs globaux
En haut de la vue, des cartes récapitulent vos engagements récurrents sur l'année sélectionnée :
- **Total dépenses fixes** (mensuel / annuel).
- **Total revenus récurrents**.
- **Solde net récurrent** : revenus récurrents − dépenses fixes.

### 2. Les deux affichages

#### 📋 Tableau
- La liste des modèles récurrents : libellé, compte(s), catégorie, fréquence, montant, prochaine échéance et statut (active ou clôturée).
- Un clic sur une ligne déplie ses échéances de l'année ; une échéance modifiée sur place propose **Propager vers le bas ⬇️** pour donner le même montant aux échéances suivantes.
- Édition, suppression, clôture ou réouverture d'une récurrence.
- Sur téléphone, chaque récurrence tient sur deux lignes : nom et montant, puis fréquence, jour, échéances rapprochées (par exemple 3/5), catégorie (un appui pour la changer) et « Fermé » si elle est clôturée.

#### 📅 Chronogramme
- Une ligne par récurrence sur les 12 mois de l'année sélectionnée, avec un code couleur :
  - **Prévisionnel** : échéance planifiée, pas encore rapprochée ;
  - **Rapproché** : échéance constatée et pointée en banque ;
  - **Ignoré** : échéance sautée.
- Un clic sur un segment ouvre un menu pour pointer l'échéance, la sauter ou la modifier, et rétablir le montant prévu d'une échéance ajustée automatiquement.
- Les en-têtes restent visibles pendant le défilement ; sur téléphone, la colonne de description reste fixe pendant le défilement latéral.

### 3. Filtres & recherche
- **Durée** : toutes, durée illimitée, ou durée limitée (avec date de fin).
- **Fréquence** : mensuelle, bimensuelle, trimestrielle, semestrielle, annuelle.
- **Recherche** : filtrage en temps réel dans les libellés.
- **Année (`< AAAA >`)** : d'une année à l'autre, pour l'historique ou les prévisions.

### 4. Projection automatique & montants
- **Projection glissante** : les échéances prévues sont générées en arrière-plan sur un nombre de mois d'avance réglable (12 par défaut). Aucun renouvellement manuel n'est nécessaire.
- **Modifier un modèle** (montant, jour, fréquence…) régénère ses échéances **non rapprochées** sans toucher aux échéances déjà pointées.
- **Les prévisions suivent le nouveau montant** : quand le montant d'une récurrence change par une échéance pointée saisie à la main dans la série, par l'assistant de nouvelle année ou par l'assistant IA, les prévisions à venir encore à l'ancien montant prennent le nouveau. Une prévision mise à la main à un autre montant, sautée ou déjà liée à un débit annoncé par la banque garde le sien. Un seul « Annuler » défait le tout.

### 5. Une opération et sa série
Depuis la fiche d'une opération (Journal, Historique) :
- **Rendre récurrente** une opération qui ne fait partie d'aucune série : l'interrupteur « Opération récurrente » démarre une série à partir d'elle, mensuelle par défaut.
- **Modifier une opération d'une série** : OmniBank demande s'il faut changer **Seulement celle-ci**, **Toutes les futures (et le modèle)**, ou **Créer une nouvelle série** (l'opération quitte sa série pour en démarrer une nouvelle, avec la même fréquence et la même durée).
- **Retirer de la série** : une opération **pointée** rangée par erreur dans une récurrence (un achat du même montant qu'un abonnement, par exemple) en sort. Elle reste enregistrée, en dépense variable si c'était une charge fixe ; les autres échéances ne changent pas, et « Annuler » la remet dedans. La détection automatique ne l'y remet plus. Une prévision ne se retire pas : on la saute ou on la supprime.

### 6. Automatismes (bouton ⚙️ Auto-Pilote)
Ces automatismes ne tournent que si l'**Auto-Pilote est actif** ; en veille, la fenêtre le rappelle et mène au Centre de contrôle.

Avec l'Auto-Pilote, les récurrences s'entretiennent seules :
- **Création automatique des récurrences** : une charge régulière vue plusieurs fois devient une récurrence ; une échéance de prêt, une assurance, une box internet ou un contrat d'énergie le devient dès sa première apparition. Les abonnements, les impôts et les versements d'épargne attendent d'être vus plusieurs fois.
- **Rangement d'une opération dans une récurrence existante** : seulement si elle vient du même marchand (un mot en commun avec les libellés bancaires déjà pointés sur la récurrence), jamais sur le seul montant. Chaque rangement apparaît dans le journal de l'Auto-Pilote (« Rangée dans une récurrence ») et s'annule de là.
- **Propagation automatique des hausses** : après trois prélèvements consécutifs à un nouveau prix, le modèle et ses prévisions suivent.
- **Saut d'échéance automatique** : une échéance jamais prélevée est sautée une période complète et trois jours après sa date. Elle n'est plus déduite du reste à vivre passé ce délai.
- **Clôture après échéances manquées** : une récurrence dont trois échéances consécutives n'ont pas été prélevées est clôturée.

Chaque décision automatique figure dans le journal de l'Auto-Pilote et peut être annulée.

> [!TIP]
> Une ancienne cotisation qui ne passe plus et une nouvelle qui passe chaque mois, comme lors d'un changement de formule bancaire : clôturez l'ancienne récurrence et créez la nouvelle, sinon les prévisions gardent l'ancienne pendant des mois. Le point du Cockpit signale l'échéance qui ne passe plus, et l'assistant IA (rôle Optimiseur) repère le remplacement.
