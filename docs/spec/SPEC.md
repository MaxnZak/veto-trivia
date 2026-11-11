# The Vet Rounds — Spécification fonctionnelle

| | |
|---|---|
| **Objet** | Décrire tout ce que fait l'application pour la refaire de zéro |
| **Source** | Code du commit `3aac157`, recoupé avec le README et `docs/accounts.md` |
| **Référence en cas de conflit** | Le code. Le README est périmé sur plusieurs points (§11.2) |
| **Contenu extrait** | 1 429 questions de la banque et 56 de la démo, en EN, FR et ES (§12) |

## Comment lire ce document

- **Le fonctionnel est contractuel, l'apparence ne l'est pas.** Mises en page, couleurs d'interface, typographies, emojis et animations sont à repenser. Restent imposés uniquement : le code couleur des quatre difficultés, une couleur par discipline, et le nom du produit.
- **Chaque exigence porte un identifiant** (`JEU-12`, `CPD-10`…) pour pouvoir être suivie en recette.
- **`[Bnn]`** renvoie à un défaut de l'application actuelle (§11.1) : à ne pas reproduire. Le comportement décrit est alors le comportement cible.
- **`[Dnn]`** renvoie à une décision produit à prendre (§10). Le texte applique la décision prise, ou à défaut la recommandation.
- Le dictionnaire des textes d'interface actuels (567 chaînes EN, FR, ES) est dans `data/ui-strings.json`. Il contient encore les textes des fonctions abandonnées (mots de passe, « One each », mode local). La spec ne cite un texte que si sa formulation a une portée fonctionnelle ou juridique.

## Sommaire

1. Le produit
2. Parcours et écrans
3. Préparer une partie
4. Règles du jeu
5. Répondre à une question
6. La banque de questions
7. Les fiches CPD
8. Comptes, données et démo
9. Exigences transverses
10. Décisions
11. Écarts constatés dans l'application actuelle
12. Annexes

---

## 1. Le produit

### 1.1 En une phrase

Un jeu de culture clinique vétérinaire, joué autour d'un seul écran par toute une clinique, qui produit à la fin une fiche de formation continue (CPD) nominative pour chaque participant.

### 1.2 Promesse

« Deux dés, sept disciplines, une fiche CPD pour tous ceux qui ont joué. » Un écran partagé (ordinateur, télé, vidéoprojecteur) tient le plateau : il lance les dés, distribue la question, compte les points et déclare le vainqueur. La clinique repart avec des preuves de formation sans paperasse supplémentaire.

### 1.3 Utilisateurs

| Rôle | Description | Besoin principal |
|---|---|---|
| **Visiteur** | Sans compte, découvre le produit | Comprendre l'offre, essayer une démo |
| **Joueur** | Vétérinaire autour de la table, sans compte individuel obligatoire | Jouer, confirmer sa présence, relire et amender sa réflexion |
| **Organisateur** | Tient l'ordinateur, lance la partie | Configurer vite, arbitrer, clôturer |
| **Responsable de clinique** | Porte le compte de la clinique, suit le budget formation | Tableau de bord, exports annuels |
| **Membre** | Vétérinaire invité dans une clinique | Jouer sur la banque complète, retrouver ses propres fiches |
| **Administrateur** | L'exploitant et Max, auteur des cartes | Créer des cartes, gérer l'inventaire, traiter l'inbox, sans passer par du code |

### 1.4 Glossaire

| Terme | Définition |
|---|---|
| **Carte / question** | Une question, sa réponse, sa discipline et sa difficulté |
| **Discipline** | Une des 7 catégories cliniques |
| **Difficulté / couleur** | Vert (Easy), Jaune (Medium), Orange (Hard), Rouge (Very Hard) |
| **Challenge** | Objectif de victoire : un nombre de points à atteindre par discipline |
| **Tour** | Le temps de jeu d'un joueur, pouvant enchaîner plusieurs questions |
| **Round** | Un passage complet de tous les joueurs |
| **Steal** | Reprise d'une question ratée par un autre joueur |
| **Monkey** | Aide : demander un indice à un autre joueur |
| **Escape** | Aide : relancer les dés |
| **Streak** | Série : une bonne réponse redonne la main, dans une certaine limite |
| **Session** | Une partie telle qu'enregistrée pour la CPD |
| **Fiche (record)** | Le document CPD d'un participant pour une session |
| **Pratique / clinique** | Le compte client qui détient les fiches |
| **Clé personne** | Le nom normalisé qui relie les fiches d'une même personne |

### 1.5 Périmètre de la V1 cible

**Inclus :** site public et démo, comptes de clinique avec connexion Google, invitations, espace admin, jeu complet en trois langues, réponse orale et réponse au toucher, fiches CPD, tableau de bord, exports.

**Exclus :** mode local (décision D3), connexion par mot de passe (décision D7), jeu en réseau sur plusieurs écrans, application native, paiement `[D6]`, import de banque personnelle `[D5]`, idées de §10.3.

---

## 2. Parcours et écrans

### 2.1 Carte des écrans

| Écran | Accès | Contenu |
|---|---|---|
| **Accueil public** | Visiteur non connecté | Présentation, créer une clinique, se connecter, essayer la démo |
| **Préparation** | Connecté, ou démo | Joueurs, challenge, règles, état de la banque |
| **Jeu** | Après « Démarrer » | Plateau, joueur actif, progression, journal |
| **Victoire** | Challenge terminé | Vainqueur, classement, suite |
| **Présence** | Avant de créer les fiches | Confirmation individuelle |
| **Fiches de session** | Après création ou depuis le tableau de bord | Une fiche par participant |
| **Tableau de bord** | Connecté | Personnes, sessions, résultats d'apprentissage, exports |
| **Dossier personnel** | Depuis le tableau de bord | Toutes les fiches d'une personne |
| **Espace admin** | Compte administrateur | Inventaire, création et édition de cartes, inbox des signalements |
| **Membres** | Propriétaire de clinique | Lien d'invitation, liste des membres |

Fenêtres superposées : connexion Google, création de clinique à la première connexion, arrivée par invitation, signalement d'une carte, verrou CPD, menu de profil, confirmation de déconnexion, fin de session, édition de carte.

### 2.2 Routage à l'ouverture

| ID | Exigence |
|---|---|
| NAV-01 | Tant que l'état de connexion n'est pas connu, afficher un écran d'attente neutre : ni l'accueil, ni la préparation ne doivent clignoter. |
| NAV-02 | Si le serveur ne répond pas en 4 s, ne pas rester bloqué : router selon l'état connu. |
| NAV-03 | Visiteur non connecté sans démo en cours : accueil public. |
| NAV-04 | Visiteur avec une démo en cours dans cet onglet : préparation, banque de démo. |
| NAV-05 | Connecté : préparation, banque complète. Une démo éventuellement active s'arrête. |
| NAV-06 | La préparation ne s'affiche qu'une fois la banque chargée, car ses compteurs et le bouton « Démarrer » en dépendent. |
| NAV-07 | Se connecter depuis l'accueil mène à la préparation. Se déconnecter ramène à l'accueil et retire la banque de la mémoire. |

### 2.3 Parcours principal

```mermaid
flowchart TD
  A[Accueil public] -->|Essayer la démo| P[Préparation]
  A -->|Connexion Google| N{Clinique existante ?}
  I[Lien d'invitation] -->|Connexion Google| P
  N -->|Oui| P
  N -->|Non| O[Création de la clinique]
  O --> P
  P -->|Démarrer| J[Jeu]
  J -->|Challenge terminé| V[Victoire]
  J -->|Arrêter avec questions jouées| Q{Fin de session}
  Q -->|Sans fiche| P
  Q -->|Continuer| J
  Q -->|Créer les fiches| C[Présence]
  V -->|Créer les fiches| C
  V -->|Rejouer| J
  V -->|Modifier| P
  C -->|Créer| F[Fiches de session]
  C -->|Pas de fiche| P
  F --> P
  P -->|Fiches CPD| G2{Connecté ?}
  G2 -->|Oui| T[Tableau de bord]
  G2 -->|Non, en démo| L[Verrou CPD]
  L --> A
  T --> F
  T --> D[Dossier personnel]
```

En démo, les chemins vers les fiches depuis le jeu et la victoire n'existent pas (`DEM-04`).

### 2.4 Accueil public

| ID | Exigence |
|---|---|
| ACC-01 | Présenter le produit : les dés, les disciplines, le déroulé en 3 étapes (réunir la table, lancer les dés, garder les preuves), le jeu, les preuves CPD, l'isolation des données de chaque clinique. |
| ACC-02 | Deux appels à l'action, en haut et en bas de page : « Créer une clinique » et « Essayer une démo ». « Se connecter » reste accessible à tout moment du défilement. |
| ACC-03 | Annoncer le nombre réel de questions de la banque complète et de la démo. Ces nombres viennent des données, pas d'un texte figé. |
| ACC-04 | Afficher la mention légale de limites (§7.8). |
| ACC-05 | Les visuels d'exemple sont fidèles au produit : format réel d'identifiant de fiche, et cartes à options présentes dans la démo `[B15]`. |

---

## 3. Préparer une partie

L'écran est guidé en trois étapes. Un récapitulatif reste visible en permanence (joueurs, challenge, durée estimée, règles, prêt ou ce qui manque), avec le bouton « Démarrer ».

### 3.1 Étape 1 : les joueurs

| ID | Exigence |
|---|---|
| SET-01 | De **1 à 15 joueurs**. Ajout par saisie et validation, suppression individuelle. |
| SET-02 | Nom de 18 caractères maximum, espaces de début et de fin retirés, nom vide refusé. |
| SET-03 | Deux joueurs d'une même partie ne peuvent pas avoir la même clé personne : leurs fiches se confondraient au tableau de bord `[B23]`. |
| SET-04 | Une couleur est attribuée à chaque joueur selon sa place (palette de 15 dans `game-config.json`). |
| SET-05 | À 15 joueurs, la saisie se désactive avec un message explicite. |
| SET-06 | À un seul joueur, indiquer que c'est une partie solo : ni steal ni Monkey (ils supposent un autre joueur). |

### 3.2 Étape 2 : le jeu

