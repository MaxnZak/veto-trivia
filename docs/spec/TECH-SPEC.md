# The Vet Rounds — Spécification technique

> **BROUILLON — rien n'est arrêté.** Ce document fixe ce qui est déjà décidé et rassemble le reste en propositions. Chaque point encore ouvert est marqué `[Qn]` et listé en §12. Ne rien implémenter à partir d'une section marquée « proposition » sans validation.

| | |
|---|---|
| **Statut** | Brouillon v0 |
| **Spec fonctionnelle de référence** | [`SPEC.md`](SPEC.md) |
| **Principe directeur** | Refonte de zéro : aucun fichier de l'application actuelle n'est repris, sauf le contenu (cartes, traductions, images, glossaire) via [`data/`](data/) |

---

## 1. Décisions déjà prises

| Sujet | Décision |
|---|---|
| Backend | **Effect v4** (`effect` 4.1.x, stable) |
| Frontend | **React + Vite**, sans framework serveur (pas de Next, Astro ni TanStack Start) |
| Données côté front | **TanStack Query** |
| Interface | **Tailwind v4 + shadcn/ui** |
| SQL côté serveur | **Effect** (`effect/sql` + `@effect/sql-pg`) |
| Auth et base | **Supabase** : Supabase Auth (Google) et Postgres hébergé par Supabase |
| Hébergement | **VPS netcup** (Allemagne) : Supabase auto-hébergé (Postgres + Auth), API et front derrière Caddy, sur vetotrivia.lol (§11) |
| Migrations | **Supabase CLI** (`supabase/migrations`) ; Effect ne fait que les requêtes |
| Langue du code | **Anglais** (noms, commentaires, messages de commit) |
| Langues | **Anglais** langue principale et source (interface et cartes), **français** important, **espagnol** secondaire. Les trois sont livrés en V1 |
| Suivi des tâches et CI | **GitHub** (issues, Actions) |
| Scripts du monorepo | **pnpm workspaces seul** ; Turborepo seulement si les builds deviennent lents |
| TypeScript | **6.0** : la 7 est sortie, mais `typescript-eslint` ne la supporte pas encore (< 6.1). À revoir quand ce sera le cas |
| Tests | **Vitest 5**, un projet par paquet ; chaque test cite l'identifiant de l'exigence |
| Gestionnaire de paquets et runtime | **pnpm + Node** |
| Connexion | Google uniquement (spec D7), via Supabase Auth |
| Mode local | Abandonné (spec D3) : application hébergée, installable (PWA) |

## 2. Objectif « AI-friendly »

Max fera évoluer le produit uniquement avec une IA. Chaque choix ci-dessous est jugé sur ce critère, en plus des critères habituels.

| Règle | Comment elle se traduit |
|---|---|
| **Un seul chemin par problème** | Une seule façon d'appeler l'API, d'écrire une requête SQL, de traduire un texte, de styler un composant. Les alternatives sont interdites par lint, pas seulement déconseillées. |
| **Frontières explicites** | Le code est découpé en paquets à responsabilité unique. Une règle de dépendances (`dependency-cruiser` ou équivalent) refuse les imports interdits, par exemple `web` → `server`. |
| **Le type comme garde-fou** | TypeScript strict partout. Le contrat d'API et les données sont définis une seule fois en Effect Schema : toute incohérence casse la compilation. |
| **Une seule commande de vérification** | `pnpm check` lance typage, lint, règles de dépendances et tests. Une IA sait si elle a fini quand cette commande passe. |
| **Les tests parlent la langue de la spec** | Chaque test porte l'identifiant de l'exigence qu'il couvre (`JEU-23`, `CPD-31`…). « Fais passer JEU-23 » devient une instruction précise. |
| **Documentation au plus près du code** | Un `AGENTS.md` à la racine et un par paquet : rôle, conventions, commandes, interdits. Le `CLAUDE.md` racine pointe vers eux. |
| **Pas de magie** | Pas de génération de code cachée, pas d'injection implicite côté front, pas de décorateurs. Ce qui s'exécute se lit dans le fichier. |

## 3. Architecture d'ensemble

