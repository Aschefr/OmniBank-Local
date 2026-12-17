# ⚙️ Documentation Page : Configuration & Licence

La page **Configuration** regroupe tous les réglages généraux d'OmniBank Local, la gestion de l'IA locale Ollama, les options avancées de l'interface, la gestion des utilisateurs du Mode Organisation, l'export/import de données et les sauvegardes automatiques.

---

## 📸 Illustration

![Page Configuration](../../../screenshots/11_configuration.png)
*Panneau de configuration globale d'OmniBank Local.*

---

## 🛠️ Composants, Boutons & Fonctionnalités Activables

### 🤖 1. Configuration Ollama (Assistant IA)

- **Interrupteur "Activer l'IA"** : Active ou désactive l'ensemble du module IA local (Chat et Suggestions de budget).
- **Champ "URL Ollama"** : Saisissez l'adresse de votre instance locale Ollama (par défaut `http://127.0.0.1:11434`).
- **Bouton "🔄 Tester & Récupérer Modèles"** : Interroge le serveur Ollama local, vérifie la connexion et rafraîchit la liste des modèles disponibles.
- **Liste déroulante "Modèle Sélectionné"** : Sélectionne le modèle LLM actif. **`gemma4:e4b`** est le modèle fortement recommandé et testé durant le développement.
- **Curseur "Température (Créativité)"** (de 0.0 à 1.0) : Ajuste le degré de liberté du modèle (0.1 à 0.3 recommandé pour la rigueur financière).
- **Taille du Contexte & Boutons Rapides (2K, 4K, 8K, 16K, 32K)** : Définit la mémoire de contexte (ex: 4096 tokens par défaut) pour l'analyse des opérations.
- **Modèles recommandés** : trois modèles (Minimum, Recommandé, Top qualité) avec la mémoire graphique, le temps de réponse et la taille du téléchargement. **Utiliser** choisit le modèle et règle sa température et son contexte ; **Télécharger** le récupère avec une barre de progression (voir la page « Assistant Chat IA »).
- **Réglages avancés** : dont « Laisser le modèle réfléchir avant de répondre au conseiller » (activé par défaut).
- **Carte « Le point du Cockpit »** (mode personnel) : le point s'affiche toujours, calculé sans IA ; l'interrupteur **Rédiger avec l'IA** ajoute un court paragraphe écrit par le modèle. IA désactivée, la carte explique que le point est calculé et n'offre pas l'interrupteur.
- **Carte « Bilans périodiques »** (mode Organisation) : bilan envoyé en notification, à la fréquence choisie (quotidien, hebdomadaire ou mensuel), construit sur les mêmes faits que le point ; écrit par l'IA si un modèle est réglé, calculé sinon. **⚡ Générer un bilan maintenant** l'envoie tout de suite.
- Si Ollama est éteint ou injoignable, la carte l'indique (« Impossible de joindre le serveur Ollama à cette adresse ») ; le reste de l'application fonctionne sans IA.

---

### ⚙️ 2. Fonctionnalités Optionnelles & Interface

- **Interrupteur "Activer la récurrence bi-mensuelle"** : Active la prise en charge des échéances et salaires versés deux fois par mois.
- **Interrupteur "Activer les documents joints"** : Ajoute la possibilité de joindre des fichiers (factures, reçus PDF ou images) sur chaque opération.
- **Interrupteur "Activer les bordereaux de chèques"** : Ajoute un champ dédié à la saisie du numéro de bordereau lors de la création d'un chèque.

---

### ⚙️ 3. Paramètres Généraux

- **Champ "Nombre de mois de récurrences à générer à l'avance"** (de 1 à 36 mois) : Définit l'horizon de la **projection automatique glissante** des échéances récurrentes (fixé par défaut à 12 mois).

---

### 👥 4. Mode Organisation & Clé de Licence

La carte **Mode Organisation et licence** de l'onglet Général regroupe l'interrupteur, l'état de la licence et les actions.

