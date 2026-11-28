# Cahier des charges : CampusEats

Pré-commande des repas de la cantine du BIT

*Projet Advanced Mobile Development · Sujet T1 · Version 1.0 · 26 novembre 2026*

## 1. Présentation du projet

### 1.1 Contexte

À la pause de midi, les élèves se rendent à la cantine, où les dames de la cantine servent les repas dans des plats. Chaque élève signe sur une feuille pour attester qu'il a pris son repas. Ce fonctionnement est lent et crée une très longue file d'attente.

Deux catégories d'élèves coexistent : les **boursiers**, qui ne paient pas la cantine, et les **non-boursiers**, qui paient un abonnement mensuel, réglé en espèces auprès de la cantine (hors application).

### 1.2 Problèmes à résoudre

- File d'attente longue et lente au moment du service.
- Aucune visibilité à l'avance sur le nombre de repas à préparer.
- Preuve de prise du repas par signature papier : fraude possible (signer pour un autre), pas de traçabilité fiable.
- Suivi des abonnements et de la liste des boursiers fait à la main.

### 1.3 Objectifs

- **O1** : supprimer la file en répartissant les retraits sur quatre créneaux de 15 minutes.
- **O2** : prouver la prise du repas par un QR code à usage unique, scanné par le personnel.
- **O3** : donner à la cantine le nombre de repas à préparer par plat et par créneau.
- **O4** : gérer proprement les boursiers et les abonnements mensuels.
- **O5** : livrer une API déployée, une application installable, un rapport et une soutenance conformes au Project Book.

### 1.4 Périmètre

**Inclus** : application mobile Android unique pour trois rôles (élève, personnel de cantine, administrateur), API REST, base MongoDB, notifications push.

**Exclus** : paiement dans l'application (mobile money, carte), gestion des stocks de cuisine, plusieurs repas par jour, plusieurs établissements, iOS, version web, autres langues que le français.

### 1.5 Écart avec la fiche T1 du Project Book

La fiche T1 parle de commander et payer à l'avance. Notre variante **supprime le paiement en ligne** et **ajoute la gestion des boursiers et des abonnements**. Toutes les fonctionnalités de base de la fiche (menu du jour, commande avec créneau à capacité, statuts, vue du personnel par créneau, historique, annulation avant une heure limite) sont conservées, ainsi que les trois règles serveur imposées. Cette variante doit être **validée par écrit par l'enseignant** avant le Milestone 1.

## 2. Acteurs

- **Élève** : boursier ou abonné. Consulte le menu, commande, présente son QR code.
- **Personnel de cantine** : scanne les QR codes, prépare les commandes, enregistre les abonnements.
- **Administrateur** : tout ce que fait le personnel, plus la gestion des menus, des créneaux, des boursiers, des comptes et des statistiques.
- **Système** : tâches automatiques (envoi des notifications, expiration des QR codes).

## 3. Règles métier

