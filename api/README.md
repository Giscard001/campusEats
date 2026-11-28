# CampusEats API

API REST Node.js 24+ / Express 5 / Mongoose / TypeScript pour la pré-commande des repas de la cantine du BIT.

## Démarrage rapide (< 10 minutes)

1. Installer les dépendances :
   ```bash
   cd api
   npm install
   ```
2. Copier le fichier d'environnement et ajuster les secrets :
   ```bash
   cp .env.example .env
   ```
3. Vérifier que MongoDB est démarré (`MONGODB_URI` dans `.env`), puis lancer le seed initial :
   ```bash
   npm run seed
   ```
   Comptes de démonstration créés (mot de passe `Campus2026!`) :
   - Administrateur : `ADM001`
   - Personnel cantine : `STF001`
   - Élève boursier : `STU001`
   - Élève abonné : `STU010`
4. Démarrer le serveur en développement :
   ```bash
   npm run dev
   ```
5. Lancer les tests et la vérification TypeScript :
   ```bash
   npm run typecheck
   npm test
   ```

## Tableau des endpoints

| Méthode | Chemin | Rôle requis | Description |
|---|---|---|---|
| GET | `/health` | Public | État du serveur et `serverTime` |
| POST | `/auth/login` | Public | Connexion (`accessToken` + `refreshToken`) |
| POST | `/auth/register` | Public | Inscription élève + vérification boursier |
| POST | `/auth/refresh` | Public | Rotation du jeton de rafraîchissement |
| POST | `/auth/logout` | Authentifié | Révocation des sessions |
| GET | `/auth/me` | Authentifié | Profil de l'utilisateur connecté |
| POST | `/scholarships/check` | Public | Vérification rapide boursier (étape 2) |
| GET | `/dishes` | Authentifié | Catalogue des plats |
| POST/PUT/DELETE | `/dishes`, `/dishes/:id` | Admin | CRUD plats (+ `/dishes/:id/photo`) |
| GET | `/menus/:date` | Authentifié | Menu publié pour `YYYY-MM-DD` |
| PUT | `/menus/:date` | Admin | Planifier/publier un menu |
| GET | `/slots?date=...` | Authentifié | Créneaux actifs et places restantes |
| GET/PUT | `/slots/config` | Admin | Configuration des créneaux et heure limite |
| POST | `/orders` | Élève | Commander (atomique capacité + portions + QR HMAC) |
| GET | `/orders/today` | Élève | Commande active du jour |
| GET | `/orders/my` | Élève | Historique paginé des commandes |
| DELETE | `/orders/:id` | Élève (propriétaire) | Annuler avant l'heure limite |
| GET | `/orders/summary` | Personnel / Admin | Synthèse des portions par plat et servis/total |
| GET | `/orders` | Personnel / Admin | Commandes par date/créneau/recherche |
| PATCH | `/orders/:id/status` | Personnel / Admin | Passer à `preparing` ou `ready` |
| POST | `/orders/status-bulk` | Personnel / Admin | Marquer tout un créneau `ready` |
| POST | `/orders/scan` | Personnel / Admin | Vérifier un QR repas |
| POST | `/orders/:id/serve` | Personnel / Admin | Valider le retrait (`collected`) |
| GET/POST/DELETE | `/scholarships` | Admin | Gestion des boursiers (+ `/scholarships/import` CSV) |
| GET/POST | `/accounts/pending`, `/accounts/:id/approve` | Admin | Validation des comptes en attente |
| GET/POST | `/users`, `/users/staff` | Admin | Liste des utilisateurs et création personnel |
| GET | `/users/by-matricule/:matricule` | Personnel / Admin | Recherche élève pour abonnement |
| POST | `/subscriptions` | Personnel / Admin | Enregistrer un abonnement (1 à 10 mois) |
| POST | `/subscriptions/correct` | Admin | Corriger un abonnement avec motif |
| GET | `/subscriptions/my` | Authentifié | Historique d'abonnement |
| GET | `/stats` | Admin | Statistiques par période |
| POST/DELETE | `/devices` | Authentifié | Enregistrement/suppression jeton FCM |