```mermaid
flowchart LR
  subgraph Navigateur["Navigateur (PWA)"]
    W[web : React] --> E[engine : règles du jeu]
    W --> J[judge : notation orale]
    W --> C[client API typé]
    W --> IDB[(IndexedDB : partie, banque, file d'envoi)]
  end
  W --> SA[supabase-js : connexion uniquement]
  SA --> AUTH[Supabase Auth + Google]
  C -->|HTTPS + jeton Supabase| S[server : Effect v4, VPS]
  S --> PG[(Postgres Supabase)]
  S -.->|vérifie le jeton via JWKS| AUTH
```

**Point structurant :** le jeu doit fonctionner sans réseau (SPEC §8.3). Les règles du jeu, la notation orale et la génération des fiches **tournent donc dans le navigateur**. **Supabase n'est utilisé par le front que pour se connecter** : toutes les données passent par le serveur Effect (§5.4). Le serveur fournit la banque, les comptes, la synchronisation, l'espace admin et les statistiques ; il ne pilote jamais une partie.

## 4. Organisation du dépôt (proposition)

```
apps/
  web/            React + Vite : écrans, PWA, i18n, impression
  server/         Effect v4 : HTTP, auth, base, tâches
packages/
  domain/         Effect Schema : Card, Session, Record, Practice… (aucune dépendance runtime hors effect/schema)
  api/            Contrat HttpApi partagé (groupes, endpoints, erreurs)
  engine/         Règles du jeu : fonctions pures, machine à états, simulateur
  judge/          Notation des réponses orales et cartes à options
  cpd/            Construction d'une fiche et brouillon de réflexion (fonctions pures)
  content/        Import de la banque depuis docs/spec/data, outils de contrôle
  config/         tsconfig, eslint, règles de dépendances partagées
```

| Paquet | Peut dépendre de | Ne doit jamais dépendre de |
|---|---|---|
| `domain` | `effect` | tout le reste |
| `engine`, `judge`, `cpd` | `domain` | `web`, `server`, `api`, le DOM, le réseau |
| `api` | `domain` | `web`, `server` |
| `server` | `domain`, `api`, `cpd`, `judge` (test oral admin) | `web` |
| `web` | `domain`, `api`, `engine`, `judge`, `cpd` | `server` |

`engine`, `judge` et `cpd` restent sans DOM ni réseau : ils se testent seuls, et le simulateur de durée (SPEC §4.3) les réutilise tels quels.

## 5. Backend (Effect v4)

### 5.1 Briques

| Besoin | Module | Remarque |
|---|---|---|
| Contrat et serveur HTTP | `effect/http-api` (`HttpApi`, `HttpApiBuilder`, `HttpApiSecurity`) | Le même contrat sert au client du front (§6.3). OpenAPI généré pour la doc. |
| Serveur Node | `@effect/platform-node` | |
| SQL | `effect/sql` + `@effect/sql-pg` | Requêtes SQL écrites à la main, résultats décodés par Schema |
| Migrations | Supabase CLI | Fichiers SQL dans `supabase/migrations`, appliqués par la CLI ; pas de `Migrator` Effect |
| Données | `effect/schema` | Source unique des types, partagée via `domain` |
| Jetons Supabase | `effect/jose` (`Jwks`, `Jwt`) | Vérification du jeton d'accès Supabase sur chaque requête, clés publiques du projet |
| Configuration | `Config` | Lu une fois au démarrage, échec immédiat si une variable manque |
| Tests | `@effect/vitest`, `HttpApiTest` | |
| Observabilité | `@effect/opentelemetry` | Facultatif en V1 `[Q8]` |

### 5.2 Structure interne du serveur (proposition)

Une couche par domaine métier, chacune avec la même forme, pour qu'une IA trouve tout au même endroit :

```
apps/server/src/
  main.ts                 assemblage des Layers et lancement
  config.ts
  db/                     client, migrations, helper de transaction par clinique
  features/
    auth/                 vérification du jeton Supabase, profil, invitations
    bank/                 lecture publique de la banque et de la démo
    sessions/             synchronisation des sessions et fiches
    admin-cards/          inventaire, édition, versions, traductions
    reports/              inbox des signalements
    stats/                calibrage des cartes
  http/                   implémentation des groupes HttpApi, un fichier par feature
```

Chaque feature contient : `Repo` (SQL uniquement), `Service` (règles), `Http` (branchement au contrat), `*.test.ts`.

### 5.3 Cloisonnement (reprise de SPEC CPT-20 à CPT-24)