- **RM-01 Éligibilité** : un élève peut commander s'il est boursier validé, ou s'il a un abonnement actif à la date du repas.
- **RM-02 Un repas par jour** : un élève a au plus une commande (un plat) par date de repas.
- **RM-03 Retrait** : tous les retraits ont lieu entre 13h00 et 14h00, en quatre créneaux : 13:00-13:15, 13:15-13:30, 13:30-13:45, 13:45-14:00.
- **RM-04 Capacité** : chaque créneau a une capacité (50 par défaut, modifiable). Elle ne peut jamais être dépassée, y compris lors de commandes simultanées (opération atomique côté serveur).
- **RM-05 Heure limite** : commande et annulation sont possibles jusqu'à **10h00 le jour du repas**. L'heure fait foi côté serveur. On peut commander à l'avance pour tout jour dont le menu est publié.
- **RM-06 Portions** : chaque plat du menu a un nombre de portions. Il est décrémenté atomiquement à la commande et restitué à l'annulation.
- **RM-07 Statuts** : `received` → `preparing` → `ready` → `collected`, ou `cancelled`. Pas de retour en arrière. Seul le personnel ou l'administrateur passe à `preparing` ou `ready`. Le statut `collected` est posé uniquement par un scan valide du QR repas.
- **RM-08 QR repas** : généré à la commande, signé par le serveur, lié à une commande, un élève et une date. Valable uniquement le jour du repas, **à usage unique**. Résultats possibles du scan : valide, déjà utilisé, expiré, aucune commande, abonnement expiré.
- **RM-09 QR identité** : permanent, signé par le serveur, présent pour chaque élève. Il sert uniquement à retrouver l'élève (identité, classe, statut) pour enregistrer un abonnement.
- **RM-10 Abonnement** : exprimé en mois, enregistré en physique puis saisi par le personnel ou l'administrateur (1 à 10 mois). Les mois s'ajoutent : si l'abonnement est actif, la nouvelle fin = fin actuelle + n mois, sinon date du jour + n mois. Chaque enregistrement conserve qui l'a fait et quand. Un boursier ne peut pas être abonné. Une correction (administrateur seulement) exige un motif et reste historisée.
- **RM-11 Vérification boursier** : à l'inscription, nom, prénom et matricule sont comparés à la liste officielle après normalisation (minuscules, sans accents, espaces nettoyés). Résultats : `verified`, `not_found`, `ambiguous` (homonymes ou doublons).
- **RM-12 Cas limites** : `not_found` → l'élève est inscrit comme non boursier (l'administrateur peut corriger). `ambiguous` → compte `pending` jusqu'à validation par l'administrateur.
- **RM-13 Compte en attente** : un compte `pending` ne peut pas commander.
- **RM-14 Confidentialité** : un élève ne voit que ses propres commandes, son profil et son abonnement.
- **RM-15 Menu** : publié par l'administrateur pour une date, avec plats et portions. Pas de commande pour un jour sans menu publié.
- **RM-16 Annulation** : libère la place du créneau et la portion du plat.
- **RM-17 Non récupérée** : après la journée du repas, une commande non collectée et non annulée est affichée « Non récupérée » (calculé, pas de nouveau statut) et son QR n'est plus valide.
- **RM-18 Comptes** : le matricule est unique et sert d'identifiant. Mot de passe d'au moins 8 caractères. Les comptes personnel et administrateur sont créés uniquement par un administrateur. Le premier administrateur est créé par un script de seed.
- **RM-19 Audit** : les actions sensibles (enregistrement ou correction d'abonnement, validation de compte, import des boursiers, changement de capacité) sont journalisées (qui, quoi, quand).

## 4. Exigences fonctionnelles

Priorités : **M** = indispensable (core), **S** = souhaitable, **C** = si le temps le permet.

### 4.1 Comptes et authentification

- **EF-01 (M)** Inscription en 3 étapes : identité (nom, prénom, matricule, classe), statut boursier (oui/non), mot de passe.
- **EF-02 (M)** Vérification du statut boursier selon RM-11 et RM-12, avec dialogue « Boursier non reconnu ».
- **EF-03 (M)** Connexion par matricule et mot de passe ; jeton d'accès court et jeton de rafraîchissement rotatif.
- **EF-04 (M)** Déconnexion qui révoque la session.
- **EF-05 (M)** Écran « compte en attente » et validation par l'administrateur.
- **EF-06 (S)** Profil de l'élève avec statut, abonnement, historique d'abonnement.
- **EF-07 (C)** Changement de mot de passe.

### 4.2 Menu

- **EF-10 (M)** Afficher le menu du jour : plats, photo, description, portions restantes.
- **EF-11 (M)** Afficher les menus des jours suivants.
- **EF-12 (M)** Afficher l'éligibilité (boursier, abonnement actif jusqu'au…, abonnement expiré) et désactiver la commande avec la raison.
- **EF-13 (M)** Compte à rebours avant 10h00 basé sur l'heure du serveur.
- **EF-14 (M)** Dernier menu visible hors connexion (cache puis réseau).

