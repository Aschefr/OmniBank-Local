# 🏦 Documentation Page : Synchronisation Bancaire Directe (Woob & Coffre-Fort)

La **Synchronisation Bancaire Directe** (`static/js/views/bank_sync.js` et sous-modules associés) permet de relever automatiquement vos opérations et soldes bancaires sans dépendre d'agrégateurs cloud tiers (tels que Plaid, Budget Insight ou Salt Edge).

---

## 🎯 1. Souveraineté & Architecture Zéro Cloud

Contrairement aux applications financières en ligne traditionnelles qui conservent vos identifiants bancaires sur des serveurs distants :
- **Moteur 100% Local (Woob)** : Le dialogue avec votre banque s'exécute directement entre votre machine et l'API/portail de votre établissement bancaire via le projet open-source éprouvé **Woob** (*Web Outside of Browsers*).
- **Zéro Intermédiaire** : Aucun flux ne transite par les serveurs d'Amify Studio ou de prestataires externes.
- **Fonctionnement Hybride** : Vous restez toujours libre d'utiliser la synchronisation directe, l'importation de fichiers CSV/Excel, ou la saisie manuelle selon votre préférence pour chaque compte.

---

## 🔐 2. Le Coffre-Fort Chiffré Maître (Vault)

La sécurité de vos identifiants repose sur un coffre-fort local chiffré (`bank_sync_vault.js`) :

1. **Chiffrement AES-256 (Fernet) & PBKDF2** :
   - Vos identifiants bancaires sont chiffrés sur votre disque local avec une clé dérivée de votre **Mot de passe maître** à l'aide de l'algorithme PBKDF2 (480 000 itérations avec sel cryptographique).
2. **Déverrouillage en Mémoire Vive (RAM)** :
   - À l'ouverture de session, l'application vous invite à saisir votre mot de passe maître.
   - La clé de déchiffrement n'est conservée qu'en mémoire vive et s'efface automatiquement à la fermeture de l'application ou après une période d'inactivité.
   - Aucun mot de passe bancaire n'est jamais stocké en clair sur votre disque dur.
   - Le coffre reste ouvert pendant la durée choisie au déverrouillage : **30 jours au plus**.
   - Après **5 mots de passe maîtres incorrects**, il faut attendre **5 minutes**, puis **30 minutes** après 5 nouvelles erreurs, puis **24 heures** : comme pour le code PIN, deviner le mot de passe en ligne devient impossible en pratique.

---

## 🏛️ 3. Gestion des Connexions Bancaires

Accessible via **Comptes > Synchronisation Bancaire** ou depuis la configuration :

### A. Ajouter une Connexion
1. Cliquez sur **"+ Ajouter une banque"**.
2. Sélectionnez votre établissement parmi les dizaines de banques françaises et européennes supportées (BoursoBank, BNP Paribas, Crédit Agricole, Société Générale, La Banque Postale, CIC, Fortuneo, Revolut, etc.).
3. Saisissez votre identifiant et votre mot de passe d'accès bancaire.
4. L'application initie la connexion de test et procède au challenge de sécurité.

### B. Authentification Forte (2FA / SCA)
Lorsqu'un établissement requiert une validation de sécurité à deux facteurs :
- Une modale interactive dédiée s'affiche automatiquement dans OmniBank Local.
- L'application prend en charge la saisie de **code SMS / OTP** ainsi que la validation par notification sur l'**application mobile** de votre banque.

### C. Association des Comptes (Mapping)
Une fois la banque connectée, OmniBank liste les comptes que la banque présente (compte courant, livrets, crédits…) :
- Ceux qui ne sont pas encore dans OmniBank sont **cochés par défaut**, avec leur type détecté et leur solde actuel : décochez ceux que vous ne voulez pas, et un seul bouton **crée et associe** les autres. Un compte OmniBank du même nom est associé au lieu d'être recréé.
- Associez sinon chaque compte distant au compte OmniBank correspondant.
- Au premier relevé d'un compte créé depuis la banque, son solde de départ est fixé pour que le solde pointé égale celui de la banque.

### D. Depuis l'assistant de démarrage
Choisir « Synchroniser en ligne » dans l'assistant de démarrage guide jusqu'au bout : déverrouiller le coffre, connecter la banque, associer les comptes, puis lancer le premier relevé à la fermeture de l'assistant.

### E. Modules bancaires vérifiés
Les modules bancaires (woob) sont vérifiés avec leurs clés de signature avant installation, sur Docker comme sur Windows : un module dont la signature ne correspond pas, ou signé par une clé révoquée ou expirée, est refusé et la version déjà installée est gardée. Les modules se mettent à jour d'eux-mêmes.

---

## ⚡ 4. Relevés automatiques & manuels

- **Relevé automatique planifié** : toutes les 3, 5, 8, 12, 24, 36 ou 48 heures, tant que le coffre-fort est déverrouillé. Le bouton **Auto-Pilote** affiche le compte à rebours.
- **Relever en ligne** : relève tout de suite (Cockpit, Journal, Historique, fiche d'un compte, ou l'assistant IA). Le relevé remonte jusqu'à la dernière opération traitée de chaque compte, dans la limite de 75 jours : une longue absence ne laisse pas de trou. Un relevé manuel demande que **cet appareil** soit déverrouillé, même si le coffre est ouvert ailleurs.
- **Sans attendre l'IA** : les opérations arrivent d'abord avec vos règles et votre historique ; l'IA complète ensuite celles au libellé inconnu, sans écraser ce que vous avez modifié entre-temps. Le bouton dit où en est le relevé (banque et compte, puis analyse IA) et retrouve son avancement après un rechargement.
- **Notifications** : un relevé ne prévient que s'il y a quelque chose à faire (nouvelles opérations, opérations à rapprocher ou à vérifier, banque en échec, double authentification).
- **Plusieurs profils** : chaque profil garde sa propre session bancaire, même si deux profils ont un compte dans la même banque.

---

## 🛡️ 5. Sas d'Attente & Garde-Fou d'Intégrité (Integrity Guard)

Pour garantir une étanchéité comptable absolue, OmniBank Local applique un principe de précaution avant d'inscrire les opérations dans la base de données :

- **Déduplication Déterministe** : Chaque opération distante génère une empreinte unique (hash SHA-256) garantissant qu'aucune opération ne sera enregistrée en double, même lors de synchronisations rapprochées.
- **Sas d'Attente ("Pending Sync")** : Les opérations relevées sont d'abord placées dans un sas temporaire pour vérification.
- **Disjoncteur d'Écart de Solde** : Si une anomalie majeure est détectée (ex: variation subite de solde de plusieurs milliers d'euros non corrélée aux opérations), le système bloque temporairement l'application directe et demande confirmation à l'utilisateur.
- **File de Revue** : L'utilisateur peut prévisualiser les écritures prêtes à être inscrites et corriger une catégorie en direct avant la validation finale.

---

## 💡 Astuces & Bonnes Pratiques

> [!IMPORTANT]
> Ne perdez jamais votre mot de passe maître de coffre-fort : en vertu du chiffrement sans porte dérobée (*Zero-Knowledge*), personne (pas même les développeurs d'OmniBank) ne peut récupérer vos identifiants si vous l'oubliez. En cas de perte, il vous suffira de réinitialiser le coffre et de reconnecter vos comptes.

> [!TIP]
> Si vous activez conjointement l'**Auto-Pilote** et la **Synchronisation Directe**, vos nouvelles opérations bancaires seront relevées, catégorisées et rapprochées en tâche de fond de manière 100% autonome dès l'ouverture de l'application.