| ID | Exigence |
|---|---|
| SET-10 | Mode de jeu : **Même challenge pour tous** (défaut) ou **Une discipline**. |
| SET-11 | Durée (mode « Même challenge ») : **Short** (défaut), **Standard**, **Marathon**. Elle filtre la liste des challenges. |
| SET-12 | Chaque challenge affiche son nom, son accroche, l'objectif par discipline, la durée estimée, et le rappel de ce que vaut chaque couleur (1, 2, 3, 4). |
| SET-13 | Mode « Une discipline » : choix de la discipline (avec le nombre de cartes disponibles) et de l'objectif parmi 3. Le filtre de durée est désactivé. Défaut : Cardiologie, Rotation. |
| SET-14 | Défaut à l'ouverture : mode « Même challenge », durée Short, challenge Triage. |
| SET-15 | Durée affichée : `minutes = arrondi(questions × 1,5)`. Sous 90 min, arrondie au quart d'heure (« ~45 min »). Au-delà, en heures à une décimale (« ~1,6 h »). |
| SET-16 | Les libellés de durée des paliers doivent rester cohérents avec les durées des cartes : aujourd'hui Ward Cover (1,6 h) dépasse « ~45 min-1,5 h » et Referral Clinician (1,7 h) n'atteint pas « 2 h+ » `[B22]`. |

### 3.3 Étape 3 : les règles (facultative)

| Règle | Valeurs | Défaut |
|---|---|---|
| Monkeys par joueur | 0 à 9 | 2 |
| Escapes par joueur | 0 à 9 | 3 |
| Streak maximale | 1 à 9 (1 = une question par tour) | 3 |
| Steal sur une erreur | Activé, désactivé | Activé |
| Minuteur par question | Off, 30 s, 60 s, 90 s | Off |
| Réponse orale | Off, On | Off |
| Langue d'écoute (si orale) | Selon la carte, EN, FR, ES | Selon la carte |

| Préréglage | Monkeys | Escapes | Streak | Steal | Minuteur |
|---|---:|---:|---:|---|---|
| **Relaxed** | 3 | 4 | 3 | On | Off |
| **Standard** (défaut) | 2 | 3 | 3 | On | Off |
| **Competitive** | 1 | 1 | 3 | On | 60 s |

| ID | Exigence |
|---|---|
| SET-20 | Un préréglage règle d'un coup les 5 valeurs ci-dessus. Il n'affecte ni la réponse orale, ni le mode de jeu. |
| SET-21 | Toute modification manuelle fait passer l'affichage à « Personnalisé », sauf si les valeurs retombent exactement sur un préréglage. |
| SET-22 | Quand la réponse orale est activée, afficher les seuils par couleur et le nombre d'essais. Si le navigateur ne peut pas écouter, dire pourquoi et comment y remédier. |

### 3.4 Démarrage et état de la banque

| ID | Exigence |
|---|---|
| SET-30 | « Démarrer » n'est actif que si : au moins 1 joueur, banque non vide, et, en mode « Une discipline », au moins une carte dans cette discipline. Le récapitulatif dit ce qui manque. |
| SET-31 | Un panneau repliable présente la banque : nombre total, grille discipline × difficulté, cases vides visibles. |
| SET-32 | Ce panneau indique la couverture des traductions dans la langue active (cartes traduites, cartes servies en anglais). |
| SET-33 | En démo, un bandeau explique ce qui est limité (56 questions au lieu de 1 429, aucune fiche) avec « Créer une clinique » et « Quitter la démo ». |

---

## 4. Règles du jeu

### 4.1 Disciplines et difficultés

| ID | Libellé EN | Abrégé | Couleur |
|---|---|---|---|
| `cardio` | Cardiology | Cardio | `#ff4d5e` |
| `neuro` | Neurology | Neuro | `#37d67a` |
| `infect` | Infectious Disease | Infect | `#ff9330` |
| `git` | Gastro-Intestinal | GIT | `#ffd23f` |
| `nephro` | Nephrology | Nephro | `#4d8dff` |
| `endo` | Endocrinology | Endo | `#b06cff` |
| `emergency` | Emergency | ER | `#00d9d0` |

| Couleur | Libellé | Points | Seuil oral | Réussite attendue | Points par lancer |
|---|---|---:|---:|---:|---:|
| Vert | Easy | 1 | 90 % | 85 % | 0,85 |
| Jaune | Medium | 2 | 80 % | 65 % | 1,30 |
| Orange | Hard | 3 | 70 % | 45 % | 1,35 |
| Rouge | Very Hard | 4 | 60 % | 30 % | 1,20 |

**Intention à préserver :** l'espérance de points est presque plate. Aucune difficulté n'est le bon choix par défaut ; le choix dépend de la maîtrise de la discipline, de la proximité de l'objectif et du risque d'offrir 4 points aux autres sur un steal.

### 4.2 Les dés

| Dé | Faces |
|---|---|
| **N-1, discipline** (10 faces) | Une face par discipline (7) + 3 faces « Au choix » |
| **N-2, difficulté** (6 faces) | Vert, Jaune, Orange, Rouge + 2 faces « Au choix » |

Les faces sont équiprobables. Une face « Au choix » ouvre un sélecteur après le lancer : d'abord la discipline, puis la difficulté, si les deux dés l'exigent.

### 4.3 Les challenges

Un challenge est une liste d'objectifs `{discipline, points}`. **Le premier joueur à atteindre tous ses objectifs gagne.** Une carte rapporte les points de sa couleur, et le dépassement est permis mais ne se reporte pas sur une autre discipline.

| ID | Palier | Nom | Objectif (points) | Questions* | Durée |
|---|---|---|---|---:|---|
| `ch-short-1` | Short | Triage | Emergency 2 · Cardio 2 · Neuro 2 · Nephro 2 · GIT 2 | 21 | ~30 min |
| `ch-short-2` | Short | First Opinion | Cardio 3 · GIT 2 · Endo 2 · Infect 2 · Emergency 2 | 22 | ~30 min |
| `ch-short-3` | Short | Ward Round | 2 dans chacune des 7 | 31 | ~45 min |
| `ch-std-1` | Standard | The Internist | Endo 4 · Nephro 4 · GIT 4 · Infect 4 | 34 | ~45 min |
| `ch-std-2` | Standard | The Critical Care Resident | Emergency 6 · Cardio 4 · Nephro 4 · Neuro 3 | 34 | ~45 min |
| `ch-std-3` | Standard | Ward Cover | 4 dans chacune des 7 | 63 | ~1,6 h |
| `ch-long-1` | Marathon | The Diplomate | 6 dans chacune des 7 | 90 | ~2,3 h |
| `ch-long-2` | Marathon | The Referral Clinician | Cardio 11 · Neuro 11 · Infect 6 | 67 | ~1,7 h |

| ID | Palier | Nom (mode « Une discipline ») | Points | Questions* | Durée |
|---|---|---|---:|---:|---|
| `solo-short` | Short | Rotation | 16 | 20 | ~30 min |
| `solo-standard` | Standard | The Deep Dive | 24 | 33 | ~45 min |
| `solo-marathon` | Marathon | The Specialist | 44 | 70 | ~1,8 h |

\* Moyenne mesurée pour 4 joueurs par simulation, confirmée en relançant `tools/simulate.js` au commit source (écarts inférieurs à 0,5 question). Hypothèses : les taux de réussite de §4.1, steal activé, streak 3.

**Règle d'équilibrage :** la durée dépend surtout du **plus gros objectif dans une seule discipline**, pas du total. Tout nouveau challenge doit être re-mesuré. La nouvelle application doit conserver un simulateur de ce type.

Accroches et traductions : `data/game-config.json` et `data/ui-strings.json`.

### 4.4 Déroulé d'un tour

```mermaid
stateDiagram-v2
  [*] --> TourIntro
  TourIntro --> Lancer: lancer les dés
  Lancer --> ChoixDiscipline: face « Au choix » (discipline)
  Lancer --> ChoixDifficulte: face « Au choix » (difficulté)
  Lancer --> Pret: tout est fixé
  ChoixDiscipline --> ChoixDifficulte: la difficulté reste à choisir
  ChoixDiscipline --> Pret
  ChoixDifficulte --> Pret
  Pret --> Question: tirer la question
  Pret --> TourIntro: Escape
  Question --> ChoixAide: Monkey
  ChoixAide --> Question: aide choisie ou annulée
  Question --> TourIntro: Escape
  Question --> Victoire: réussite + objectif atteint
  Question --> JugerAide: réussite + Monkey utilisé
  Question --> FinTour: réussite sans Monkey
  Question --> StealChoix: erreur, steal possible
  Question --> FinTour: erreur, pas de steal
  JugerAide --> FinTour
  StealChoix --> StealReponse: un joueur a buzzé
  StealChoix --> FinTour: personne
  StealReponse --> Victoire: réussite + objectif atteint
  StealReponse --> FinTour
  FinTour --> TourIntro: suite
  FinTour --> BonusIntro: récompense Monkey
  BonusIntro --> ChoixDiscipline
  Victoire --> [*]
```

| ID | Exigence |
|---|---|
| JEU-01 | L'ordre de passage suit l'ordre de saisie. Le round augmente de 1 à chaque retour au premier joueur. |
| JEU-02 | Le dé de discipline s'arrête légèrement avant le dé de difficulté. Le résultat reste affiché assez longtemps pour être lu (environ 0,85 s). |
| JEU-03 | Une carte gagnée est créditée immédiatement. La victoire est vérifiée à chaque crédit et met fin à la partie sans terminer le round. |
| JEU-04 | Sur le sélecteur de difficulté : rappeler le nombre de points manquants dans cette discipline, les points de chaque couleur, le nombre de cartes restantes, et signaler les couleurs qui terminent l'objectif. Si l'objectif est déjà atteint, le dire : la question se joue alors « pour le sport ». |
| JEU-05 | Une discipline hors challenge peut sortir au dé ; une carte gagnée y est comptée dans les statistiques, sans faire progresser l'objectif. |
| JEU-06 | L'écran de question affiche discipline, difficulté, personne interrogée, et le contexte s'il y a lieu (bonus, streak n/limite, steal). |
| JEU-07 | La fin de tour affiche le résultat, les points gagnés, et **toujours la réponse et l'explication**, pour que toute la table apprenne. Puis « Suivant : <nom> ». |

### 4.5 Streak

| ID | Exigence |
|---|---|
| JEU-10 | Une bonne réponse sur son propre tour redonne une question, jusqu'à la limite de streak. Atteinte la limite, la main passe. |
| JEU-11 | Une limite de 1 désactive la streak. |
| JEU-12 | Une réussite sur une question bonus ou sur un steal ne donne jamais de question supplémentaire. |
| JEU-13 | Chaque question de streak relance les dés. L'écran annonce « question n sur limite ». |

### 4.6 Steal