### 4.3 Commande

- **EF-20 (M)** Commander un plat avec choix du créneau.
- **EF-21 (M)** Afficher les places restantes par créneau et marquer « Complet ».
- **EF-22 (M)** Annuler une commande avant 10h00, avec confirmation.
- **EF-23 (M)** Historique des commandes (à venir, passées).
- **EF-24 (M)** Afficher le QR repas du jour, y compris hors connexion.
- **EF-25 (M)** Suivre le statut de la commande.
- **EF-26 (S)** Actualisation automatique du statut quand l'écran est ouvert.

### 4.4 Notifications (fonctionnalité avancée choisie)

- **EF-30 (M)** Notification push « Votre repas est prêt » envoyée par le serveur quand le personnel passe la commande à `ready` ; un appui ouvre l'écran du QR (lien profond).
- **EF-31 (S)** Rappel push 7 jours avant la fin de l'abonnement.
- **EF-32 (S)** Liste des notifications dans l'application.

### 4.5 Personnel de cantine

- **EF-40 (M)** Scanner un QR repas et afficher l'un des 5 résultats (valide, déjà utilisé avec l'heure, expiré, aucune commande, abonnement expiré), lisible à distance.
- **EF-41 (M)** Liste des commandes d'un créneau, avec recherche par nom ou matricule.
- **EF-42 (M)** Passer une commande à « en préparation » puis « prête ».
- **EF-43 (S)** Marquer toutes les commandes d'un créneau comme prêtes.
- **EF-44 (M)** Synthèse du jour : portions à préparer par plat, compteur servis / total.
- **EF-45 (M)** Enregistrer un abonnement : scan du QR identité ou recherche par matricule, choix du nombre de mois, confirmation.

### 4.6 Administrateur

- **EF-50 (M)** Gérer les plats (créer, modifier, supprimer, photo).
- **EF-51 (M)** Planifier et publier les menus par jour, avec portions.
- **EF-52 (M)** Configurer les créneaux (capacité, actif) et l'heure limite.
- **EF-53 (M)** Gérer la liste des boursiers (ajout, suppression, recherche, import CSV avec compte rendu : ajoutés, doublons, erreurs par ligne).
- **EF-54 (M)** Traiter les comptes en attente (valider comme boursier ou refuser).
- **EF-55 (M)** Consulter les utilisateurs (filtres, recherche), voir et corriger un abonnement avec motif obligatoire.
- **EF-56 (M)** Créer les comptes du personnel.
- **EF-57 (M)** Accéder au scanner et à l'enregistrement d'abonnement (comme le personnel).
- **EF-58 (S)** Tableau de bord : repas du jour, boursiers contre abonnés, abonnements qui expirent bientôt.
- **EF-59 (S)** Statistiques par période : repas par jour, plats populaires, remplissage des créneaux.
- **EF-60 (C)** Export CSV, notation des plats par les élèves.

## 5. Droits par rôle

- **Élève** : lit les menus et créneaux ; crée et annule **ses** commandes ; lit **son** QR, son profil et son historique d'abonnement. Rien d'autre.
- **Personnel** : scanne ; lit les commandes d'un jour ; change les statuts (`preparing`, `ready`) ; cherche un élève (nom, classe, matricule, statut, jamais de secret) ; enregistre un abonnement.
- **Administrateur** : tout ce que fait le personnel, plus gestion des plats, menus, créneaux, boursiers, comptes, utilisateurs, corrections d'abonnement et statistiques.

Règles d'autorisation objet à tester pour chaque ressource :

- un élève B ne peut ni lire ni annuler la commande d'un élève A (réponse 404 ou 403) ;
- un élève ne peut appeler aucun point d'accès réservé au personnel ou à l'administrateur ;
- le personnel ne peut pas corriger un abonnement ni gérer les menus ;
- un élève ne peut voir l'abonnement ou le QR d'un autre.

