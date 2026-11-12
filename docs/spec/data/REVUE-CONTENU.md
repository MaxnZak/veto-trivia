# Relecture du contenu — novembre 2026

Une relecture automatique de toutes les traductions (1 429 cartes de la banque complète, FR et ES) a été faite par lots, avec le glossaire comme référence : sens, terminologie vétérinaire, langue. **251 corrections** ont été appliquées à `questions.json` (30 de sens, 23 de terminologie, le reste de langue : questions tronquées, `¿` manquants, anglais resté dans le texte), plus l'espace avant `?` et `!` dans 93 textes français. Les statuts de traduction ne changent pas : une relecture humaine reste souhaitable (décision D9).

Corrigé aussi dans l'anglais, parce que le jeu donnait une mauvaise réponse :

- **cardio-0035** : la bonne option était 3 mg/kg/j alors que la réponse dit 12 mg/kg/j. Bonne option : 12 mg/kg/j.
- **emergency-1423** : la bonne option était la buprénorphine alors que la réponse dit le butorphanol. Bonne option : butorphanol.
- **git-0731**, **emergency-1341** : l'énoncé propose trois options, la liste anglaise n'en avait que deux. Troisième option ajoutée.

## À trancher par Max (l'anglais est la source)

| Carte | Problème |
|---|---|
| infect-0573 | « puppies over 4 years old » : sans doute 4 semaines ou 4 mois. Les traductions disent « 4 ans ». |
| nephro-0963 | « minimal renal pelvic dilation (\13 mm) » : le signe est perdu (`<` ou `≤` ?), et 13 mm n'est pas minime. |
| nephro-0990 | Carte sur le chien, mais la réponse anglaise parle du chat à un endroit. L'espagnol a été corrigé en « perro ». |
| emergency-1261 | Les colloïdes de synthèse (HES, dextran) sont dits « riches en protéines » : ce sont des polymères, pas des protéines. |
| infect-0466 | Les céphalosporines sont rangées parmi les macrolides. |
| git-0815 | La question porte sur le chien, la réponse ne donne que la formule dentaire du chat (30), pas celle du chien (42). |
| git-0622 | Énoncé « Vrai ou faux ? » sur une carte ouverte, et la réponse ne dit ni vrai ni faux. |
| git-0620 | L'énoncé parle des oreilles, la réponse de l'haleine. |
| endo-1194, infect-0450 | Notes de rédaction restées dans l'énoncé (« chatGPT only », « mcq with diff infectious agents »), recopiées en FR et ES. |
| neuro-0212, neuro-0213 | Un lien S3 temporaire (expiré) est collé dans les réponses, dans les trois langues. |
| nephro-0907, emergency-1360 | Balises `~~` visibles dans l'énoncé et la réponse (B14). |
| — | « hypoadrenocorticocism » mal orthographié dans plusieurs cartes anglaises. |

## Structure : la traduction et l'anglais n'ont pas le même type

Une traduction dont le type ou les options diffèrent de l'anglais n'est jamais montrée : le jeu retombe sur l'anglais.

| Carte | Écart | Proposition |
|---|---|---|
| emergency-1356, nephro-0824, nephro-0871, nephro-0915, nephro-0932 | L'anglais est une question ouverte avec les options écrites dans l'énoncé ; la traduction en a fait un QCM | Passer l'anglais en QCM |
| nephro-0875 (ES) | Anglais ouvert, espagnol vrai/faux | Idem |
| endo-1061 (FR), infect-0477 (ES) | Anglais en QCM, traduction ouverte avec les options dans l'énoncé | Passer la traduction en QCM |
