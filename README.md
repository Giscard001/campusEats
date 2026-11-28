# CampusEats — Pré-commande des repas de la cantine (BIT)

**CampusEats** est une application mobile de pré-commande de repas pour la cantine universitaire du Burkina Institute of Technology (BIT), permettant aux étudiants boursiers ou abonnés de réserver leur plat sur un créneau horaire avant l'heure limite et de le retirer via un QR code sécurisé. L'application inclut également un espace guichet pour le personnel de cantine (scan QR, gestion des commandes et abonnements) et un espace d'administration (menus, plats, boursiers, statistiques).

---

## Équipe et rôles

| Membre | Rôle | Responsabilités principales |
|---|---|---|
| **BALIMA Hector Giscard** | **Team Lead & App Lead** | Coordination, architecture Flutter (Clean Architecture, BLoC, GoRouter, GetIt), intégration finale |
| **YAMEOGO Athanase** | **API Lead** | Conception de l'API REST (Express 5 / Mongoose / TypeScript), modèle de données, sécurité, tests d'intégration |
| **DAYAMBA Abigael** | **Quality Lead** | Pipeline CI, lints (`flutter analyze`, `tsc`), stratégie de tests (Vitest, `bloc_test`), builds release APK |
| **DORI Marie** | **Product / UX Lead** | Parcours utilisateurs, maquettes, états de chargement/vide/erreur, accessibilité |
| **ZABRE Elvine** | **Backend & Features Lead** | Gestion des créneaux/commandes atomiques, QR codes signés HMAC, notifications push FCM, documentation |

---

## Liens du projet

- **Dépôt GitHub** : https://github.com/Giscard001/campusEats
- **API déployée (HTTPS)** : `À compléter après déploiement (ex: https://campuseats-api.onrender.com)`
- **Release APK (`v1.0.0`)** : `À compléter après création de la release GitHub v1.0.0`
- **Vidéo de démo (max 3 min)** : `À compléter (lien ou docs/demo.mp4)`

---

## Lancer le projet localement (< 10 minutes)

### Prérequis
- **Node.js** 22+ (ou 24+) et **npm**
- **MongoDB** (local ou URI MongoDB Atlas)
- **Flutter SDK** (stable) et un téléphone Android (USB debugging) ou émulateur

### 1. Démarrer l'API (`api/`)

```bash
cd api
npm install
cp .env.example .env
```

Vérifier que MongoDB tourne (ex: `mongod --dbpath .mongo-data --bind_ip 127.0.0.1 --port 27017`), puis initialiser les données de démo :

```bash
npm run seed
npm run dev
```

L'API écoute par défaut sur `http://0.0.0.0:3000` (vérification : `curl http://127.0.0.1:3000/health`).

### 2. Lancer l'application Flutter (`app/`)

```bash
cd app
flutter pub get
```

- **Sur téléphone Android branché en USB** (recommandé) :
  ```bash
  adb reverse tcp:3000 tcp:3000
  flutter run --dart-define=API_BASE_URL=http://127.0.0.1:3000
  ```
- **Sur le même réseau Wi-Fi** : remplacer `127.0.0.1` par l'IP locale du PC (ex: `http://192.168.1.10:3000`).
- **Mode hors-ligne / démonstration mockée** (sans API) :
  ```bash
  flutter run --dart-define=USE_MOCKS=true
  ```

### 3. Lancer les vérifications et tests

```bash
# API (TypeScript + Vitest)
cd api && npm run typecheck && npm test

# App Flutter (Analyse statique + Tests)
cd app && flutter analyze && USE_MOCKS=true flutter test
```

---

## Comptes de test (créés par `npm run seed`)

Mot de passe commun à tous les comptes de démonstration : **`Campus2026!`**

| Rôle | Matricule | Détails |
|---|---|---|
| **Administrateur** | `ADM001` | Aminata Kaboré — gestion complète (plats, menus, boursiers, créneaux, comptes, stats) |
| **Personnel cantine** | `STF001` | Mariam Ouédraogo — scan QR, suivi des commandes, enregistrement des abonnements |
| **Étudiant boursier** | `STU001` | Ousmane Sawadogo (L3 Info) — éligible automatiquement via la liste des boursiers |
| **Étudiant abonné** | `STU010` | Issa Compaoré (L2 Électronique) — abonnement actif (1 mois) |

---

## Tableau des endpoints de l'API