## 6. Scénarios principaux

1. **Inscription d'un boursier reconnu** : saisie de l'identité, case boursier, vérification `verified`, accès direct à l'accueil.
2. **Inscription d'un non-boursier** : compte actif, menu visible, commande bloquée tant que l'abonnement n'est pas enregistré.
3. **Commande et retrait** : avant 10h, l'élève choisit plat et créneau, reçoit son QR ; à 13h15 il se présente, la cantine scanne, la commande passe à `collected`.
4. **Dernière place** : deux élèves valident en même temps la dernière place d'un créneau ; un seul réussit, l'autre reçoit « Créneau complet » et peut choisir un autre créneau.
5. **QR réutilisé** : un élève montre la capture d'écran du QR d'un camarade déjà servi ; le scan répond « Déjà utilisé » avec l'heure.
6. **Abonnement** : l'élève paie physiquement ; le personnel scanne son QR identité et saisit 2 mois ; l'élève voit « Abonnement actif jusqu'au… » et peut commander.
7. **Abonnement expiré** : l'accueil affiche un bandeau rouge, la commande est désactivée.
8. **Réseau coupé** : l'élève ouvre l'application hors connexion ; menu et QR du jour s'affichent depuis le cache.
9. **Repas prêt** : le personnel marque la commande prête ; l'élève reçoit la notification et son appui ouvre le QR.

## 7. Exigences non fonctionnelles

### 7.1 Sécurité

- Mots de passe hachés avec Argon2id ou bcrypt ; jeton d'accès de courte durée (15 min), jeton de rafraîchissement rotatif stocké haché, logout qui révoque.
- Autorisation **objet** et **par rôle** sur chaque ressource ; limitation de débit sur l'authentification ; `helmet` ; taille des corps de requête limitée ; HTTPS obligatoire.
- Chaque corps, paramètre de requête et de chemin est validé par un schéma (Zod) ; les champs inconnus sont supprimés.
- QR codes signés (HMAC avec un secret serveur) et vérifiés **uniquement par le serveur** ; l'application ne fait que les afficher ou les transmettre.
- Aucun secret dans le dépôt ni dans l'historique Git (`.env.example` seulement) ; pénalité de -5 points sinon.
- Données personnelles minimales : nom, prénom, matricule, classe, statut. Pas de données de santé ni de paiement.
- Les réponses d'erreur n'exposent ni pile d'appels ni détail interne ; mots de passe et jetons jamais journalisés.

### 7.2 Performance et réseau

- Dimensionnement : quelques centaines d'élèves ; pic de commandes attendu avant 10h.
- Pagination sur toutes les listes (taille max 50) ; index sur tous les champs filtrés ou triés.
- Connexions mobiles faibles : délai d'attente de 15 s, nouvelle tentative manuelle, cache local.

### 7.3 Utilisabilité et accessibilité

- Interface entièrement en français ; dates et nombres localisés.
- Zones tactiles d'au moins 48 px, contraste élevé, texte jusqu'à 130 %, résultat de scan lisible à environ un mètre.
- Chaque écran qui charge des données a quatre états distincts : chargement, vide, erreur avec « Réessayer », contenu.

### 7.4 Compatibilité