- **Interrupteur "Activer le mode Organisation (Association/CSE)"** : Débloque l'exercice comptable, le suivi d'audit et la gestion multi-utilisateur. Sans licence, il ouvre la fenêtre de saisie de la clé.
- **Obtention d'une Licence** : le Mode Organisation est momentanément hors de la vente, pour une durée indéterminée. Si vous disposez déjà d'une licence, saisissez votre clé.
- **Bouton "Saisir ma clé"** : Demande l'e-mail, la clé, et l'acceptation du contrat.
- **Bouton "Désactiver la licence"** : Coupe le mode Organisation sur ce profil après confirmation. Une clé d'ancien format désactivée ne peut plus être réactivée.
- **Sans licence valable** : L'application repasse en mode personnel, un message l'indique, et les données restent intactes et accessibles.
- **Panneau "Gestion des Utilisateurs" (`org_users`)** :
  - **Champ "Nom de l'utilisateur" + Bouton "+ Ajouter l'utilisateur"** : Ajoute des profils d'utilisateurs (ex: *Président*, *Trésorier*) pour tracer l'historique d'audit des modifications sur les postes partagés.

---

### 🖥️ 5. Mode Partagé (Multi-Session Windows)

- Permet de configurer l'emplacement du fichier SQLite `sesterix.db` sur un répertoire partagé local pour permettre l'accès successif par différentes sessions d'un même ordinateur.

---

### 📁 6. Gestion des Données & Outils de Maintenance

- **Bouton "📥 Exporter les données (CSV)"** : Exporte la totalité des transactions dans un fichier CSV standard.
- **Bouton "📤 Import CSV vers DB"** : Permet l'injection directe d'un fichier CSV brut dans la base SQLite.
- **Bouton "💾 Télécharger Sauvegarde Complète (ZIP)"** : Génère une archive ZIP sécurisée contenant la base de données SQLite et la configuration.
- **Bouton "📂 Restaurer Sauvegarde (ZIP)"** : Restaure l'intégralité de vos comptes et données à partir d'un fichier ZIP de sauvegarde.
- **Bouton "🧙 Relancer l'assistant d'initialisation"** : Ouvre à nouveau l'assistant de démarrage (Setup Wizard) sans effacer vos données actuelles.
- **Bouton "🔧 Corriger les incohérences de types"** : Outil de maintenance corrigeant les catégories dont le type est incompatible.
- **Bouton "🧹 Nettoyer les récurrences orphelines"** : Supprime les reliquats d'échéances prévisionnelles dont le modèle parent a été retiré.
- **Bouton "🔄 Convertir les opérations à 0€ en sautées"** : Convertit automatiquement les transactions à montant nul en statut ignoré.
- **Bouton "⚠️ Vider la base de données" (Bouton Rouge)** : Action critique permettant de réinitialiser complètement la base SQLite après confirmation.

---

### 💾 7. Sauvegardes Automatiques (Auto-Backup)

- **Interrupteur "Activer les sauvegardes automatiques"** : Active le moteur de sauvegarde périodique en arrière-plan.
- **Sélecteur "Fréquence des sauvegardes"** : Quotidienne, Hebdomadaire ou Mensuelle.
- **Sélecteur "Nombre maximal de sauvegardes conservées"** (3, 5, 10 ou 20) : Définit la politique de rotation des archives.
- **Bouton "▶️ Déclencher une sauvegarde automatique"** : Crée immédiatement un instantané de sauvegarde dans le sous-dossier `data/backups/`.

---

### 🤖 8. Paramètres de l'Auto-Pilote

