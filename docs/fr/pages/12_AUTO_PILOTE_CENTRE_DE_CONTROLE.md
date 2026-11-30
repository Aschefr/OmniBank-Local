# 🤖 Documentation Page : Auto-Pilote & Centre de Contrôle

L'**Auto-Pilote** est le moteur d'automatisation d'OmniBank Local. Il catégorise, rapproche, entretient vos récurrences et vos budgets à partir des relevés bancaires et des fichiers importés, de façon transparente, sans aucun recours au cloud. Vous passez de la saisie au contrôle : chaque décision est consignée et peut être annulée.

---

## 📸 Illustrations

![Centre de contrôle de l'Auto-Pilote](../../../screenshots/13_autopilote.png)
*Le Centre de contrôle : performance, opérations à vérifier.*

![Journal d'audit](../../../screenshots/13_autopilote_journal.png)
*Le journal d'audit, par lot : rapprochements, écritures créées, opérations à vérifier.*

---

## 🎯 1. Principes

1. **Souveraineté totale (zéro cloud)** : règles de libellés, modèles statistiques et IA locale (Ollama) tournent sur votre machine.
2. **Décider après coup** : les décisions sûres sont appliquées tout de suite, pour garder les soldes et le reste à vivre à jour ; les cas douteux attendent dans les opérations à vérifier.
3. **Réversibilité** : chaque action est consignée dans le journal d'audit et s'annule en un clic, seule ou par lot.
4. **Contrôle progressif** : vous choisissez les automatismes actifs et le seuil de confiance.

---

## 🧭 2. Activer, mettre en veille, relever

- Le bouton **Auto-Pilote**, en haut du Cockpit et du Centre de contrôle, indique l'état (actif ou en veille) et le **compte à rebours** avant le prochain relevé automatique. Son menu permet d'activer, de mettre en veille et d'ouvrir le Centre de contrôle.
- **L'Auto-Pilote est l'interrupteur général des automatismes** : actif, seuls les automatismes cochés tournent ; **en veille**, aucun ne tourne, même coché (ici, dans le Journal ou dans les Récurrences) : les opérations reçues attendent votre revue, aucune récurrence n'est créée, sautée ni clôturée, aucune enveloppe n'est créée ni ajustée. Les cases restent mémorisées pour la prochaine activation. Le relevé automatique continue d'aller chercher les opérations, et les suggestions d'enveloppes restent proposées.
- Les relevés automatiques demandent le **coffre-fort déverrouillé** (voir « Synchronisation bancaire directe »). Un relevé lancé à la main (**Relever en ligne**, ou depuis l'assistant IA) demande que **cet appareil** soit déverrouillé.

---

## 🏛️ 3. Le Centre de contrôle

Accessible depuis l'onglet **Auto-Pilote**.

### 📊 A. Performance
- **Précision** (décisions sans rejet) et **Temps épargné** (saisie évitée).
- Compteurs : **Rapprochements**, **Écritures** insérées automatiquement, **Récurrences** détectées, **Budgets** synchronisés.
- État du **coffre-fort** et date du **dernier relevé**.

### 📥 B. Opérations à vérifier (revue manuelle)
Les opérations pour lesquelles l'Auto-Pilote a un doute (confiance sous le seuil, catégorie fourre-tout, marchand qui vend de tout, doublon possible) :
- **Valider** la proposition, ou **changer** catégorie, libellé ou montant ;
- **Lier** l'opération à une prévision, ou la laisser en opération à part ;
- **Créer une règle** : le libellé est retenu pour les relevés suivants.

Corriger une opération ajuste aussi les autres opérations en attente au même libellé (catégorie et nom), qui restent à vérifier.

### 📜 C. Journal d'audit & flux des décisions
Les décisions sont regroupées par **lot** (un relevé, un import, un cycle de fond), avec un filtre par type : catégorisations, rapprochements, récurrences, budgets.
- **Sur ordinateur**, le journal se lit comme un grand livre : une ligne par décision (statut, opération, catégorie, montant, confiance), **Afficher le détail** pour l'avant/après et la raison.
- **Sur téléphone**, chaque lot tient sur une ligne et chaque décision sur deux ; les actions sont derrière le bouton **⋯**.
- **Types de décisions** : catégorisation, rapprochement confirmé, débit à venir lié à une prévision, virement interne lié (les deux côtés d'un virement entre vos comptes), récurrence créée (dès le premier mois pour une charge fixe), opération **rangée dans une récurrence** existante, hausse propagée, échéance sautée, récurrence clôturée, enveloppe ajustée ou proposée.
- **Actions** : **Annuler** une décision ; **Délier** un débit à venir d'une prévision ; **Dépointer** un rapprochement ; **Modifier et apprendre** ; **Annuler le lot** entier.

Ce que fait une annulation :
- **une écriture** acceptée par l'Auto-Pilote repart dans les opérations à vérifier, pour être corrigée (la supprimer ne servait à rien : le relevé suivant la recréait) ;
- **une liaison** à une prévision : la prévision attend de nouveau son prélèvement, la prévision refusée n'est plus proposée, et la ligne de la banque part dans les opérations à vérifier. Rien n'est créé si une autre opération ou une autre décision tient déjà cette ligne ;
- **un rangement dans une récurrence** : l'opération en sort avec son type d'avant, et n'y est plus remise.

Sous une décision annulée, une ligne dit **ce qui a suivi** : « Annulée le … », puis ce qu'est devenue la ligne de la banque (dans les opérations à vérifier, enregistrée sous un nom, supprimée, ou libre jusqu'au prochain relevé), avec **Voir l'opération**. Le détail en donne la chronologie.

### ⏪ D. Points de restauration
Avant chaque lot qu'il traite (relevé ou import), l'Auto-Pilote garde une copie des données du profil pendant **14 jours**.
- **Restaurer avant ce lot** (depuis un lot du journal) remet les données telles qu'elles étaient juste avant, en gardant les réglages et l'accès bancaire d'aujourd'hui.
- La restauration peut **rejouer** ensuite les lignes du lot avec la version actuelle, sans contacter la banque : un lot mal traité par une version précédente est refait proprement.
- Un point est pris avant chaque restauration : **Points de restauration** permet de revenir en arrière.

### ⚙️ E. Réglages & automatismes
Le bouton **Réglages & automatismes** (avec le nombre d'automatismes actifs, sur 12) ouvre :
- les **profils d'autonomie** : **Mode Équilibré** (5 automatismes : les opérations et les catégories, sans modification de structure), **Autonomie Totale** (les 12, y compris la création des récurrences et des enveloppes), ou **Personnalisé** ;
- les **12 automatismes** sous l'interrupteur, un par un et sous le même nom que dans les fenêtres **Auto-Pilote** des pages : opérations et relevés, catégories, récurrences (voir la page Récurrences), enveloppes ;
- **Toujours actif, même en veille** : le relevé des comptes en arrière-plan et les suggestions d'enveloppes, qui ne décident rien seuls ;
- le **seuil de tolérance & confiance** (Strict, Équilibré, Permissif), avec l'impact estimé et **Appliquer aux écritures existantes**.

---

## 💡 Astuces & Bonnes Pratiques

> [!TIP]
> Passez dans les opérations à vérifier une fois par semaine : chaque validation ou correction affine les règles de libellés, et l'Auto-Pilote se trompe de moins en moins.

> [!NOTE]
> Un relevé mal traité ? « Restaurer avant ce lot » avec le rejeu refait tout le lot proprement. Pour une seule décision, « Annuler » dans le journal suffit ; « Annuler » dans l'en-tête défait votre dernière action entière.