| ID | Exigence |
|---|---|
| JEU-20 | Conditions d'ouverture : règle activée, au moins 2 joueurs, réponse non révélée, et la question n'est pas « offerte » (JEU-23). |
| JEU-21 | L'écran liste tous les autres joueurs avec leur score. La table désigne le premier à avoir parlé, ou choisit « Personne ». |
| JEU-22 | Le stealer répond à la **même question**, sans aide ni dés. Réussite : la carte et ses points sont à lui, et la victoire est vérifiée. Échec : personne ne marque. |
| JEU-23 | **Une erreur sur une carte à 2 options, ou sur un vrai/faux, n'ouvre pas de steal** : l'autre option serait alors évidente. Cette exclusion ne vaut que si une option a réellement été choisie. À partir de 3 options, le steal reste ouvert. |
| JEU-24 | Pendant un steal, le minuteur repart si la règle est active. Un seul stealer : pas de steal en chaîne (§10.3). |
| JEU-25 | L'écran annonce à l'avance ce qu'une erreur déclencherait : « la carte part en steal » ou « c'est une erreur ». |

### 4.7 Les aides

**Monkey**

| ID | Exigence |
|---|---|
| JEU-30 | Disponible pendant la question, **avant toute révélation et avant toute réponse donnée** `[B4]`, au plus une fois par question, s'il reste un Monkey et au moins un autre joueur. |
| JEU-31 | Le joueur choisit la personne qui l'aide (annulation possible, sans coût). Le Monkey n'est décompté qu'une fois la personne choisie. L'indice se donne à voix haute. |
| JEU-32 | En cas de **bonne réponse** avec Monkey, sauf sur une question bonus, la table juge : « l'indice a-t-il vraiment aidé ? » |
| JEU-33 | Si oui, la personne qui a aidé gagne une **question bonus** : pas de dés, discipline et difficulté libres (difficulté seule en mode « Une discipline »). |
| JEU-34 | Une question bonus jouée avec Monkey n'ouvre pas de nouvelle récompense, afin que deux joueurs ne puissent pas s'alimenter sans fin. |
| JEU-35 | Après la question bonus, le jeu reprend là où il en était : si le joueur initial avait droit à une question de streak, cette question est jouée ; sinon le siège suivant prend la main. |
| JEU-36 | Une erreur avec Monkey consomme le Monkey sans récompense. La récompense est distribuée avant la streak. |

**Escape**

| ID | Exigence |
|---|---|
| JEU-40 | Disponible une fois les dés posés et pendant la question, **avant toute révélation et toute réponse donnée** `[B4]`, tant qu'il en reste. |
| JEU-41 | Effet : retour à la relance (ou au choix libre sur une question bonus), sans perdre la streak en cours. La question vue est brûlée pour la partie. |
| JEU-42 | Ni Monkey ni Escape pendant un steal. |

**Minuteur**

| ID | Exigence |
|---|---|
| JEU-50 | Compte à rebours par question, alerte sonore dans les 5 dernières secondes, affichage d'alerte sous 10 s. |
| JEU-51 | À zéro : signal sonore, **aucune révélation ni pénalité automatique**, la table juge toujours (le steal reste possible). |
| JEU-52 | Il s'arrête dès que la réponse commence (micro, saisie, toucher) ou que la réponse est révélée. Le rendu de l'écran ne le réinitialise jamais `[B9]`. Il se met en pause pendant l'édition d'une carte et le dialogue de fin. |

### 4.8 Mode « Une discipline »

| ID | Exigence |
|---|---|
| JEU-60 | Seul le dé de difficulté est lancé. La discipline apparaît comme une valeur fixe à côté du dé, et ne fait pas semblant de rouler. |
| JEU-61 | Une face « Au choix » et une question bonus ne proposent que la difficulté. |
| JEU-62 | Les points et leur barème sont identiques. Comme aucun lancer n'est perdu, un point coûte environ 1,6 question contre 2,2 en challenge réparti, d'où des objectifs plus élevés. |
| JEU-63 | Au-delà de 16 points, la progression s'affiche en barre plutôt qu'en pastilles (ordre de grandeur actuel, à adapter au design). |

### 4.9 Distribution des cartes

| ID | Exigence |
|---|---|
| JEU-70 | Une pile mélangée par couple discipline × difficulté, reconstituée à chaque partie. Pas de répétition tant que la pile n'est pas épuisée. |
| JEU-71 | Une pile épuisée est remélangée (répétition alors possible). |
| JEU-72 | Une pile vide dans la banque (aucune carte) : prendre la difficulté la plus proche et **le signaler à la table**, puisque les points changent `[B10]`. S'il n'y a aucune carte dans la discipline, avertir et revenir au choix. |
| JEU-73 | Une carte ratée ne retourne pas dans le paquet : les textes ne doivent pas prétendre le contraire `[B10]`. |
| JEU-74 | Une couleur sans carte restante est soit non sélectionnable, soit explicitement relancée (pas de bouton d'apparence désactivée qui fonctionne quand même) `[B10]`. |

### 4.10 Informations affichées pendant la partie

| ID | Exigence |
|---|---|
| JEU-80 | Fiche du joueur en lumière (actif, ou stealer pendant un steal) : nom, score correct/répondu, aides restantes, statut. |
| JEU-81 | Progression de son challenge : points par discipline et total, disciplines terminées marquées. |
| JEU-82 | Rail de tous les joueurs : progression, score, aides restantes, joueur en lumière visible. |
| JEU-83 | Journal de la table (« Table talk »), 60 événements maximum, plus récent en premier : lancers choisis, gains, erreurs, steals, Monkeys, Escapes, résultats de réponse. |
| JEU-84 | Barre de partie : nom du produit, numéro de round, badge démo, langue, thème, son, arrêter. |

### 4.11 Fin de partie

| ID | Exigence |
|---|---|
| JEU-90 | Écran de victoire : vainqueur, challenge, rounds, score, cartes gagnées, classement (points, correct/répondu, aides restantes). Célébration sonore et visuelle. |
| JEU-91 | Actions : créer les fiches CPD, rejouer (mêmes réglages, nouvelle session), modifier la partie. En démo : pas de fiche, appel à créer une clinique. |
| JEU-92 | Quitter ou rejouer après une partie avec des réponses, sans avoir créé les fiches, demande confirmation : sinon les preuves sont perdues `[B20]`. |
| JEU-93 | Arrêter pendant une partie. S'il y a déjà eu des réponses : « Continuer », « Fin sans fiche », « Fin et fiches ». Sinon, simple confirmation. |
| JEU-94 | **Une partie en cours survit à un rechargement ou à une fermeture accidentelle** : l'état complet est conservé et reproposé à la reprise `[B19]`. |

---

## 5. Répondre à une question

### 5.1 Trois types de cartes

| Type | Nb de cartes (EN) | Mode de réponse | Essais |
|---|---:|---|---:|
| **Ouverte** | 1 016 | À voix haute, jugée par la table ou par le moteur | 2 à l'oral |
| **Vrai/Faux** | 222 | Boutons, voix, saisie | 1 |
| **QCM** | 191 | Boutons A à E, voix (texte ou lettre), saisie | 1 |

**Un essai unique sur une carte à options :** un second essai ne serait pas une réponse plus précise, seulement l'option suivante.

### 5.2 Carte à options (toucher)

| ID | Exigence |
|---|---|
| REP-01 | Toucher une option vaut réponse. Le jeu connaît la bonne réponse et règle la carte seul. |
| REP-02 | Après un toucher, seule l'option touchée indique le résultat : allumer la bonne réponse donnerait la solution au stealer. |
| REP-03 | La révélation complète (bonne réponse et option choisie) n'a lieu qu'à la révélation de la réponse ou en fin de tour. |
| REP-04 | Le verdict reste affiché brièvement avant de s'appliquer : 1,5 s pour une réussite, 2,6 s pour une erreur. |
| REP-05 | Touches 1 à 5 : choisir une option à distance de l'écran. |
| REP-06 | Si les options viennent de l'énoncé, celui-ci s'affiche sans elles. Le texte après les options reste en fin de phrase (« … regained … of their strength? »). |

### 5.3 Arbitrage par la table (cartes ouvertes, sans micro)

**Décision D1 :** la table juge avant de voir la réponse, comme le prévoyait le README.

| ID | Exigence |
|---|---|
| REP-10 | La personne répond à voix haute. La table juge **avant** toute révélation avec « ✓ Bonne réponse » ou « ✕ Erreur ». Une erreur ouvre le steal. |
| REP-11 | Si la table ne peut pas trancher de mémoire, « Montrer la réponse » révèle à tous. **Le steal est alors perdu** pour cette question, ce qui est annoncé sur le bouton. La table juge ensuite. |
| REP-12 | Un bouton « Je ne sais pas » équivaut à une erreur non tentée : il ouvre le steal. |
| REP-13 | Pendant un steal, sans micro : « Volé » ou « Raté aussi », jugés par la table. |

### 5.4 Réponse orale ou écrite (règle « Say it out loud »)

| ID | Exigence |
|---|---|
| REP-20 | Quand la règle est active, chaque question présente : micro, zone de saisie libre, seuil requis pour cette couleur, essai en cours. La saisie est notée exactement comme la voix. |
| REP-21 | La transcription s'affiche en direct. « Terminé, noter » arrête l'écoute. Un long silence l'arrête aussi. |
| REP-22 | Carte ouverte : **2 essais**. Au-dessus du seuil, la carte est validée. En dessous, le message distingue « Sur la bonne voie, mais pas assez précis » de « Ce n'est pas la réponse », avec le score et la barre du seuil. |
| REP-23 | « Sur la bonne voie » : score ≥ 55 % du seuil. |
| REP-24 | Deux échecs valent une erreur : le steal s'ouvre, et le stealer dispose de ses propres essais. |
| REP-25 | Carte à options : **1 essai**, sans pourcentage ni barre. Dire « vrai », « faux », le texte ou la lettre de l'option. Une réponse qui ne désigne aucune option vaut erreur, avec un message spécifique. |
| REP-26 | **Le verdict du moteur peut être corrigé par la table, dans les deux sens** `[B3]` : « Corriger : bonne réponse » et « Corriger : erreur » restent visibles tant que la carte n'est pas enregistrée, y compris pendant les 1,5 et 2,6 s du verdict, et ce délai s'interrompt alors. Un micro entend mal, et le moteur ignore les synonymes. |
| REP-27 | La fin de tour récapitule ce qui a été entendu, saisi ou touché, avec le score, pour que la table puisse en discuter. |
| REP-28 | En cas d'indisponibilité du micro (navigateur, permission, matériel), afficher la cause exacte et proposer la saisie ou l'arbitrage. Aucune impasse. Aucune erreur pour un simple silence. |
| REP-29 | Langue d'écoute : celle de la carte par défaut, ou imposée par la règle. Reconnaissance : `en-GB`, `fr-FR`, `es-ES`. |
| REP-30 | Nouvelle carte, ou même carte passée au stealer : état du micro remis à zéro. |
| REP-31 | **Mention de confidentialité exacte** : aucune transcription n'est conservée après la question, mais la reconnaissance vocale du navigateur peut transiter par un service tiers (c'est le cas de Chrome). L'affirmation actuelle « rien n'est envoyé » est fausse `[B18]`. |

