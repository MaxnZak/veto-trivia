# Données personnelles (RGPD) — proposition

> **Statut : validé le 11 novembre 2026** (décision D8, SPEC §8.5), sauf R1 : l'identité de l'exploitant reste à fournir (`apps/web/src/legal/operator.ts`). Ce document n'est pas un avis juridique.

Le RGPD s'applique aux cliniques de l'UE (France, Espagne, Irlande…), le UK GDPR à celles du Royaume-Uni. Les deux sont presque identiques ; ce document vise les deux.

## 1. Qui est responsable

| Rôle | Qui | Pourquoi |
|---|---|---|
| **Responsable de traitement** | L'exploitant de The Vet Rounds | Il décide de ce qui est collecté, comment et combien de temps. Le service est gratuit et sans contrat signé avec chaque clinique (décision D6). |
| **Sous-traitants** | Supabase (base de données et connexion), Railway (serveur) | Ils hébergent et traitent pour le compte de l'exploitant. Contrat de sous-traitance (DPA) à signer avec chacun. |
| **Fournisseur d'identité** | Google | La personne choisit de se connecter avec son compte Google ; Google reste responsable de ce compte. |

Alternative écartée pour l'instant : faire de chaque clinique la responsable de ses fiches, et l'exploitant son sous-traitant. Plus juste en théorie (c'est la clinique qui organise les séances), mais il faudrait un contrat avec chaque clinique. À reconsidérer si le service devient payant.

**À fournir par toi :** le nom légal de l'exploitant (personne ou société), une adresse postale, un e-mail de contact pour les données (par exemple `privacy@…`). Pas besoin de DPO : pas de traitement à grande échelle de données sensibles.

## 2. Ce qui est collecté

| Donnée | Où | Pourquoi | Base légale | Durée proposée |
|---|---|---|---|---|
| E-mail et identifiant Google | `auth.users` (Supabase) | Se connecter | Contrat | Jusqu'à la suppression du compte |
| Nom de la clinique, pays, fuseau | `practices` | Faire vivre la clinique, dater les fiches | Contrat | Jusqu'à la suppression de la clinique |
| Nom sur les fiches, rôle | `memberships` | Relier la personne à ses fiches | Contrat | Jusqu'au départ de la clinique |
| Séances et fiches CPD : noms saisis, questions posées, résultats, erreurs, réflexion | `game_sessions`, `records` | La preuve de formation continue, l'objet même du service | Contrat | Voir §4 |
| Liens d'invitation | `invitations` (empreinte seule, jamais le lien) | Rejoindre une clinique | Contrat | 7 jours de validité, effacés 90 jours après |
| Signalements de cartes : nom, clinique, commentaire | `card_reports` | Corriger la banque | Intérêt légitime | 2 ans après traitement, puis anonymisés |
| Statistiques de réussite par carte | `card_stats` | Calibrer la difficulté | Intérêt légitime | Sans limite : **anonymes**, aucune personne ni clinique n'y figure (en place) |
| Administrateurs | `admins` | Gérer la banque | Intérêt légitime | Tant que la personne administre |
| Journaux techniques du serveur | Railway | Sécurité, pannes | Intérêt légitime | 30 jours |

**Dans le navigateur, sans envoi** : la partie en cours, une copie des fiches pour le hors-ligne, la banque de cartes, la langue et le thème (stockage local). Ce sont des stockages strictement nécessaires : **pas de bandeau de consentement requis**. Aucun cookie publicitaire, aucune mesure d'audience, polices hébergées par l'application (pas de Google Fonts) — en place.

**Voix** (règle « réponse à voix haute ») : aucune transcription n'est conservée par The Vet Rounds, mais la reconnaissance vocale du navigateur peut passer par le service de l'éditeur du navigateur (Google pour Chrome). La règle est désactivée par défaut et l'information est affichée quand on l'active — en place.

**Données sensibles** : aucune au sens de l'article 9. Les fiches décrivent des performances professionnelles, ce qui reste une donnée personnelle ordinaire mais **délicate** : un propriétaire de clinique lit les erreurs de ses collègues. C'est annoncé à l'arrivée par invitation (SPEC CPT-16) — en place.

## 3. Transferts hors de l'UE

| Prestataire | Localisation des données | Encadrement |
|---|---|---|
| Supabase | Projet créé en **région UE** (Francfort ou Irlande) | DPA de Supabase avec clauses contractuelles types (société américaine) |
| Railway | Région **UE** (Amsterdam) | DPA de Railway avec clauses contractuelles types |
| Google (connexion) | Google LLC | Data Privacy Framework UE–États-Unis ; pour le Royaume-Uni, l'extension britannique |

À vérifier au moment de créer les projets : choisir la région UE dès la création (la changer ensuite est une migration, SPEC CPT-40).

## 4. Effacement et conservation des fiches (SPEC CPT-42)

Le cas difficile : une vétérinaire quitte la clinique et demande l'effacement, alors que la clinique doit pouvoir montrer les preuves de formation de son équipe.

**Proposition :**

1. **Suppression du compte** (à construire) : le compte Google est délié, l'adhésion supprimée. Les fiches restent dans la clinique **sous le nom saisi**, sans lien avec un compte. C'est déjà ce qui se passe quand le propriétaire retire un membre (en place).
2. **Effacement des fiches elles-mêmes** : sur demande expresse de la personne, ses fiches sont **pseudonymisées** (nom remplacé par « Participant retiré », réflexion effacée), pas supprimées, pour que les totaux de la séance restent justes. La clinique en est informée.
3. **Durée** : une fiche est conservée tant que la clinique existe. Proposition : 6 ans après la séance, puis effacement automatique (couvre les cycles de contrôle des ordres professionnels). **À valider** : RCVS demande de garder ses propres preuves, pas une durée précise imposée à un tiers.
4. **Suppression d'une clinique** (à construire) : par le propriétaire, après avoir proposé l'export ; effacement définitif 30 jours plus tard (délai pour changer d'avis), sauvegardes comprises sous 35 jours.

## 5. Droits des personnes

| Droit | Comment | État |
|---|---|---|
| Accès et portabilité | Export de ses propres fiches en JSON et CSV, pour un membre comme pour un propriétaire | En place (page Compte) |
| Rectification | Nom sur les fiches modifiable ; réflexion modifiable | Réflexion : en place. **Nom : à construire** (n'affecte pas les fiches déjà émises, immuables) |
| Effacement | Voir §4 | Suppression du compte et fermeture de clinique : en place. Pseudonymisation d'une fiche : sur demande par e-mail, faite par l'exploitant en SQL |
| Opposition (intérêt légitime) | Signalements : possibilité de signaler sans nom ? Proposition : non, mais nom visible seulement des administrateurs | Visibilité : en place |
| Réclamation | CNIL (France), AEPD (Espagne), ICO (Royaume-Uni) | Mentionné dans la politique |

Réponse sous un mois, à l'adresse de contact. Les demandes arrivent par e-mail au début ; pas besoin d'outil.

## 6. Sécurité (en place)

- Isolation entre cliniques imposée par la base (row level security), testée automatiquement.
- Liens d'invitation stockés sous forme d'empreinte.
- Administrateurs ajoutés uniquement en SQL par l'exploitant.
- HTTPS partout ; jetons de connexion vérifiés par le serveur.
- **À organiser :** sauvegardes chiffrées (Supabase), procédure de violation de données : notification à l'autorité sous 72 h si risque, aux personnes si risque élevé. Une page dans `docs/` suffit.

## 7. Textes à publier

1. **Politique de confidentialité** (FR, EN, ES), accessible depuis l'accueil et le pied de page : reprend §1 à §5 en langage simple.
2. **Conditions d'utilisation** : service gratuit, sans garantie de disponibilité ; contenu pédagogique qui ne remplace pas le jugement clinique ni les résumés des caractéristiques des produits ; la fiche n'est pas une accréditation ; l'exploitant peut retirer une carte ou un compte abusif.
3. **Mentions légales** (obligatoires en France, LCEN) : éditeur (nom, adresse, contact), directeur de la publication, hébergeurs (Supabase, Railway, avec adresses).
4. **Registre des traitements** (article 30) : ce document, une fois validé, en tient lieu.

## 8. À construire, par ordre

Tout est en place (novembre 2026) :

1. Pages confidentialité, conditions, mentions légales (`/legal/privacy`, `/legal/terms`, `/legal/notice`), liées dans le pied de page. Texte : `apps/web/src/legal/content.ts`.
2. Suppression de compte depuis la page Compte (fonction `delete_my_account`).
3. Export de ses propres fiches (page Compte).
4. Fermeture d'une clinique par son propriétaire, effacée 30 jours plus tard (`close_practice`, `reopen_practice`).
5. Purges automatiques, lancées par le serveur au démarrage puis chaque jour (`purge_expired`, `apps/server/src/retention.ts`).

Reste : fournir R1, puis la relecture des trois textes par un juriste (R5).

## 9. Décisions à prendre

| # | Question | Proposition |
|---|---|---|
| R1 | Qui est l'exploitant, et l'adresse de contact ? | **À fournir** (`apps/web/src/legal/operator.ts`) |
| R2 | Exploitant seul responsable, ou cliniques responsables ? | **Validé** : exploitant seul (§1) |
| R3 | Effacement d'une fiche : suppression ou pseudonymisation ? | **Validé** : pseudonymisation (§4.2) |
| R4 | Durée de conservation des fiches | **Validé** : 6 ans après la séance |
| R5 | Relecture par un juriste avant ouverture | **Validé** : pour les trois textes du §7 |