- Android uniquement (version minimale à fixer avec l'équipe, hypothèse : Android 8). Caméra nécessaire pour scanner. Test sur un vrai téléphone obligatoire.

### 7.5 Maintenabilité

- API en couches (routes, contrôleurs, services, modèles). Application en Clean Architecture par fonctionnalité, BLoC, injection de dépendances.
- Analyse statique propre, code formaté, intégration continue.

### 7.6 Temps

- Fuseau UTC+0. Le serveur fait foi pour l'heure limite et la validité des QR ; l'application ne se fie jamais à l'horloge du téléphone.

## 8. Contraintes techniques (issues du Project Book)

- **API** : Node.js 24+, Express 5, Mongoose, TypeScript vérifié en CI ; configuration par variables d'environnement validées au démarrage ; format d'erreur unique ; au moins trois ressources liées en plus des utilisateurs (ici : menus, plats, commandes, créneaux) ; pagination et filtre ; tests d'intégration incluant au moins un test d'autorisation par ressource ; documentation (tableau d'endpoints dans le README plus un fichier `requests.http`, une collection Postman/Bruno ou un fichier OpenAPI) ; déploiement HTTPS (MongoDB Atlas plus un hébergeur).
- **Application** : Flutter stable, `flutter_bloc`, repositories avec échec mappé une seule fois, `get_it`, `go_router` avec garde de navigation, jetons en stockage sécurisé avec rafraîchissement sans doublon, mise à jour optimiste avec retour arrière, transformer d'événements, cache puis réseau, validation de formulaires avec erreurs 422 affichées, `bloc_test`, `flutter analyze` propre, URL d'API via `--dart-define`, APK de release testé sur un vrai téléphone.
- **Équipe** : un dépôt unique (`api/`, `app/`, `docs/`), branches et pull requests relues par un autre membre, pas de push direct sur `main` après le Milestone 1, CI sur chaque pull request, tableau de tâches à jour, historique de commits montrant tous les membres sur toute la période.
- **Interdits** : remplacer l'API par Firebase ou Supabase (Firebase seulement pour les notifications push), autre gestion d'état que BLoC/Cubit, code que l'on ne sait pas expliquer.

## 9. Modèle de données (aperçu)

Le détail (champs, relations, embarqué ou référencé, index) est dans le design document. Collections prévues :

- `users` (rôle, statut du compte, identité, matricule, classe, éligibilité, hachage du mot de passe)
- `scholarships` (liste officielle des boursiers : nom, prénom, matricule, classe, clés normalisées)
- `dishes` (nom, description, photo)
- `menus` (une entrée par date : plats et portions, publication)
- `timeSlots` (configuration : libellé, heure, capacité, actif) et compteurs de places par date
- `orders` (élève, date, plat, créneau, statut, charge du QR, horodatages)
- `subscriptions` (historique : élève, mois ajoutés, nouvelle fin, auteur, motif de correction éventuel)
- `notifications`, `devices` (jetons FCM), `sessions` (jetons de rafraîchissement hachés), `auditLogs`

## 10. Écrans

- **Élève** : S01 splash et connexion, S02 inscription en 3 étapes, S03 compte en attente et dialogue boursier non reconnu, S04 accueil et menu, S05 choix du créneau et confirmation, S06 mon QR du jour, S07 mes commandes, S08 profil et abonnement (QR identité), S09 notifications.
- **Personnel** : S10 scanner, S11 résultats du scan, S12 commandes par créneau, S13 enregistrement d'un abonnement.
- **Administrateur** : S14 tableau de bord, S15 plats et menus, S16 créneaux, S17 boursiers et comptes en attente, S18 utilisateurs et abonnements, S19 statistiques.

## 11. Livrables et calendrier

Les semaines sont comptées depuis le lancement du projet ; l'enseignant annonce les dates exactes.

- **M0, semaine 1** : groupe, sujet T1, dépôt partagé avec l'enseignant, message d'inscription du sujet (annexe C du Project Book) et accord écrit sur la variante.
- **M1, fin semaine 2** : design document PDF de 6 à 10 pages (user stories, modèle de données, tableau d'endpoints, maquettes, diagrammes, plan).
- **M2, fin semaine 4 (squelette fonctionnel)** : inscription, connexion, refresh, logout de bout en bout ; garde de navigation ; menu du jour affiché avec ses états ; CI ; API déployée.
- **M3, fin semaine 6 (fonctionnalités complètes)** : toutes les fonctionnalités marquées (M) ; autorisations testées ; pagination ; recherche ; mise à jour optimiste ; transformer ; cache ; tests de blocs.
- **M4, fin semaine 7 (version candidate)** : notifications push de bout en bout ; APK de release v1.0.0 ; données de démonstration et comptes de test pour chaque rôle ; rapport de 10 à 15 pages ; diaporama ; vidéo de démonstration de 3 minutes ; gel du code.
- **Semaine 8 : soutenance** de 25 minutes (3 de mise en place, 7 de présentation, 7 de démonstration avec au moins deux rôles, 8 de questions individuelles).

Chaque jalon est marqué par un tag Git (`m1`, `m2`, …) et une note d'avancement ; un jalon manqué coûte 3 points.

## 12. Organisation de l'équipe

Rôles à attribuer (noms à compléter, un membre peut en cumuler plusieurs) : chef d'équipe, responsable API, responsable application, responsable qualité (CI, tests, builds), responsable produit et UX (parcours, états vides et d'erreur, accessibilité).

Les rôles partagent les responsabilités, pas la connaissance : **chaque membre écrit du code dans l'API et dans l'application** et doit pouvoir expliquer tout le projet en soutenance. La note finale de chacun est la note de groupe multipliée par un facteur individuel (0 à 1,1) basé sur les réponses en soutenance, l'historique Git, le paragraphe individuel du rapport et l'évaluation par les pairs.

Usage d'assistants IA : autorisé, mais chaque ligne doit être comprise, testée et modifiable en direct ; l'usage doit être mentionné dans le rapport.

## 13. Tests et critères d'acceptation

### 13.1 Stratégie

- **API** : tests d'intégration sur l'authentification, chaque ressource principale et au moins un test d'autorisation par ressource ; test de concurrence sur la capacité d'un créneau ; test du scan (valide, déjà utilisé, expiré, sans commande, abonnement expiré) ; tests des règles d'abonnement.
- **Application** : `bloc_test` pour chaque bloc ou cubit avec logique (cas de succès et d'échec, retour arrière optimiste, debounce, scan unique) ; test du rafraîchissement de jeton (3 réponses 401 simultanées donnent 1 seul appel de refresh).
- **CI** : à chaque pull request, vérification de types et tests de l'API, formatage, analyse et tests de l'application.
- Un test doit pouvoir échouer : on vérifie qu'il devient rouge quand le code testé est cassé.

### 13.2 Critères d'acceptation principaux

- **CA-1** Étant donné un créneau à 1 place restante, quand deux élèves valident en même temps, alors une commande est créée et l'autre reçoit une erreur `SLOT_FULL`.
- **CA-2** Étant donné qu'il est 10h01, quand un élève commande ou annule pour aujourd'hui, alors le serveur refuse avec `ORDER_CLOSED`.
- **CA-3** Étant donné un QR repas déjà scanné, quand il est scanné de nouveau, alors le résultat est « Déjà utilisé » avec l'heure du premier scan et le statut ne change pas.
- **CA-4** Étant donné un élève non boursier sans abonnement actif, quand il tente de commander, alors le serveur refuse avec `NOT_ELIGIBLE`.
- **CA-5** Étant donné un élève A et un élève B, quand B demande la commande de A, alors le serveur répond 404 ou 403.
- **CA-6** Étant donné un abonnement actif jusqu'au 31/12, quand on ajoute 2 mois, alors la nouvelle fin est le 28 ou 29/02 suivant (31/12 + 2 mois, fin de mois ajustée) et l'historique garde l'auteur et la date.
- **CA-7** Étant donné le téléphone hors connexion, quand l'élève ouvre l'application, alors le menu et le QR du jour déjà chargés s'affichent avec un bandeau « Hors ligne ».
- **CA-8** Étant donné que trois requêtes échouent en 401 en même temps, quand le jeton expire, alors un seul rafraîchissement est effectué et les trois requêtes sont rejouées.
- **CA-9** Étant donné qu'une commande passe à `ready`, quand le serveur envoie la notification, alors l'appui sur celle-ci ouvre l'écran « Mon QR ».

## 14. Risques

- **R1 Concurrence sur capacité et portions** : mise à jour atomique conditionnelle (`findOneAndUpdate` avec condition) et test de concurrence.
- **R2 Réseau faible à la cantine** : cache, délais d'attente raisonnables, recherche par matricule en secours du scan ; l'écriture hors ligne (outbox) est hors périmètre.
- **R3 Fraude au statut boursier** : liste officielle, cas ambigus en attente de validation, correction par l'administrateur.
- **R4 Partage ou capture du QR** : usage unique, nom et classe affichés au scan pour contrôle visuel.
- **R5 Retard de planning** : squelette fonctionnel d'abord, priorités M puis S puis C, déploiement tôt.
- **R6 Code généré non compris** : phases courtes, revues croisées, questions d'entraînement à la soutenance.
- **R7 Déploiement tardif (HTTPS, Atlas, hébergeur)** : déployer dès la semaine 3.
- **R8 Secret commis dans Git** : `.env` ignoré, scanner de secrets en CI, vérification avant M4.
- **R9 Données des élèves** : collecte minimale, accès par rôle, pas de données sensibles.
- **R10 Dépendance à Firebase pour le push** : l'application fonctionne entièrement sans ; configuration documentée dans `docs/firebase-setup.md`.

## 15. Points à valider

- Accord écrit de l'enseignant sur la variante sans paiement et avec boursiers et abonnements.
- Effectif réel de la cantine et capacité par défaut des créneaux (50 proposé).
- Format du matricule et format du fichier CSV des boursiers fourni par l'école (colonnes nom, prénom, matricule, classe).
- Définition de la durée d'un abonnement (mois calendaires proposés).
- Identité du premier administrateur et procédure de création des comptes du personnel.
- Étendue de ce que le personnel peut voir d'un élève.
- Version minimale d'Android à supporter.

## 16. Glossaire

- **Boursier** : élève dispensé de payer la cantine, inscrit sur la liste officielle de l'école.
- **Abonné** : élève non boursier ayant payé un abonnement mensuel en physique.
- **QR repas** : code journalier lié à une commande, à usage unique.
- **QR identité** : code permanent propre à l'élève, pour l'enregistrement d'abonnement.
- **Créneau** : plage de 15 minutes de retrait, avec capacité.
- **Heure limite** : 10h00 le jour du repas, au-delà de laquelle on ne commande ni n'annule.
- **Walking skeleton** : tranche fine de l'application qui traverse toutes les couches, déployée, avec CI.

## Annexe A : correspondance avec la grille de notation

- **Conception et implémentation de l'API (15)** : ressources liées, codes de statut, validation, format d'erreur unique, index (sections 3, 7, 8, 9).
- **Sécurité de l'API (15)** : hachage, jetons rotatifs, autorisation objet et par rôle, limitation de débit, QR signés, aucun secret dans Git (sections 5, 7.1).
- **Architecture de l'application (15)** : couches, structure par fonctionnalité, injection, contrats de repository, mappage des échecs, garde de navigation (section 8).
- **Gestion d'état (10)** : blocs, états modélisés, transformers, mise à jour optimiste, états chargement/vide/erreur (sections 4 et 7.3).
- **Tests et CI (10)** : tests d'intégration avec autorisation, tests de blocs, pipeline vert (section 13).
- **Produit et UX (10)** : fonctionnalités de base complètes, accessibilité, démarrage hors ligne (sections 4 et 7.3).
- **Fonctionnalité avancée (5)** : notifications push de bout en bout (section 4.4).
- **Documentation et rapport (10)** : design document, README exécutable en dix minutes, rapport final (section 11).
- **Soutenance (10)** : 25 minutes, tous les membres impliqués, démonstration avec au moins deux rôles (section 11).
- **Bonus possibles** : une seconde fonctionnalité avancée (par exemple l'écriture hors ligne du scan), tests de widgets ou de bout en bout, version web déployée.