- **Mode de Fonctionnement** : Basculer entre le **Mode Veille** (simple suggestion d'actions et de catégorisation) et le **Mode Actif** (validation et enregistrement autonome des écritures comptables certaines).
- **Plafond Montant Maximum par Action Autonome** : Définit la limite financière au-delà de laquelle toute transaction est obligatoirement orientée vers la File de Revue.
- **Seuil de Confiance de Rapprochement** : Détermine le degré de certitude exigé (ex: 85%) pour rapprocher automatiquement une opération bancaire.
- **Période de Lissage Budgétaire (EMA)** : Calibre l'inertie du lissage exponentiel (3 à 6 mois) appliqué lors des suggestions de recalibrage de budgets.

---

### 🔐 9. Coffre-Fort & Synchronisation Bancaire

- **Gestion du Mot de Passe Maître** : Définition ou modification du mot de passe protégeant les identifiants chiffrés en local (AES-256).
- **Délai de Verrouillage en RAM** : Durée d'inactivité avant la purge automatique de la clé en mémoire vive.
- **Fréquence du Relevé d'Arrière-Plan** : Intervalle de mise à jour des comptes connectés (12h, 24h, 48h ou manuel).

---

### 💼 10. Profils Maîtres & Espaces Indépendants

- **Création d'un Nouveau Profil** : Permet d'isoler totalement différentes comptabilités sur la même machine (ex: *Personnel*, *Activité Freelance*, *Association sportive*).
- **Sélecteur Actif** : Basculez d'un profil à un autre en 1 clic sans avoir à redémarrer l'application.
- **Code PIN facultatif** : Protège réellement l'accès aux données du profil (appliqué par le serveur), avec code de récupération et sauvegardes chiffrées. Voir [Sécurité PIN & Sauvegardes](16_SECURITE_PIN_ET_SAUVEGARDES.md).

---

### 🔔 11. Notifications Système (Téléphone & Navigateur)

Activables dans **Paramètres > Général**, par type : relevé terminé, validation demandée sur l'application bancaire, échec de relevé, alerte budgétaire, bilan. Le texte affiché est toujours fixe et générique (par exemple « Nouveau relevé bancaire disponible. ») : jamais de solde, de montant ni de nom de compte. Un appui ouvre la cloche de l'application, après déverrouillage du code PIN s'il y en a un.

- **Applications mobiles (Android, iOS)** : l'application interroge elle-même le serveur en arrière-plan et affiche une notification locale. Aucun service tiers n'intervient. Le téléphone doit pouvoir joindre le serveur (réseau local, VPN ou tunnel). Sur Android, la vérification a lieu environ toutes les 15 minutes ; sur iOS, c'est le système qui décide du moment, de façon irrégulière.
- **Jeton de l'appareil** : le téléphone reçoit un jeton qui ne sert qu'à compter les nouvelles notifications et ne prolonge pas la session PIN. Il est révoqué quand le code PIN change ou est supprimé, quand on désactive les notifications ou qu'on utilise « Oublier ce serveur », et il expire après 30 jours sans utilisation.
- **Navigateur en HTTPS (Web Push)** : le serveur chiffre la notification et l'envoie via le service de notification du navigateur (Google pour Chrome et Edge, Mozilla pour Firefox, Apple pour Safari). Ce service ne peut pas lire le contenu, mais il voit passer le message. Sur iPhone, il faut d'abord ajouter le site à l'écran d'accueil.
- **Application Windows** : pas de notification système pour l'instant.

### 🛡️ 12. Serveur derrière Cloudflare Access

Pour joindre le serveur depuis l'extérieur sans l'ouvrir à tout Internet, on peut le placer derrière un tunnel Cloudflare protégé par Cloudflare Access. Les applications mobiles s'y connectent avec un **jeton de service** (Service Token).

- **Dans l'application** : fenêtre de connexion au serveur, section « Accès protégé (Cloudflare Access) », coller l'identifiant et le secret du jeton. Ils ne sont envoyés qu'au serveur pour lequel ils ont été saisis, et seulement en HTTPS. Les notifications en arrière-plan les utilisent aussi.
- **Côté Cloudflare** : une application Access de type « Self-hosted » sur l'adresse du serveur, avec une règle « Service Auth » qui autorise ce jeton. Dans les réglages avancés de l'application (CORS), activer **« Bypass OPTIONS requests to origin »** : sans cette option, l'application mobile ne peut pas se connecter, car le téléphone envoie avant chaque appel une requête de vérification qui ne peut pas porter le jeton. Ces requêtes de vérification ne donnent accès à aucune donnée.
- **Côté serveur** : ajouter l'adresse publique à la variable d'environnement `SESTERIX_ALLOWED_HOSTS` (par exemple `SESTERIX_ALLOWED_HOSTS=sesterix.example.com`). Sinon le serveur refuse les requêtes qui arrivent sous ce nom (protection contre le rebinding DNS). Les installations d'avant le changement de nom peuvent garder l'ancienne variable `OMNIBANK_ALLOWED_HOSTS`.
- **Navigateur** : on peut ajouter sur la même application une règle « Allow » avec son adresse (connexion par Google ou par code envoyé par e-mail). L'appli web n'a rien à saisir : Cloudflare demande la connexion à l'ouverture. Quand la session Access expire, la page se recharge d'elle-même et repasse par la connexion.
- **Limite** : sur mobile, le téléchargement d'une sauvegarde et l'export CSV s'ouvrent dans le navigateur du téléphone, qui n'a pas le jeton : ils ne fonctionnent pas derrière Cloudflare Access.