- **Row level security** sur toutes les tables de clinique. Chaque requête de clinique passe par un seul helper qui ouvre une transaction, fixe la clinique courante et bascule sur un rôle sans privilège. Aucune requête de clinique en dehors de ce helper (vérifié par lint ou par revue de `db/`).
- **Rôle applicatif sans `BYPASSRLS`.** Le serveur ne se connecte ni en `postgres` ni en `service_role` de Supabase : tous deux contournent la RLS. Il utilise un rôle dédié. Le piège du premier déploiement est couvert par un test d'intégration à deux cliniques, lancé en CI.
- **Immuabilité des fiches** par trigger, horodatage de confirmation inclus.

### 5.4 Supabase (proposition)

| Sujet | Règle |
|---|---|
| **Périmètre** | Supabase Auth (fournisseur Google seul, e-mail désactivé) et la base Postgres. Pas de requêtes de données depuis le front avec `supabase-js` (PostgREST, Realtime) : interdit par lint, pour garder un seul chemin vers les données. |
| **Connexion** | Le front lance la connexion Google avec le client d’authentification de Supabase (`@supabase/auth-js`, flux PKCE), qui garde et rafraîchit la session dans le navigateur. |
| **Appels à l'API** | Le front joint le jeton d'accès Supabase (`Authorization: Bearer`). Le serveur le vérifie avec les clés publiques du projet (JWKS), puis charge le profil et la clinique. |
| **Identité** | `auth.users` appartient à Supabase. Nos données (profil, clinique, rôle) vivent dans `public` et référencent `auth.users(id)`. |
| **Administrateurs** | Table `admins` côté `public`, modifiable seulement en SQL par l'exploitant (SPEC CPT-13). Jamais dans les métadonnées modifiables par l'utilisateur. |
| **Hors ligne** | Un jeton expiré n'interrompt pas une partie : la file d'envoi attend la reconnexion et le rafraîchissement (SPEC CPT-08). |
| **Connexion à la base** | Le pooler de Supabase en mode transaction ne garde pas les requêtes préparées : les deux modes (transaction et session) seront testés avec `@effect/sql-pg` avant de choisir `[Q13]`. |
| **Développement local** | `supabase start` fournit une pile locale complète (Postgres, Auth) pour les tests d'intégration. |
| **Fichiers** | Images des cartes dans la base (table `card_images`, toujours en PNG), servies par l'API sur `/api/images/:name` et gardées hors ligne par le service worker (SPEC ADM-20). Choix fait à la place de Supabase Storage : neuf images, sauvegardées avec la banque, sans clé de service de plus `[Q14]` |
| **Région et RGPD** | Supabase auto-hébergé sur le VPS netcup en Allemagne ; contrat de sous-traitance avec netcup (SPEC CPT-40). |

## 6. Frontend (React + Vite)

### 6.1 Briques (proposition)

| Besoin | Choix | Pourquoi |
|---|---|---|
| UI | React 19 | Le plus présent dans les données d'entraînement des IA |
| Build | Vite 8 | |
| Routage | TanStack Router (mode SPA, routes fichiers) | Routes et paramètres typés, arborescence lisible |
| Données serveur | TanStack Query | Cache, reprise, mode hors ligne |
| Style | Tailwind v4 | Doop exporte les tokens du design choisi au format Tailwind v4 |
| Composants | shadcn/ui (Radix) | Composants copiés dans `web/src/components/ui`, donc modifiables et lisibles par une IA ; thème piloté par les variables CSS issues des tokens Doop. Très répandu dans le code généré par IA. |
| Auth | `@supabase/auth-js` (le client de connexion seul), connexion uniquement | §5.4 |
| PWA | `vite-plugin-pwa` | Application chargeable hors ligne (SPEC CPT-35) |
| Stockage local | IndexedDB (petite surcouche, ex. `idb`) | Partie en cours, banque, file d'envoi |
| i18n | `[Q6]` | Anglais langue de référence, français puis espagnol ; clés typées ; une chaîne absente retombe sur l'anglais (SPEC TRV-03) |
| Formulaires admin | react-hook-form + `standardSchemaResolver`, validé par Effect Schema (`Schema.toStandardSchemaV1`) | Les mêmes schémas que le serveur, sans Zod ; s'intègre aux champs shadcn `[Q7]` |
| Voix | Web Speech API, encapsulée dans un seul module | |

### 6.2 Effect côté front : périmètre retenu (proposition)

Effect n'est **pas** utilisé pour écrire l'interface. Il est présent à deux endroits seulement :