### 5.5 Moteur de notation orale

Le moteur ne compare pas des chaînes : les réponses de la banque sont de la prose, et « quinze millimètres » doit suffire à valider « Cats are at increased risk… exceeds approximately 15–16 mm ». Il faut donc reprendre ce comportement, idéalement en portant `js/judge.js` tel quel avec ses tests.

**Référence notée :** le champ « accepté à l'oral » s'il existe (alternatives séparées par `/`), sinon la réponse.

| # | Règle | Paramètre |
|---|---|---|
| 1 | Normalisation : minuscules, sans accents, ponctuation typographique unifiée | |
| 2 | Détection de la langue de la carte d'après les mots-outils propres à chaque langue | Égalité : anglais |
| 3 | Unités unifiées (mm, mmHg, bpm, mg, kg, %…) dans les 3 langues | |
| 4 | Nombres en toutes lettres compris : *quinze*, *quatre-vingt-dix*, *uno coma seis*, *two hundred and six* | |
| 5 | Mots-outils et mots de remplissage clinique ignorés | Listes par langue dans `judge.js` |
| 6 | Racinisation légère ; mots proches tolérés (fautes de reconnaissance) | Similarité ≥ 0,84 |
| 7 | Acronymes dans les deux sens : HCM = *hypertrophic cardiomyopathy* | Un mot peut fournir plusieurs lettres, 0,95 de crédit |
| 8 | Poids d'un terme selon sa rareté dans la banque | `min(8, ln((N+1)/(df+1)) + 1)` |
| 9 | Pondérations : nombre ×1,35 ; mot ≤ 3 lettres ×0,7 ; mot faible (*increased*, *above*…) ×0,35 | |
| 10 | Terme déjà présent dans la question : quasi nul, car répéter la question n'est pas répondre | ×0,06 |
| 11 | Question demandant un chiffre : le chiffre devient la réponse | Nombre ×2,6 ; autres ×0,45 |
| 12 | Une plage (15–16 mm) est un seul fait, validé par toute valeur incluse ; sinon tolérance de 2 % | Crédit 0,9 |
| 13 | Chaque phrase est notée séparément et le meilleur score gagne ; la première phrase fait foi | Plancher de crédit : 0,86 (première), 0,80 (autres) |
| 14 | Une liste est un choix d'alternatives : citer un élément suffit | |
| 15 | Citer trop de choses est pénalisé | Gratuit jusqu'à 50 % du poids, jusqu'à −30 % au-delà |
| 16 | Réponse se résumant à « Oui », « Non », « Sí » : traitée comme un verdict | |