| Méthode | Chemin | Rôle requis | Description |
|---|---|---|---|
| `GET` | `/health` | Public | État du serveur et `serverTime` |
| `POST` | `/auth/login` | Public | Connexion (`accessToken` + `refreshToken`) |
| `POST` | `/auth/register` | Public | Inscription étudiant + vérification sur la liste officielle des boursiers |
| `POST` | `/auth/refresh` | Public | Rotation du jeton de rafraîchissement |
| `POST` | `/auth/logout` | Authentifié | Révocation de la session active |
| `GET` | `/auth/me` | Authentifié | Profil de l'utilisateur connecté |
| `GET` | `/auth/identity-qr` | Authentifié | QR code d'identité signé HMAC (présentation au guichet) |
| `POST` | `/scholarships/check` | Public | Vérification d'éligibilité boursier lors de l'inscription |
| `GET` | `/dishes` | Authentifié | Catalogue des plats |
| `POST` / `PUT` / `DELETE` | `/dishes`, `/dishes/:id` | Admin | CRUD plats |
| `POST` | `/dishes/:id/photo` | Admin | Téléversement de la photo d'un plat (Multer) |
| `GET` | `/menus/:date` | Authentifié | Menu publié pour une date (`YYYY-MM-DD`) |
| `PUT` | `/menus/:date` | Admin | Planifier et publier le menu d'une date |
| `GET` | `/slots?date=...` | Authentifié | Créneaux horaires actifs et places restantes |
| `GET` / `PUT` | `/slots/config` | Admin | Configuration des créneaux et de l'heure limite |
| `POST` | `/orders` | Étudiant | Passer commande (contrôle atomique capacité + portions + QR HMAC) |
| `GET` | `/orders/today` | Étudiant | Commande active du jour |
| `GET` | `/orders/my` | Étudiant | Historique paginé des commandes |
| `DELETE` | `/orders/:id` | Étudiant (propriétaire) | Annuler une commande avant l'heure limite |
| `GET` | `/orders/summary` | Personnel / Admin | Synthèse des portions par plat et servis/total |
| `GET` | `/orders` | Personnel / Admin | Liste paginée/filtrée des commandes par date, créneau et recherche |
| `PATCH` | `/orders/:id/status` | Personnel / Admin | Changer le statut (`preparing` ou `ready`, déclenche notification FCM) |
| `POST` | `/orders/status-bulk` | Personnel / Admin | Marquer tout un créneau comme `ready` |
| `POST` | `/orders/scan` | Personnel / Admin | Vérifier un QR code de commande |
| `POST` | `/orders/:id/serve` | Personnel / Admin | Valider le retrait du repas (`collected`) |
| `GET` / `POST` / `DELETE` | `/scholarships` | Admin | Gestion de la liste des boursiers (+ `POST /scholarships/import` CSV) |
| `GET` / `POST` | `/accounts/pending`, `/accounts/:id/approve` | Admin | Validation/refus des comptes étudiants en attente |
| `GET` / `POST` | `/users`, `/users/staff` | Admin | Liste filtrée/paginée des utilisateurs et création de comptes personnel |
| `GET` | `/users/by-matricule/:matricule` | Personnel / Admin | Recherche d'un étudiant par matricule pour abonnement |
| `POST` | `/subscriptions` | Personnel / Admin | Enregistrer un abonnement mensuel (1 à 10 mois calendaires) |
| `POST` | `/subscriptions/correct` | Admin | Corriger un abonnement avec motif obligatoire (journalisé) |
| `GET` | `/subscriptions/my` | Authentifié | Historique d'abonnement de l'utilisateur |
| `GET` | `/stats` | Admin | Statistiques agrégées (repas/jour, plats populaires, taux de remplissage) |
| `POST` / `DELETE` | `/devices` | Authentifié | Enregistrement/suppression du jeton push FCM |

---

## Limitations connues

- **Notifications Push (FCM)** : le backend envoie les notifications via FCM HTTP v1 dès qu'un fichier de compte de service Firebase (`FIREBASE_SERVICE_ACCOUNT_PATH`) est configuré et que `google-services.json` est présent dans `app/android/app/`. Sans configuration Firebase, les commandes fonctionnent normalement mais aucune notification push distante n'est émise.
- **Paiement en ligne** : le règlement des abonnements se fait physiquement au guichet de la cantine puis est enregistré par le personnel (`POST /subscriptions`), sans passerelle Mobile Money intégrée dans cette version.
- **Stockage des images de plats** : les photos uploadées sont stockées localement sur le serveur dans `api/uploads/dishes/` (prévoir un stockage objet type S3/Cloudinary pour un hébergement éphémère en production).