1. **Les types et la validation** : `domain` (Effect Schema) est importé tel quel par le front.
2. **Le client HTTP** : dérivé du contrat `api` avec `HttpApiClient`, puis enveloppé dans un module `web/src/api/` qui expose des fonctions renvoyant des promesses. Le reste du front ne voit que ces fonctions, via TanStack Query.

Ce qui est exclu côté front : les `Layer`, les fibres, `effect-atom`, et tout `Effect.gen` dans un composant. Un développeur ou une IA écrit du React standard. Décision : TanStack Query pour toutes les données serveur.

### 6.3 État du jeu

- L'état d'une partie est un objet décrit en Schema dans `domain` et modifié uniquement par des fonctions de `engine` (`roll`, `judge`, `steal`…). Le front ne modifie jamais l'état à la main.
- Après chaque action, l'état est enregistré dans IndexedDB : un rechargement reprend la partie (SPEC JEU-94).
- Les minuteurs, l'audio et le micro restent dans le front ; `engine` reste synchrone et déterministe (hasard injecté, pour les tests et le simulateur).

## 7. Modèle de données (proposition)

| Table | Contenu | Cloisonnée |
|---|---|---|
| `auth.users` | Géré par Supabase Auth | — |
| `admins` | Identifiants des comptes administrateurs | Non |
| `practices` | Nom, pays, fuseau horaire IANA (déduit du pays, modifiable) : les dates et heures des exports sont lues dessus | Oui |
| `memberships` | Utilisateur (`auth.users.id`), clinique, rôle `owner` / `member`, clé personne | Oui |
| `invitations` | Clinique, jeton haché, expiration, révocation | Oui |
| `cards` | Identifiant stable, banque (`full` / `demo`), discipline, difficulté, type, statut, version courante | Non |
| `card_versions` | Contenu complet par langue, options, bonne réponse, auteur, date | Non |
| `card_translations_status` | Statut par langue (`reviewed`, `machine`, `stale`) | Non |
| `card_reports` | Carte, version, langue, motif, commentaire, auteur, clinique, statut | Non (lisible par les admins seulement) |
| `card_stats` | Compteurs agrégés par carte et version, sans personne ni clinique | Non |
| `game_sessions` | Identifiant client, clinique, horaires, challenge, mise à jour | Oui |
| `records` | Fiche complète d'un participant (tous les blocs de SPEC §7.4), réflexion, date d'édition | Oui |

Points d'attention :
- **Fiches complètes en base** : couverture, objectifs, erreurs et historique sont stockés (correctif de SPEC B1). Les blocs figés peuvent être stockés en `jsonb` validé par Schema.
- **Versions de carte** : une fiche référence la version jouée, et copie en plus le texte affiché (SPEC CPD-02).
- **Stats par version** (SPEC ADM-27).

## 8. Contrat d'API (proposition)

| Groupe | Endpoints principaux | Accès |
|---|---|---|
| `me` | `GET /me` (profil, clinique, rôle) ; la connexion et la déconnexion passent par Supabase côté front | Connecté |
| `onboarding` | `POST /practices` (création à la première connexion), `GET /invitations/:token`, `POST /invitations/:token/accept` | Connecté |
| `members` | `POST /invitations`, `DELETE /invitations/:id`, `GET /members`, `DELETE /members/:id` | Propriétaire |
| `bank` | `GET /bank` (complète), `GET /bank/demo`, avec `?version=` : les cartes ne reviennent que si la version a changé | Connecté / public |
| `sync` | `POST /sync` : sessions et fiches en lot, idempotent par identifiant, avec le `since` de la synchronisation précédente ; réponse : sessions modifiées depuis (toutes sans `since`) et nouveau `cursor` | Connecté |
| `records` | `GET /records`, `PATCH /records/:id/reflection`, exports CSV et JSON | Membre (les siennes) / propriétaire (toutes) |
| `reports` | `POST /reports` | Connecté |
| `stats` | `POST /stats` (compteurs en lot, sans identité) | Connecté hors admins |
| `admin` | Cartes (liste, filtre, création, édition, retrait, versions, restauration), traductions, inbox, statistiques, export | Administrateur |

Erreurs : un petit ensemble d'erreurs Schema partagées (`Unauthorized`, `Forbidden`, `NotFound`, `Conflict`, `ValidationError`), jamais de message technique renvoyé au client.