**Reconnaissance vrai/faux (voix et saisie) :** vocabulaire EN, FR, ES ; négations proches comprises (*that's false*, *it's not true*, *ce n'est pas vrai*, *no es cierto*) ; le dernier verdict prononcé fait foi ; « no idea » n'est pas un « non » ; « si » n'est un oui qu'en espagnol.

**Limite connue, à documenter :** pas de synonymes. « Complete AV block » et « third-degree AV block » ne se recoupent pas. C'est à cela que servent la correction par la table et le champ « accepté à l'oral ».

**Contrat de qualité mesurable** (mesuré sur les 1 429 cartes au commit source, à conserver comme test de non-régression) :

| | Easy 90 % | Medium 80 % | Hard 70 % | Very Hard 60 % |
|---|---:|---:|---:|---:|
| Lire la réponse de la carte passe | 100 % | 100 % | 100 % | 100 % |
| Dire seulement l'essentiel passe | 97 % | 100 % | 100 % | 100 % |
| La mauvaise réponse la plus proche est rejetée | 96 % | 94 % | 91 % | 87 % |

---

## 6. La banque de questions

### 6.1 État de la banque (après corrections)

| Discipline | Vert | Jaune | Orange | Rouge | Total |
|---|---:|---:|---:|---:|---:|
| Cardiology | 51 | 68 | 52 | 29 | 200 |
| Neurology | 50 | 72 | 49 | 34 | 205 |
| Infectious Disease | 51 | 75 | 50 | 30 | 206 |
| Gastro-Intestinal | 52 | 71 | 50 | 31 | 204 |
| Nephrology | 51 | 73 | 50 | 30 | 204 |
| Endocrinology | 52 | 70 | 54 | 33 | 209 |
| Emergency | 53 | 70 | 51 | 27 | 201 |
| **Total** | **360** | **499** | **356** | **214** | **1 429** |

Ces chiffres diffèrent légèrement du tableau du README, qui ignore 7 reclassements de difficulté. 9 cartes ont une image (ECG, échographie, postures neurologiques) dans `data/images/`. Traductions : 1 429 cartes en FR et en ES, dont 126 relues par un humain et 1 303 traduites par machine.

**Origine :** page Notion « VETERINARY TRIVIA - version véto », sections « Reviewed with Dr … » uniquement. La couleur de fond de la question donne la difficulté. Notion ne sert qu'à l'import initial : ensuite, l'espace admin fait référence (décision D13).

### 6.2 Modèle cible d'une carte

Le format de `data/questions.json` est prêt à l'import :

| Champ | Description |
|---|---|
| `id` | Identifiant. Aujourd'hui positionnel (`cardio-0001`) : à figer, car une insertion en décale tous les suivants `[B13]`. |
| `category`, `difficulty`, `points` | Discipline, couleur, valeur |
| `type` | `open`, `true_false` ou `mcq`, **stocké** plutôt que recalculé |
| `image` | Chemin de l'image, facultatif |
| `locales.<lang>.prompt` | Énoncé à afficher, sans ses options |
| `locales.<lang>.sourceText` | Énoncé tel qu'il est rédigé dans la source |
| `locales.<lang>.answer` | Réponse rédigée : affichée, citée dans les fiches, notée à l'oral |
| `locales.<lang>.explanation` | Complément, facultatif |
| `locales.<lang>.accept` | Réponses courtes acceptées à l'oral, séparées par `/`, facultatif |
| `locales.<lang>.choices`, `correctIndex` | Options et bonne réponse si la carte en a |
| `translationStatus.<lang>` | `reviewed`, `machine`, `stale`, `missing` |
| `correction` | Trace de la correction en jeu : champs modifiés, date, énoncé d'origine |
| `flags` | Points à traiter (§6.6) |

| ID | Exigence |
|---|---|
| BAN-01 | Le type et la bonne réponse sont des **données**. L'application actuelle les recalcule à chaque carte en analysant le texte ; la nouvelle n'a plus besoin de cet analyseur, seulement d'un import. |
| BAN-02 | Une bonne réponse issue de la déduction automatique est validée par Max avant publication (§6.6). |
| BAN-03 | La banque complète est servie uniquement à une session authentifiée. Elle n'est jamais accessible par une URL publique. La démo et ses traductions restent publiques. |
| BAN-04 | Limite de débit sur la lecture de la banque (40 requêtes/min par IP aujourd'hui). Limite assumée : un compte connecté peut tout récupérer ; ceci freine la copie sans la rendre impossible. |

### 6.3 Traductions

| ID | Exigence |
|---|---|
| BAN-10 | L'anglais est la seule source de vérité. FR et ES en sont dérivés, jamais l'inverse. |
| BAN-11 | Chaque traduction porte l'empreinte de l'anglais dont elle est issue. Si l'anglais change, elle est considérée comme périmée et **la carte est servie en anglais** : mieux vaut une carte dans la mauvaise langue qu'une traduction fausse. |
| BAN-12 | Une carte ou un champ non traduit retombe sur l'anglais et reste notable à l'oral, langue par langue. |
| BAN-13 | Une traduction relue par un humain n'est jamais écrasée automatiquement. Si l'anglais change, elle est signalée pour relecture. |
| BAN-14 | Changer de langue en cours de partie change aussi la carte à l'écran, sans toucher à l'état du jeu. |
| BAN-15 | La terminologie suit le glossaire [`data/GLOSSARY.md`](data/GLOSSARY.md) à conserver : précision clinique avant littéralité, chiffres, unités, doses et labels de stade jamais traduits, virgule décimale en FR et ES. |
| BAN-16 | Les options d'un QCM ont le même nombre, le même ordre et la même bonne réponse dans toutes les langues (ce n'est pas le cas de 12 cartes, §6.6). |

### 6.4 Espace admin

**Décisions D4, D13 et D14 :** les cartes se gèrent dans un espace admin réservé à deux personnes, l'exploitant et Max. La banque est unique et commune à toutes les cliniques. Aucune opération courante ne passe par un script, un fichier, Notion ou un déploiement.

**Accès**

| ID | Exigence |
|---|---|
| ADM-01 | Réservé aux comptes administrateurs (`CPT-13`), avec contrôle côté serveur. Pour les autres comptes, l'espace et ses commandes n'apparaissent pas. |
| ADM-02 | L'espace admin ne donne aucun accès aux fiches ni aux données des cliniques. |
| ADM-03 | Interface en français au minimum, utilisable sur ordinateur en priorité. |

**Inventaire**

| ID | Exigence |
|---|---|
| ADM-10 | **Vue d'ensemble :** grille discipline × couleur avec le nombre de cartes publiées, cases faibles ou vides visibles, et un clic sur une case ouvre la liste filtrée. |
| ADM-11 | Compteurs : total, par type, brouillons, retirées, traductions à relire ou périmées, points à traiter, signalements ouverts. |
| ADM-12 | **Liste :** recherche plein texte dans les trois langues et par identifiant. Filtres par banque (complète, démo), discipline, couleur, type, statut, présence d'une image, statut de traduction, point à traiter, écart de calibrage. Tri et pagination. |
| ADM-13 | Les points à traiter de §6.6 sont importés avec les cartes et servent de liste de travail. Une carte traitée sort de la liste. |
| ADM-14 | Export de l'inventaire (CSV et JSON), pour la relecture et la sauvegarde. |

**Calibrage des cartes**

Les couleurs de difficulté reposent sur des taux de réussite supposés (85, 65, 45 et 30 %, §4.1). Ces statistiques permettent de les confronter aux vraies parties.

| ID | Exigence |
|---|---|
| ADM-15 | **Collecte :** pour chaque carte, le jeu compte les tirages, les Escapes après l'avoir vue, les réponses et les réussites. Les parties connectées comptent, même sans fiche créée. La démo et les parties des administrateurs ne comptent pas. Hors ligne, les compteurs partent au retour du réseau. |
| ADM-16 | **Anonymat :** seuls des totaux par carte sont conservés, sans personne, clinique ni session. |
| ADM-17 | **Taux de réussite :** il ne retient que les réponses sur son propre tour sans Monkey. Les steals sont comptés à part, car le stealer a déjà vu une tentative échouer. |
| ADM-18 | **Écarts :** à partir de 20 réponses, une carte dont le taux s'écarte de plus de 20 points de celui attendu pour sa couleur est marquée, avec le sens de l'écart (« plus facile » ou « plus difficile » que prévu). Ces deux seuils sont réglables. |
| ADM-19 | La fiche de la carte affiche ses statistiques. La liste permet de filtrer les cartes marquées et de trier par taux de réussite, écart, tirages ou Escapes. La vue d'ensemble affiche le taux réel moyen de chaque couleur face au taux attendu. |

**Créer et modifier une carte**

| ID | Exigence |
|---|---|
| ADM-20 | **Formulaire unique** en création et en édition : banque, discipline, couleur, type (ouverte, vrai/faux, QCM), énoncé, réponse, explication, accepté à l'oral, image. Pour un QCM : 2 à 5 options et la bonne réponse. Pour un vrai/faux : le verdict. |
| ADM-21 | **Aperçu en direct** de la carte telle que les joueurs la verront, dans chaque langue. |
| ADM-22 | **Validation :** énoncé et réponse obligatoires, bonne réponse obligatoire pour une carte à options, options sans doublon. Un message explique chaque erreur, sans perdre la saisie. |
| ADM-23 | **Détection de doublon :** à la saisie de l'énoncé, afficher les cartes proches. C'est un avertissement, pas un blocage. |
| ADM-24 | **Saisie en série :** « Enregistrer et nouvelle » conserve la discipline, la couleur et le type, pour écrire plusieurs cartes à la suite. |
| ADM-25 | **Statuts :** brouillon (jamais distribué), publiée, retirée (plus distribuée, rien n'est supprimé, confirmation demandée, réversible). Identifiant stable généré à la création, jamais réutilisé. |
| ADM-26 | **Tester la notation orale :** saisir une réponse et voir le score du moteur (§5.5) et le seuil de la couleur, pour régler le champ « accepté à l'oral ». |
| ADM-27 | **Historique :** chaque modification conserve l'ancienne version, sa date et son auteur. Une carte peut revenir à une version antérieure. Modifier l'énoncé, la réponse ou les options repart de zéro pour les statistiques de calibrage, et les anciennes restent consultables avec la version concernée. |
| ADM-28 | **Publication :** une modification s'applique à toutes les cliniques au prochain chargement de la banque, avec un retour clair sur le résultat de la sauvegarde. Les fiches déjà émises ne changent pas (`CPD-02`). |
| ADM-29 | Reclasser une carte la déplace pour les tirages suivants. Une partie en cours garde la discipline du tour, et les cartes déjà gagnées gardent la valeur à laquelle elles ont été gagnées. |
| ADM-30 | **En jeu :** pour un administrateur, chaque réponse révélée offre « Corriger cette carte », car c'est à ce moment que l'erreur se repère. Le minuteur s'arrête pendant l'édition. |

**Traductions**

| ID | Exigence |
|---|---|
| ADM-40 | À la création, ou quand l'anglais change, l'espace propose une traduction automatique en FR et ES qui suit le glossaire (`BAN-15`). Le résultat a le statut `machine`. |
| ADM-41 | Un administrateur peut éditer FR et ES, et marquer une traduction comme relue. Une carte dont la traduction est périmée reste servie en anglais (`BAN-11`) et apparaît dans la liste de travail. |

**Inbox des signalements**

| ID | Exigence |
|---|---|
| ADM-50 | **Signaler (côté jeu) :** tout joueur connecté peut signaler une carte depuis une réponse révélée, avec un motif (erreur clinique, traduction, image, doublon, autre) et un commentaire facultatif. La partie continue sans interruption. Hors ligne, le signalement part dès le retour du réseau. |
| ADM-51 | **Inbox :** liste des signalements, nouveaux en premier, avec un compteur de non lus visible depuis tout l'espace admin. |
| ADM-52 | Chaque signalement indique la carte, la langue affichée, le motif, le commentaire, la date, la personne et sa clinique. Les signalements d'une même carte sont regroupés. |
| ADM-53 | Depuis un signalement, la carte s'ouvre directement à côté pour être corrigée, sans perdre le fil de l'inbox. |
| ADM-54 | Statuts : nouveau, en cours, résolu, écarté, avec l'administrateur qui a traité. Filtre par statut et par motif. |

### 6.5 Import d'un fichier de questions

Le moteur d'import existe dans `js/bank.js`, mais **son interface a été retirée** (commit `fcb5c7a`), donc la fonction est aujourd'hui inaccessible. Hors V1 `[D5]`. Le format reste documenté en cas de réintroduction : CSV (virgule, point-virgule ou tabulation) ou JSON ; colonnes et valeurs tolérantes EN et FR ; `category`, `difficulty`, `question`, `answer` requis ; `explanation`, `accept`, `choice_a…e`, `correct` facultatifs. Exemple : `data/template.csv`.

### 6.6 Nettoyage du contenu avant import

Ce nettoyage revient à Max.

Détail complet, carte par carte : `annexes/E-qualite-donnees.md`.

| Point | Cartes | Action |
|---|---:|---|
| **Barrées dans Notion**, mais distribuées avec les `~~` affichés | 17 | Max retire ou garde chacune |
| QCM : **bonne réponse déduite** par algorithme, jamais validée | 191 | Valider, en commençant par les 26 cas fragiles |
| Mécanique ou bonne réponse **différente selon la langue** | 12 | Aligner FR, ES et EN |
| Plusieurs « ? » jouées comme questions ouvertes | 13 | Choisir : question ouverte, ou options explicites |
| « True or false » dont la réponse ne donne pas le verdict | 2 | Rédiger le verdict |
| Doublon d'énoncé | 1 | Vérifier (l'énoncé est identique, l'image peut différer) |
| Traductions machine jamais relues | 1 303 × 2 | Décider du niveau de relecture requis |
| Démo sans carte à options | 56 | Ajouter des vrai/faux et QCM : la démo ne montre aujourd'hui jamais cette mécanique `[B15]` |

---

## 7. Les fiches CPD

### 7.1 Principe

| ID | Exigence |
|---|---|
| CPD-01 | **Rien n'est inventé.** Chaque chiffre vient de ce que le jeu a observé : qui a fait face à quelle question, à quel niveau, dans quelle discipline, et le résultat. |
| CPD-02 | Pour chaque question jouée, enregistrer pour la personne concernée : identifiant, **texte de la question et de la réponse tels qu'affichés ce jour-là**, discipline, difficulté, points, rôle (`turn`, `steal`, `bonus`), résultat, aide Monkey, horodatage. Une carte corrigée plus tard ne doit pas réécrire une fiche. |
| CPD-03 | Seules les questions réellement jouées sont enregistrées : une question brûlée par Escape ne compte pour personne, et un stealer se voit compter toute question tentée. |
| CPD-04 | Une session se crée au lancement avec un identifiant et une heure de début définitifs. Sa fin est horodatée une seule fois (victoire, ou arrêt avec fiches). Rouvrir les fiches ne l'allonge pas. |
| CPD-05 | La démo ne produit jamais de fiche, par aucun chemin `[B5]`. |

### 7.2 Présence

| ID | Exigence |
|---|---|
| CPD-10 | Avant création, chaque joueur confirme lui-même « J'ai participé à cette session » d'un geste sur son nom, réversible. |
| CPD-11 | L'écran rappelle l'activité, la date, la durée, l'identifiant de session, et le nombre de questions de chacun. |
| CPD-12 | **Une fiche est créée même sans confirmation**, marquée « non confirmée », et son pied de page dit que la présence repose sur l'organisateur. Aucun participant ne disparaît en silence d'une session. |
| CPD-13 | Le bouton indique le compte (« 3 confirmés sur 5 »). On peut aussi renoncer aux fiches. |
| CPD-14 | La confirmation est horodatée sur la fiche. |

### 7.3 Identifiants et durée

| ID | Exigence |
|---|---|
| CPD-20 | Session : `VT-AAAAMMJJ-XXXXXX`, 6 caractères d'un alphabet sans ambiguïté à la lecture (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`). Généré côté client pour fonctionner hors ligne. |
| CPD-21 | Fiche : `<session>-NN`, NN étant la place à table sur 2 chiffres (`VT-20260816-7Q3K9F-01`). |
| CPD-22 | Heures : temps écoulé arrondi au quart d'heure, avec un minimum de 0,25 h dès une minute de jeu, et 0 en dessous. Ce temps est le temps réel écoulé, pas une estimation. |

### 7.4 Contenu d'une fiche

Format imprimé : A4, une page par personne, marges de 16 × 14 mm.

| Bloc | Contenu |
|---|---|
| **En-tête** | Marque, identifiant de fiche, date et heure d'émission |
| **Titre** | « Continuing professional development — record of participation » |
| **Faits** | Participant ; présence (confirmée à telle heure, ou non) ; activité (`The Vet Rounds — <challenge>`) ; type d'activité (texte figé : « Structured group learning, facilitated, in practice… ») ; date ; horaires ; durée (heures et minutes écoulées) ; questions traitées et réussies avec le pourcentage ; disciplines ; résultats engagés « n sur 28 » ; référence de session |
| **Couverture** | Tableau discipline × difficulté en `réussies/traitées`, totaux par ligne et par colonne, note : « la difficulté est le niveau de la question, pas une note attribuée » |
| **Résultats d'apprentissage** | Préambule, puis chaque couple discipline × difficulté rencontré, dédoublonné, dans l'ordre du jeu, avec son verbe et son texte |
| **Questions non réussies** | Pour chacune : question, réponse de la carte, discipline, difficulté, rôle (propre tour, steal, bonus) |
| **Réflexion** | Brouillon éditable (§7.6) |
| **Pied de page** | Mention légale (§7.8), selon la confirmation |

| ID | Exigence |
|---|---|
| CPD-30 | Les blocs Couverture, Résultats et Questions non réussies disparaissent s'ils sont vides. Une personne sans question l'indique explicitement. |
| CPD-31 | **Toute la fiche est immuable, sauf la réflexion.** Identifiant, horodatages et chiffres sont figés à l'émission, et cette garantie est assurée côté serveur. |
| CPD-32 | Les fiches se relisent intégralement depuis n'importe quel appareil de la clinique, à tout moment. **Tous les blocs ci-dessus sont stockés sur le serveur** `[B1]`. |
| CPD-33 | Impression de toutes les fiches de la session ou d'une seule. Toute la réflexion est imprimée, sans coupure. Les commandes d'écran sont masquées à l'impression. |
| CPD-34 | Le changement de langue de l'interface retraduit les libellés de la fiche, mais pas le texte de la réflexion, ni les textes de cartes figés dans la fiche. Les dates suivent le format `en-GB`, `fr-FR`, `es-ES` : jour avant mois dans tous les cas. |

### 7.5 Résultats d'apprentissage

28 énoncés, un par couple discipline × difficulté, en trois langues : `annexes/D-resultats-apprentissage.md`.

| Couleur | Verbe | Niveau |
|---|---|---|
| Vert | Recall and recognise | Knowledge |
| Jaune | Apply | Application |
| Orange | Differentiate | Analysis |
| Rouge | Critically appraise | Evaluation |

C'est ce qui fait de la fiche un document de formation plutôt qu'un tableau de score.

### 7.6 Brouillon de réflexion

Généré **une seule fois**, à la première personne, à partir de la soirée de la personne, dans la langue de la session. Modèles : `data/ui-strings.json`.

| Mouvement | Règle |
|---|---|
| **1. La session** | Toujours : challenge, minutes, nombre de collègues, disciplines, questions traitées et réussies. Accord singulier/pluriel ; pas de « avec 0 collègue » en partie solo `[B21]`. |
| **2. Ce qui a bien marché** | Si applicable : la question réussie la plus difficile, **nommée** ; les disciplines réussies en totalité (au moins 2 questions). |
| **3. Lacunes** | Pour chaque discipline ayant des erreurs, de la plus touchée à la moins touchée : « discipline (r sur t) ». Puis jusqu'à **6 sujets** à puces, « sujet, discipline, niveau » ; au-delà, « … et n autres ». |
| **4. Ce que cela dit** | **Répartition :** 1 à 2 disciplines = lacune précise ; 4 ou plus = l'ampleur de la soirée trouve ses limites ; 3 = répartition avec discipline dominante. **Niveau :** majorité orange + rouge = jugement, la lecture ne suffira pas ; majorité vert + jaune = rappel, comblable par la lecture ; égalité = mixte. **Steals :** si au moins 2 erreurs viennent de steals et qu'elles représentent au moins la moitié des erreurs, le noter : ce n'est pas la même chose qu'une erreur sur son propre tour. |
| **5. Plan d'action** | Lire sur les 2 disciplines les plus touchées, 3 sujets au maximum, pris dans chacune, avec **une vraie date à +28 jours**. Si niveau élevé : apporter un cas en réunion clinique. Si niveau bas : lecture, « pas d'excuse si la même carte me piège à nouveau ». Citer la première erreur et sa réponse (220 caractères maximum). Engagement de redemander cette discipline, au niveau le plus élevé raté. |
| **Sans-faute** | Variante : rien à réviser, le plan est de viser plus haut : appeler la discipline la moins vue, en Very Hard, avant la date à +28 jours ; noter un apprentissage issu de la discussion. |

**Extraction du sujet :** à partir de la question : retirer « true or false », les options, et le début interrogatif (« What is the name of », « Which are »…), en conservant la casse du texte (ne pas abîmer *ACTH* ni *Addison*). Moins de 10 caractères restants : garder la question entière. Plus de 96 : couper au dernier mot, avec « … ».

| ID | Exigence |
|---|---|
| CPD-40 | La réflexion s'enregistre pendant la saisie (délai d'environ 0,7 s), sans bouton. Elle indique sa date de dernière modification, conservée partout. |
| CPD-41 | La fiche indique que le brouillon est généré et appartient à la personne. Elle doit se lire comme un brouillon : un évaluateur qui en lit quinze remarquera la structure commune. |
| CPD-42 | En cas de modifications concurrentes depuis deux appareils, la plus récente l'emporte, en comparant les dates `[B11]`. |

### 7.7 Tableau de bord du responsable

| ID | Exigence |
|---|---|
| CPD-50 | Indicateurs : personnes, sessions, **heures CPD cumulées de l'équipe** (heures-personne : 3 personnes × 1,5 h = 4,5 h, libellé explicite), fiches émises. |
| CPD-51 | Filtre par année civile, si plusieurs années existent. Il s'applique aux tableaux et à l'export CSV. |
| CPD-52 | **Heures par personne** : nom (dernière orthographe), sessions, heures, questions, % de réussite, résultats « n/28 », dernière présence, accès au dossier. Une alerte signale les fiches jamais confirmées. Tri : heures décroissantes, puis nom. |
| CPD-53 | **Sessions** : date, activité, heures, participants, confirmations « n/total », identifiant, accès. Tri : plus récente d'abord. |
| CPD-54 | **Résultats d'apprentissage** : les 28 en consultation, repliés par défaut. |
| CPD-55 | **Identité d'une personne** : la clé personne est le nom sans casse, sans accents, avec les espaces normalisés. « Anne-Marie » et « anne-marie » sont la même personne, « A. Patel » et « Anita Patel » sont deux personnes : à dire à l'écran `[D10]`. |
| CPD-56 | **Dossier personnel** : toutes les fiches de la personne, heures totales, imprimable en un seul PDF. La réflexion y reste éditable. |
| CPD-57 | **Export CSV** : une ligne par participant par session, séparateur virgule, fin de ligne CRLF, UTF-8, colonnes dans cet ordre : Record ID, Session ID, Date, Start, End, Hours, Participant, Attendance confirmed, Confirmed at, Activity, Questions faced, Answered correctly, Disciplines covered, Learning outcomes engaged, Reflection recorded, Record issued. Fichier `the-vet-rounds-cpd-<année ou date>.csv`. Depuis l'écran d'une session, l'export ne contient que cette session `[B24]`. |
| CPD-58 | **Export JSON** : l'ensemble des données avec les réflexions. Fichier `the-vet-rounds-cpd-<date>.json`. |
| CPD-59 | Le tableau de bord affiche l'état de synchronisation, pour qu'un responsable ne monte pas un dossier auquel il manque la session de la veille `[B12]`. État vide : expliquer comment obtenir une première fiche. |

### 7.8 Mentions légales (texte à conserver)

Ce texte figure en pied de chaque fiche. Ses traductions sont dans `data/ui-strings.json`, et il doit être validé juridiquement avant publication `[D11]`.

> **Présence confirmée :** This record was generated automatically by The Vet Rounds from data captured during the session named above. The participant confirmed their own attendance at the end of play.
>
> **Présence non confirmée :** This record was generated automatically by The Vet Rounds from data captured during the session named above. The participant did not confirm their own attendance at the end of play, so the attendance shown rests on whoever ran the session rather than on the participant.
>
> **Dans tous les cas :** Hours shown are elapsed session time, not an estimate. This is a record of participation in a structured learning activity: it is not an RCVS-accredited qualification, it is not awarded by any veterinary regulator or awarding body, and it does not by itself constitute compliance with any CPD requirement.
>
> Responsibility for logging CPD — in the RCVS 1CPD platform, or the equivalent in your jurisdiction — and for the accuracy of the reflection it contains remains with the participant.

Une version condensée figure sur l'accueil public (`ACC-04`) et doit figurer à l'inscription.

---

## 8. Comptes, données et démo

### 8.1 Comptes

**Décision D7 :** la connexion se fait uniquement avec Google. L'application ne gère ni mot de passe, ni réinitialisation, ni vérification d'e-mail, et la page `/reset` disparaît.

| ID | Exigence |
|---|---|
| CPT-01 | **Le jeu sur la banque complète et les fiches exigent un compte.** Sans compte : démo seulement. |
| CPT-02 | **Connexion Google** (OpenID Connect, portées `openid`, `email`, `profile`). Le jeton est vérifié côté serveur, avec protection `state`, `nonce` et PKCE. Une adresse dont `email_verified` est faux est refusée. |
| CPT-03 | L'identité repose sur l'identifiant Google (`sub`), pas sur l'e-mail, qui peut changer. |
| CPT-04 | **Première connexion :** si le compte n'a pas de clinique, créer la clinique : nom de la clinique, nom sur les fiches (prérempli par Google, modifiable), pays (déduit du navigateur, modifiable), acceptation des conditions et mention de limites (§7.8). Tout est créé ensemble ou rien : utilisateur, clinique, profil propriétaire. |
| CPT-05 | **Verrou CPD** : en démo, le bouton des fiches explique pourquoi un compte est nécessaire et propose la connexion. |
| CPT-06 | **Menu de profil** : nom, e-mail, clinique, rôle, déconnexion. Un clic accidentel ne déconnecte pas : une confirmation est demandée. |
| CPT-07 | Après Google, session applicative de 30 jours dans un cookie `HttpOnly`, `SameSite=Lax`, `Secure` en production, stockée hachée côté serveur et révocable. |
| CPT-08 | **Session expirée en cours de partie :** la partie et les fiches ne sont pas perdues. Le joueur se reconnecte, et la synchronisation reprend (`CPT-30`). |
| CPT-09 | **Ordinateur partagé :** le sélecteur de compte Google s'affiche à chaque connexion (`prompt=select_account`). Se déconnecter ferme la session de l'application, pas celle de Google, et l'écran le dit. |
| CPT-10 | Connexion annulée, refusée ou Google indisponible : message clair et traduit, retour à l'accueil, démo toujours accessible. |
| CPT-11 | **Invitation (décision D12) :** le propriétaire génère un lien d'invitation pour sa clinique. Il voit les liens actifs et peut les révoquer. Un lien expire après 7 jours. |
| CPT-16 | **Arrivée par invitation :** le lien affiche le nom de la clinique, puis passe par la connexion Google. La personne confirme son nom sur les fiches et devient `member`, sans créer de clinique. Cet écran annonce que le propriétaire de la clinique pourra lire ses fiches, erreurs comprises. |
| CPT-17 | Un lien expiré ou révoqué, ou une personne déjà rattachée à une clinique, reçoit un message clair, sans changement de clinique. |
| CPT-18 | **Membres :** le propriétaire voit la liste des membres et peut en retirer un. Ses fiches restent à la clinique, sous le nom saisi (`CPT-25`). |
| CPT-19 | **Droits (décision D16) :** un membre joue sur la banque complète, crée des sessions, et ne lit et n'édite que ses propres fiches, reliées par la clé personne. Le propriétaire lit toutes les fiches de la clinique, y compris pour saisir une réflexion depuis l'écran partagé. Le tableau de bord et les exports lui sont réservés. Ces droits sont appliqués côté serveur. |
| CPT-12 | Une personne appartient à une seule clinique en V1. Un remplaçant travaillant pour plusieurs cliniques demandera un modèle d'adhésion plus riche. |
| CPT-13 | **Rôle administrateur :** réservé aux comptes de l'exploitant et de Max, défini dans la configuration du serveur, indépendant de toute clinique, jamais auto-attribuable. |
| CPT-14 | **Sans compte Google :** l'accueil indique qu'un compte Google est requis, et qu'on peut en créer un avec une adresse existante. Les cliniques sous Microsoft 365, notamment, sont concernées. |
| CPT-15 | Limites de débit sur les routes de connexion et de création de clinique, qui survivent à un redéploiement et valent sur plusieurs instances (aujourd'hui en mémoire). |

### 8.2 Isolation des données

| ID | Exigence |
|---|---|
| CPT-20 | **Cloisonnement au niveau de la base** (row level security ou équivalent) : une erreur de route ne doit pas pouvoir exposer les données d'une autre clinique. Une requête sans contexte de clinique ne voit rien. |
| CPT-21 | L'application ne se connecte pas à la base avec un rôle qui contourne le cloisonnement. Ce piège a déjà laissé toutes les cliniques lisibles entre elles lors du premier déploiement, sans aucun symptôme visible. |
| CPT-22 | **Test à conserver :** une sonde à deux cliniques réelles vérifie que chacune ne voit que ses données. Lire le schéma ne prouve rien (`server/scripts/rls-check.js`). |
| CPT-23 | La clinique d'une écriture vient de la session, jamais du contenu de la requête. |
| CPT-24 | **Immuabilité au niveau de la base** : toute modification d'un score, d'un nom ou d'un identifiant de fiche est rejetée, et l'horodatage de confirmation est inclus dans cette protection (ce n'est pas le cas aujourd'hui) `[B11]`. |
| CPT-25 | Une fiche d'un invité est conservée sans compte. Si sa clé personne correspond à un profil de la clinique, elle y est rattachée. Supprimer un profil garde la fiche sous le nom saisi. |
| CPT-26 | Fichiers servis par liste d'autorisation. Les données privées (banque, corrections, fiches, outils, migrations) ne sont jamais servies directement. |

### 8.3 Hors ligne et synchronisation

**Principe conservé :** on joue souvent en salle de pause sur un Wi-Fi capricieux, et une session non enregistrée à cause du réseau, ce sont des preuves perdues.

| ID | Exigence |
|---|---|
| CPT-30 | Une perte de réseau en cours de partie n'interrompt ni le jeu, ni la création des fiches. La réflexion reste éditable. |
| CPT-31 | L'appareil garde une copie de travail. La synchronisation se fait dès que possible, sans bloquer le jeu. Fusion par session : version la plus récente. Fusion sans aucune perte de champ `[B1]`. |
| CPT-32 | Si le serveur n'a pas encore reçu une fiche, cela se voit `[B12]`. |
| CPT-33 | **Ordinateur partagé :** la copie locale porte l'identifiant de sa clinique. Si une autre clinique se connecte, les données de la première sont retirées **avant** tout envoi, avec un avertissement. Sans cela, les fiches de A partent dans le compte de B avec une authentification parfaitement valide. |
| CPT-34 | **Déconnexion :** envoi au serveur, confirmé, puis effacement local. Si l'envoi échoue, la copie reste sur l'appareil et l'utilisateur en est averti : perdre une fiche est pire que garder une copie périmée. |
| CPT-35 | **Décision D3 :** version hébergée uniquement, sans mode local. Elle est installable (PWA) et **se charge sans réseau** si elle a déjà été ouverte : aujourd'hui, seule une partie déjà ouverte tient. La connexion initiale exige le réseau, pas une session déjà ouverte. |

### 8.4 Démo

| ID | Exigence |
|---|---|
| DEM-01 | Sans compte, une partie complète sur la banque de démo : 56 cartes (7 disciplines × 4 couleurs × 2), toutes règles disponibles, en 3 langues. |
| DEM-02 | La démo dure le temps de l'onglet : le lendemain, on repart de l'accueil. |
| DEM-03 | Présentation honnête, partout où cela compte : bandeau en préparation, badge en jeu, message en fin de partie, tous avec le vrai nombre de questions. |
| DEM-04 | Pas de fiche : ni bouton, ni passage par le dialogue de fin `[B5]`. Se connecter pendant une démo y met fin, sans transformer la partie en session CPD. |
| DEM-05 | Une démo ne doit jamais recevoir la banque complète, et la banque d'une clinique ne doit pas rester en mémoire après déconnexion. |

### 8.5 Données personnelles

Ces points sont requis avant d'accueillir de vraies cliniques `[D8]` : les fiches nomment des professionnels identifiables et décrivent leurs performances, et l'exploitant en est responsable au titre du RGPD.

| ID | Exigence |
|---|---|
| CPT-40 | Hébergement dans l'UE, choisi dès la création (changer de région est une migration de base). Contrats de sous-traitance avec l'hébergeur, et information sur l'usage de Google pour la connexion. |
| CPT-41 | Export des données et suppression de compte, aujourd'hui absents. Politique de confidentialité, conditions d'utilisation. |
| CPT-42 | Arbitrage effacement/conservation : si un vétérinaire demande l'effacement, sa clinique a besoin de ses preuves. Hypothèse actuelle : détacher le profil et conserver la fiche sous le nom saisi. À valider. |

---

## 9. Exigences transverses

### 9.1 Langues

| ID | Exigence |
|---|---|
| TRV-01 | Interface intégrale en **anglais, français, espagnol** : accueil, jeu, fiches, messages, journal, réflexion. |
| TRV-02 | Langue initiale : celle du navigateur si elle est prise en charge, sinon anglais. Le choix est mémorisé et modifiable depuis tous les écrans principaux, y compris en cours de partie, sans perdre l'état ou les réponses de présence. |
| TRV-03 | Une chaîne manquante retombe sur l'anglais, jamais sur une clé technique. |
| TRV-04 | Pluriels, ponctuation française et phrases entières gérés par langue, sans assembler les phrases mot à mot. |

### 9.2 Apparence, son et effets

| ID | Exigence |
|---|---|
| TRV-10 | Thèmes clair et sombre. Par défaut, celui du système ; le choix explicite est mémorisé. Le premier affichage ne doit pas clignoter. Les couleurs de disciplines et de joueurs ont une variante lisible sur fond clair. |
| TRV-11 | Sons courts : lancer, atterrissage, tirage, réussite, erreur, Monkey, Escape, clic, victoire. Son coupable en cours de partie. |
| TRV-12 | Animation des dés, confettis à la réussite et à la victoire. Respect de `prefers-reduced-motion`. |

### 9.3 Salle et écrans

| ID | Exigence |
|---|---|
| TRV-20 | Conçu pour **être lu à plusieurs mètres** sur écran partagé, de la télé au projecteur. |
| TRV-21 | Utilisable sur téléphone, sans défilement horizontal, sans perdre le bouton d'action principal. Sur une carte longue, options et verdict sont ramenés à l'écran sans faire disparaître la question. |
| TRV-22 | **Clavier :** Espace ou Entrée déclenche l'action principale (lancer, tirer, suivant), 1 à 5 répondent, et rien n'est intercepté pendant une saisie. Pas de déclenchement pendant l'édition d'une carte. Échap ferme les fenêtres. |
| TRV-23 | Accessibilité : navigation clavier complète, focus géré dans les fenêtres, contrastes suffisants, libellés pour lecteurs d'écran, la couleur n'étant jamais le seul signal (difficulté et résultat ont aussi un texte). Niveau cible : WCAG 2.1 AA. |

### 9.4 Qualité et exploitation

| ID | Exigence |
|---|---|
| TRV-30 | Sonde de santé qui échoue si la base est inaccessible. Migrations appliquées avant de servir le trafic. Arrêt propre, qui finit les écritures en cours. |
| TRV-31 | Pas de cache servant un mélange d'anciens et de nouveaux fichiers après un déploiement. |
| TRV-32 | Taille de requête bornée (8 Mo aujourd'hui, 2 000 sessions par envoi). Messages d'erreur serveur sans détail technique. |
| TRV-33 | Tests automatisés a minima : règles du jeu (dont les cas de JEU-20 à JEU-36), moteur de notation (§5.5), génération de la réflexion, isolation entre cliniques, immuabilité, fusion hors ligne. Le simulateur de durée reste exécutable. |

---

## 10. Décisions

### 10.1 Décisions prises

| # | Question | Décision | Conséquence dans la spec |
|---|---|---|---|
| **D1** | La table juge-t-elle avant de voir la réponse ? | **Oui** | §5.3. « Montrer la réponse » fait perdre le steal. |
| **D2** | Que devient le mode « One each » ? | **Supprimé**, c'était un doublon de Ward Round | Deux modes de jeu restent (§3.2). |
| **D3** | Garde-t-on le mode local ? | **Non** | Fin du lanceur macOS, du serveur Python et du stockage par fichier. Version hébergée seule (`CPT-35`). |
| **D4** | Qui gère les cartes ? | **L'exploitant et Max** | Rôle administrateur et espace admin (§6.4, `CPT-13`). |
| **D7** | Comment se connecte-t-on ? | **Avec Google** | Plus de mots de passe, de réinitialisation ni de page `/reset` (§8.1). |
| **D12** | Comment un collègue rejoint-il une clinique ? | **Lien d'invitation du propriétaire** | `CPT-11` et `CPT-16` à `CPT-18`. |
| **D13** | Max continue-t-il d'écrire dans Notion ? | **Non** : espace admin pour créer des cartes et gérer l'inventaire | §6.4. Notion ne sert qu'à l'import initial, et les scripts d'extraction disparaissent. |
| **D14** | Les cliniques peuvent-elles signaler une erreur ? | **Oui** : inbox dans l'espace admin | `ADM-50` à `ADM-54`. |
| **D15** | Y a-t-il de vraies données à reprendre ? | **Non pour l'instant** | Démarrage à vide : aucune migration de comptes ni de fiches. Seules les cartes sont importées. |
| **D16** | Que voit un membre d'une clinique ? | **Ses propres fiches.** Le propriétaire voit tout, et lui seul a le tableau de bord et les exports | `CPT-19`. Annoncé à l'arrivée par invitation (`CPT-16`). |
| **D17** | Mesure-t-on la difficulté réelle des cartes ? | **Oui**, dès la V1 | Statistiques anonymes dans l'espace admin (`ADM-15` à `ADM-19`). |
| **D6** | Modèle économique ? | **Tout gratuit pour l'instant**, à revoir plus tard | Toute clinique reçoit toute la banque, sans limite. Aucun texte ne parle d'achat. |
| **D10** | Identité sur les fiches | **Nom libre, avec les noms déjà connus de la clinique proposés en saisie** | `SET-02`. |

### 10.2 À trancher avant de publier

| # | Question | Recommandation |
|---|---|---|
| **D5** | Réintroduire l'import de banque personnelle ? | Non en V1. Moteur documenté (§6.5). |
| **D8** | Cadre RGPD (§8.5) ? | Bloquant avant la première vraie clinique. Proposition à relire : [`RGPD.md`](RGPD.md). |
| **D9** | Quel niveau de relecture pour le contenu (§6.6), dont les 1 303 traductions machine ? | Une relecture automatique de toutes les traductions FR et ES (sens, terminologie, langue) est faite. Une relecture humaine reste souhaitable ; au minimum les 17 cartes barrées, les 26 QCM fragiles et les 12 cartes divergentes. |
| **D11** | Valider les mentions et les promesses de l'accueil ? | Relecture juridique et métier (RCVS, équivalents en France et en Espagne) avant publication. |

### 10.3 Idées non construites (hors V1)

À tester une par une en vraie partie, comme le prévoit le README :

1. **Joker** : une carte hors challenge compte comme joker ; 3 jokers valent 1 carte au choix.
2. **Steal en chaîne** : si le stealer rate, la question passe au suivant. Plus vivant, plus lent à grande table.
3. **Plafond sur les cartes faciles** : seulement si de vraies tables se réfugient dans le vert.

---

## 11. Écarts constatés dans l'application actuelle

Ces défauts sont listés pour ne pas être reproduits. **Vérification :** « Exécuté » = reproduit en lançant le code ; « Lu » = établi à la lecture du code, sans passage dans un navigateur.

### 11.1 Défauts

| # | Gravité | Défaut | Preuve | Vérif. |
|---|---|---|---|---|
| **B1** | **Bloquant** | **La synchronisation détruit les fiches.** Le serveur ne stocke ni la grille de couverture, ni les résultats d'apprentissage, ni les erreurs, ni l'historique, ni la date d'édition. Sa réponse, de même `updatedAt`, remplace pourtant la copie locale complète. Ces données sont alors perdues partout, et la réouverture d'une fiche plante (`rec.grid` indéfini). | `js/cpd.js:537`, `server/src/routes/sync.js:46`, `js/cpd-ui.js:242`, `server/migrations/001_init.sql:99` | Perte : Exécuté. Plantage : Lu |
| **B2** | **Majeur** | **Le vote avant révélation n'existe pas** (voir D1), et ce depuis le premier commit. | `js/ui.js:1201-1207` | Lu |
| **B3** | **Majeur** | **« Corriger : bonne réponse » est inaccessible** : ce bouton exige que la réponse soit révélée, mais le panneau vocal disparaît à la révélation. Un micro qui entend mal ne peut être corrigé que via « Montrer la réponse », et seulement avant l'enregistrement automatique de l'erreur. | `js/ui.js:1194`, `:1201`, `:1313` | Lu |
| **B4** | **Majeur** | **Triche possible** : Escape et Monkey restent disponibles après la révélation ou après un mauvais choix. On peut voir la réponse, ou se tromper, puis s'échapper sans erreur enregistrée. | `js/ui.js:1203-1204` | Lu |
| **B5** | **Majeur** | **La démo peut produire une fiche** : le bouton est masqué en victoire, mais « Fin et fiches » du dialogue d'arrêt y mène après connexion, à partir des questions d'exemple. | `js/cpd-ui.js:670` | Lu |
| **B6** | Moyen | En ligne, chaque création de fiche et chaque correction affichent à tort « Enregistré dans ce navigateur seulement : lancez le jeu avec Play The Vet Rounds.command ». | `js/cpd.js:579`, `js/cpd-ui.js:67`, `js/ui.js:1778` | Lu |
| **B7** | **Majeur** | **En ligne, une correction ne quitte jamais le navigateur** : le serveur n'a pas de route `POST /api/corrections`. Elle ne profite ni à la clinique, ni aux autres appareils, et elle reste sur l'ordinateur partagé après déconnexion. | `js/corrections.js:98`, `server/src/index.js:30-46` | Lu |
| **B8** | Moyen | Changer de langue ou de thème pendant les 1,5 et 2,6 s de verdict annule l'enregistrement automatique de la carte. | `js/ui.js:780`, `:1366` | Lu |
| **B9** | Moyen | Le minuteur repart de zéro à chaque nouveau rendu : changement de langue ou de thème, réponse enregistrée, correction de carte sauvegardée. | `js/ui.js:931`, `:968`, `:1908` | Lu |
| **B10** | Mineur | Difficulté remplacée en silence si la pile est vide, couleur à 0 carte d'aspect désactivé mais cliquable, texte « la carte retourne dans le paquet » faux. | `js/game.js:248`, `js/ui.js:886`, `:1040` | Lu |
| **B11** | Moyen | Réflexion : une mise à jour ancienne peut écraser une plus récente, sans comparaison de dates. Date d'édition non conservée. Confirmation de présence hors de la protection d'immuabilité. | `server/src/routes/sync.js:128`, `001_init.sql:132` | Lu |
| **B12** | Moyen | Aucun état de synchronisation affiché, alors que `docs/accounts.md` en fait une condition. Sous-titre « joué sur cette machine » inexact en ligne. | `js/cpd-ui.js:435` | Lu |
| **B13** | Moyen | Identifiants positionnels : une insertion dans Notion décale tout. Le lien par énoncé d'origine atténue seulement le problème. | `tools/notion-to-questions.py` | Lu |
| **B14** | Mineur | 17 cartes affichent les `~~` à l'écran. | `annexes/E-qualite-donnees.md` | Exécuté |
| **B15** | Mineur | L'accueil montre un format d'identifiant inventé (`VT-2026-0148`) et une carte à options, alors que la démo n'a que des cartes ouvertes. | `index.html:97-101`, `:170` | Exécuté |
| **B16** | Mineur | `data/image-urls.txt` est servi publiquement. Il contient des URL S3 signées, avec jetons temporaires (expirés après 5 min). | `server/src/http.js:108` | Lu |
| **B17** | Mineur | `npm run judge-test` et `tools/simulate.js` ne se lancent plus, à cause de `"type": "module"` dans `package.json`. Les mesures de cette spec ont été obtenues sur une copie `.cjs`. | `package.json:5` | Exécuté |
| **B18** | Moyen | Texte « rien n'est enregistré ni envoyé » inexact pour la voix : selon la documentation MDN, la reconnaissance de Chrome peut passer par un service serveur. | `README.md:192`, `js/speech.js:11` | Lu, non testé |
| **B19** | **Majeur** | **Un rechargement perd la partie** : l'état n'existe qu'en mémoire. Un marathon de 2 h et ses preuves peuvent disparaître d'un geste, ce qui contredit le principe de §8.3. | `js/game.js:7` | Lu |
| **B20** | Moyen | « Rejouer » et « Modifier » depuis la victoire abandonnent les fiches possibles sans prévenir. | `js/ui.js:2042-2046` | Lu |
| **B21** | Mineur | Réflexion en partie solo : « avec 0 collègues ». | `js/cpd.js:311-314` | Lu |
| **B22** | Mineur | Paliers de durée incohérents avec la durée de leurs challenges (voir SET-16). | `index.html:334-336` | Lu |
| **B23** | Moyen | Deux joueurs de même nom sont acceptés, et leurs fiches se mélangent au tableau de bord. | `js/ui.js:373`, `js/cpd.js:694` | Lu |
| **B24** | Moyen | Le bouton CSV de l'écran d'une session exporte toutes les sessions de la clinique, pas celle affichée. | `js/cpd-ui.js:355`, `:402` | Lu |

### 11.2 Ce que le README annonce et que le code ne fait pas

| README | Code |
|---|---|
| 2 à 15 joueurs | 1 à 15 |
| Vote de la table avant la révélation | Jamais implémenté (décision D1 : à construire) |
| « One each » : un challenge tiré au sort par joueur | Un même objectif pour tous, identique à Ward Round (mode supprimé, D2) |
| Les ✓/✕ restent affichés comme correction | Pas sur un tour normal (B3) |
| Panneau « Question Bank » : charger un fichier, télécharger, effacer les corrections | Retiré (`fcb5c7a`), code d'import orphelin |
| Répartition de la banque par couleur | Hors corrections (§6.1) |

---

## 12. Annexes

Toutes ont été générées depuis l'ancienne application par `docs/spec/generate-annexes.cjs`, qui ne s'exécute que sur la branche `main`. Le type de chaque carte y est calculé par le vrai moteur du jeu : les totaux (1 016 ouvertes, 222 vrai/faux, 191 QCM) correspondent à ceux de `tools/judge-test.js`.

| Réf. | Fichier | Contenu |
|---|---|---|
| A | [`data/game-config.json`](data/game-config.json) | Disciplines, difficultés, dés, challenges, préréglages, bornes, paramètres de voix, palette |
| B | [`annexes/B-questions-cardio.md`](annexes/B-questions-cardio.md) | 200 questions de cardiologie |
| B | [`annexes/B-questions-neuro.md`](annexes/B-questions-neuro.md) | 205 questions de neurologie |
| B | [`annexes/B-questions-infect.md`](annexes/B-questions-infect.md) | 206 questions de maladies infectieuses |
| B | [`annexes/B-questions-git.md`](annexes/B-questions-git.md) | 204 questions de gastro-entérologie |
| B | [`annexes/B-questions-nephro.md`](annexes/B-questions-nephro.md) | 204 questions de néphrologie |
| B | [`annexes/B-questions-endo.md`](annexes/B-questions-endo.md) | 209 questions d'endocrinologie |
| B | [`annexes/B-questions-emergency.md`](annexes/B-questions-emergency.md) | 201 questions d'urgence |
| B | [`data/questions.json`](data/questions.json) | Les 1 429 cartes, format d'import (§6.2) |
| C | [`annexes/C-questions-demo.md`](annexes/C-questions-demo.md), [`data/questions-demo.json`](data/questions-demo.json) | Les 56 cartes de démo |
| D | [`annexes/D-resultats-apprentissage.md`](annexes/D-resultats-apprentissage.md), [`data/learning-outcomes.json`](data/learning-outcomes.json) | Les 28 résultats d'apprentissage |
| E | [`annexes/E-qualite-donnees.md`](annexes/E-qualite-donnees.md) | Contrôle qualité, carte par carte |
| F | [`data/ui-strings.json`](data/ui-strings.json) | 567 textes d'interface et de réflexion, EN, FR, ES, dont ceux des fonctions abandonnées |

Également dans `data/` : les 9 images des cartes (`data/images/`) et le glossaire de traduction (`data/GLOSSARY.md`).