## 9. Hors ligne et synchronisation (proposition)

| Élément | Règle |
|---|---|
| Application | Précachée par le service worker après la première visite |
| Banque | Mise en cache dans IndexedDB avec sa version ; redemandée à chaque ouverture, renvoyée seulement si elle a changé ; au-delà de 4 s sans réponse, la copie de l'appareil sert |
| Partie en cours | Enregistrée après chaque action, jamais envoyée au serveur |
| Fiches, signalements, statistiques | Placés dans une **file d'envoi** locale, envoyés dès que possible, chacun avec un identifiant pour rendre l'envoi idempotent |
| Fusion des fiches | Une fiche est immuable sauf sa réflexion ; la réflexion la plus récente gagne en comparant les dates d'édition (correctif de SPEC B11) |
| État visible | Indicateur « n éléments en attente d'envoi » (SPEC CPD-59) |
| Ordinateur partagé | File d'envoi et cache marqués avec la clinique ; purge avant tout envoi si une autre clinique se connecte (SPEC CPT-33) |

## 10. Qualité et outillage (proposition)

| Outil | Rôle |
|---|---|
| TypeScript strict + `@effect/language-service` | Diagnostics Effect dans l'éditeur et en CI |
| ESLint + règles de dépendances | Interdits de §2 et §4 |
| Vitest / `@effect/vitest` | Tests unitaires et d'intégration, nommés par identifiant de spec |
| Postgres de test (conteneur) | Tests de RLS, immuabilité, synchronisation |
| Playwright | Parcours critiques : partie complète, steal, fiches, hors ligne |
| Simulateur | Durée des challenges, relancé en CI pour détecter une dérive |
| Contrat de notation orale | Les mesures de SPEC §5.5 deviennent des tests de non-régression |

## 11. Déploiement

Décision (12 novembre 2026, remplace Railway + Supabase hébergé) : **tout sur le VPS netcup** (Allemagne), sur **vetotrivia.lol**. Détails et commandes : [`deploy/README.md`](../../deploy/README.md).

- **Supabase auto-hébergé, réduit à ce que l'app utilise** : Postgres (image `supabase/postgres`, celle de la pile locale) et Auth (GoTrue), dans un pod Podman. Ni Kong, ni PostgREST, ni Storage, ni Realtime, ni Studio : le front ne parle à Supabase que pour se connecter (§5.4).
- **Caddy** sert le front (fichiers statiques), `/api` vers le serveur Effect et `/auth/v1` vers Auth, sur la même origine.
- **Clés** : Auth signe en ES256 ; le serveur lit ses clés publiques au démarrage. Le serveur se connecte en `postgres` et descend en `vet_app` dans chaque transaction, comme sur Supabase hébergé.
- **Sauvegarde** quotidienne vérifiée de toute la base (comptes de connexion compris), 14 jours gardés sur le serveur.


## 12. Questions

### Tranchées

| # | Question | Décision |
|---|---|---|
| Q1 | Effect côté front | Limité aux types et au client HTTP ; TanStack Query pour les données (§6.2) |
| Q3 | Auth | Supabase Auth, Google seul |
| Q4 | SQL | Effect (`@effect/sql-pg`) |
| Q5 | Composants | shadcn/ui sur Tailwind v4 |
| Q9 | Hébergement | VPS netcup, Supabase auto-hébergé (§11) |
| Q2 | Langue du code | Anglais |
| Q12 | Migrations | Supabase CLI |
| Q15 | Offre Supabase | Sans objet : Supabase auto-hébergé sur le VPS (§11) |
| Q11 | Scripts du monorepo | pnpm workspaces seul |
| Q16 | Espagnol | Gardé, secondaire |
| Q17 | Langues principales | Anglais principal et source des cartes (SPEC BAN-10), français important, espagnol secondaire |

### Ouvertes

| # | Question | Proposition actuelle |
|---|---|---|
| Q6 | i18n : bibliothèque | Bibliothèque répandue ou module maison typé |
| Q7 | Formulaires admin | react-hook-form + Effect Schema (§6.1) |
| Q8 | Observabilité en V1 | Journaux structurés seulement |
| Q10 | Traduction automatique des cartes | Appel à un modèle Claude depuis le serveur |
| Q13 | Connexion du serveur à la base | Tester les modes transaction et session, puis choisir |
| Q14 | Images des cartes | Tranché : dans Postgres, servies par l'API (§5.4) |
