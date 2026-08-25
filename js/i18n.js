/* ============================================================
   I18N — the interface language: menus, buttons, panels, the
   table-talk log. Not the same thing as js/judge.js, which already
   scores a spoken or typed answer in whichever language the card
   itself is written in — that needs no help from this file and
   keeps working exactly as it does today, in a mixed-language game.

   Strings are looked up by their own English text, not by a made-up
   key. That means a spot nobody got round to wrapping in t(...) is
   never a blank or a [missing:key] — it just reads in English, in
   the middle of an otherwise-translated screen. Safe to under-cover
   by mistake; impossible to break by omission.
   ============================================================ */

const I18N = (() => {
  'use strict';

  const LANGS = [
    { id: 'en', tag: '🇬🇧', label: 'English' },
    { id: 'fr', tag: '🇫🇷', label: 'Français' },
    { id: 'es', tag: '🇪🇸', label: 'Español' },
  ];

  const STORE_KEY = 'veto-trivia-ui-lang';

  /** The browser's own language, if it is one we speak — otherwise English,
      which is what the bank and every string in this file are written in. */
  function detectDefault() {
    const nav = String((navigator.languages && navigator.languages[0]) || navigator.language || 'en')
      .slice(0, 2).toLowerCase();
    return LANGS.some((l) => l.id === nav) ? nav : 'en';
  }

  let lang = 'en';
  try { lang = localStorage.getItem(STORE_KEY) || detectDefault(); } catch (e) { lang = detectDefault(); }

  const listeners = [];
  /** Called after the language changes — the UI's cue to re-render
      everything on screen in the new language. */
  function onChange(fn) { listeners.push(fn); }

  function setLang(id) {
    if (!LANGS.some((l) => l.id === id) || id === lang) return;
    lang = id;
    try { localStorage.setItem(STORE_KEY, id); } catch (e) { /* private browsing, etc. */ }
    document.documentElement.lang = id;
    listeners.forEach((fn) => fn(id));
  }

  /** Translate `str` — its own English text doubles as the dictionary key —
      and fill in any `{name}` placeholders from `vars`. English has no
      dictionary of its own: t() is the identity function for it. */
  function t(str, vars) {
    const table = DICT[lang];
    let out = (table && Object.prototype.hasOwnProperty.call(table, str)) ? table[str] : str;
    if (vars) for (const k in vars) out = out.split(`{${k}}`).join(vars[k]);
    return out;
  }

  /* =========================================================
     THE DICTIONARY
     Keyed by the exact English source text used at the call
     site (with {placeholders} where a value is substituted in).
     Grouped by where each string lives, purely for maintainers —
     lookup at runtime is a single flat map per language.
     ========================================================= */
  const DICT = { fr: {}, es: {} };

  Object.assign(DICT.fr, {
    'Discipline': 'Discipline',
    'Escapes': '\u00c9chappatoires',
    'Date': 'Date',
    'Disciplines': 'Disciplines',
    'Participation': 'Participation',
    /* --- index.html: the redesigned landing page --- */
    'Difficulty': 'Difficulté',
    'Hard \u00b7 3 pts': 'Difficile \u00b7 3 pts',
    'Which cranial nerve is most often affected in idiopathic facial paralysis?':
      'Quel nerf cr\u00e2nien est le plus souvent atteint dans la paralysie faciale idiopathique\u00a0?',
    'Trigeminal (CN V)': 'Trijumeau (NC V)',
    'Facial (CN VII)': 'Facial (NC VII)',
    'Gather the table': 'R\u00e9unissez la table',
    'Add everyone playing, set the house rules, pick how long you have.':
      'Ajoutez tous les joueurs, r\u00e9glez les r\u00e8gles de la maison, choisissez le temps dont vous disposez.',
    'Throw the dice': 'Lancez les d\u00e9s',
    'The dice choose the discipline and the difficulty. Answer, steal, argue.':
      'Les d\u00e9s choisissent la discipline et la difficult\u00e9. R\u00e9pondez, volez, discutez.',
    'Keep the evidence': 'Gardez la preuve',
    'Everyone confirms they were there and writes a reflection. Print or keep.':
      'Chacun confirme sa pr\u00e9sence et r\u00e9dige sa r\u00e9flexion. \u00c0 imprimer ou \u00e0 conserver.',
    'The game': 'Le jeu',
    'The evidence': 'La preuve',
    'The account': 'Le compte',
    'Monkeys, escapes, streaks and steals — all optional':
      'Singes, \u00e9chappatoires, s\u00e9ries et vols \u2014 tout est optionnel',
    'Answer out loud and let the game score it':
      'R\u00e9pondez \u00e0 voix haute et laissez le jeu vous noter',
    'One screen, the whole room around it': 'Un seul \u00e9cran, toute la salle autour',
    'One record per participant, dated and numbered':
      'Un relev\u00e9 par participant, dat\u00e9 et num\u00e9rot\u00e9',
    'Self-confirmed attendance, not asserted by the host':
      'Pr\u00e9sence confirm\u00e9e par chacun, pas affirm\u00e9e par l\u2019organisateur',
    'Prints to A4, one person per page': 'S\u2019imprime en A4, une personne par page',
    'One account for the practice, any number of devices':
      'Un compte pour la clinique, sur autant d\u2019appareils que vous voulez',
    'Records scoped to your practice and nobody else\u0027s':
      'Des relev\u00e9s r\u00e9serv\u00e9s \u00e0 votre clinique et \u00e0 aucune autre',
    'Signing out takes them off the machine':
      'La d\u00e9connexion les retire de l\u2019appareil',
    'Duration': 'Dur\u00e9e',
    'Disciplines': 'Disciplines',
    'Participation': 'Participation',
    'Confirmed': 'Confirm\u00e9e',
    'Reflection': 'R\u00e9flexion',
    'Roll the dice at lunch. Leave with the paperwork done.':
      'Lancez les d\u00e9s \u00e0 midi. Repartez avec les papiers faits.',

    /* --- index.html: the setup screen --- */
    'Optional \u2014 the defaults play well': 'Facultatif \u2014 les r\u00e9glages par d\u00e9faut fonctionnent bien',
    'Who races what': 'Qui court apr\u00e8s quoi',
    'How long you have': 'Le temps dont vous disposez',
    'Nobody at the table yet': 'Personne \u00e0 table pour l\u2019instant',
    'The table is full': 'La table est compl\u00e8te',
    'One more player and you can start.': 'Encore un joueur et vous pouvez commencer.',
    /* --- index.html: the landing page --- */
    'Veterinary CPD for the whole practice': 'La formation continue vétérinaire pour toute la clinique',
    'Two dice. Seven disciplines.<br>A CPD record for everyone who played.':
      'Deux dés. Sept disciplines.<br>Un relevé de formation pour chaque participant.',
    'A trivia game built for the practice, with <b>{full} clinical questions</b> across cardiology, neurology, infectious disease, gastro-intestinal, nephrology, endocrinology and emergency medicine. Play it around one screen at lunch, and finish with a CPD record for every person who took part.':
      'Un jeu de questions conçu pour la clinique, avec <b>{full} questions cliniques</b> en cardiologie, neurologie, maladies infectieuses, gastro-entérologie, néphrologie, endocrinologie et médecine d’urgence. Jouez autour d’un seul écran à midi, et repartez avec un relevé de formation pour chaque participant.',
    'Try a demo game': 'Essayer une partie de démonstration',
    'The demo needs no account and deals {demo} sample questions. The full bank and the CPD records come with a practice.':
      'La démonstration ne demande aucun compte et distribue {demo} questions d’exemple. La banque complète et les relevés de formation viennent avec une clinique.',
    'A game, not a webinar': 'Un jeu, pas un webinaire',
    'Two dice pick the discipline and the difficulty. Players race to finish a challenge, steal each other\'s missed cards and argue about the answers. Half an hour over lunch, or a long evening — you choose the length before you start.':
      'Deux dés choisissent la discipline et la difficulté. Les joueurs courent après un défi, se volent les cartes manquées et discutent les réponses. Une demi-heure à midi, ou toute une soirée — vous choisissez la durée avant de commencer.',
    'Evidence, made as you play': 'Des preuves, produites en jouant',
    'Every session produces one record per person: the date, the elapsed hours, the disciplines covered and a reflection they write in their own words. Each player taps their own name to confirm they were there.':
      'Chaque séance produit un relevé par personne : la date, les heures écoulées, les disciplines abordées et une réflexion rédigée dans ses propres mots. Chaque joueur touche son propre nom pour confirmer sa présence.',
    'Your practice, on its own': 'Votre clinique, et elle seule',
    'Records belong to the practice account and are never mixed with another\'s. Sign in from any device and the same records are there; sign out on a shared laptop and they leave with you.':
      'Les relevés appartiennent au compte de la clinique et ne sont jamais mêlés à ceux d’une autre. Connectez-vous depuis n’importe quel appareil et vous y retrouvez les mêmes relevés ; déconnectez-vous d’un ordinateur partagé et ils repartent avec vous.',
    'The Vet Rounds records participation in a structured learning activity. It is not an RCVS-accredited qualification, it is not awarded by any veterinary regulator or awarding body, and it does not by itself constitute compliance with any CPD requirement. Logging the hours — in the RCVS 1CPD platform or its equivalent in your jurisdiction — stays with each participant.':
      'The Vet Rounds atteste la participation à une activité de formation structurée. Il ne s’agit pas d’une qualification accréditée par le RCVS, elle n’est délivrée par aucun organisme de réglementation ou de certification vétérinaire, et elle ne constitue pas à elle seule le respect d’une obligation de formation continue. L’enregistrement des heures — sur la plateforme RCVS 1CPD ou son équivalent dans votre juridiction — reste à la charge de chaque participant.',

    /* --- demo mode --- */
    'Demo': 'Démo',
    'You are playing the demo: <b>{demo} sample questions</b> instead of the full bank of {full}. It plays exactly like the real thing, and it makes no CPD records.':
      'Vous jouez la démonstration : <b>{demo} questions d’exemple</b> au lieu de la banque complète de {full}. Elle se joue exactement comme la vraie, et elle ne produit aucun relevé de formation.',
    'Leave the demo': 'Quitter la démonstration',
    'That was the demo': 'C’était la démonstration',
    'That game used {demo} sample questions and produced no records. A practice account opens the full bank of {full}, and turns every session from here on into a CPD record for everyone at the table.':
      'Cette partie a utilisé {demo} questions d’exemple et n’a produit aucun relevé. Un compte de clinique ouvre la banque complète de {full}, et transforme chaque séance suivante en relevé de formation pour tous les joueurs autour de la table.',

    /* --- index.html: static chrome --- */
    'Two dice. Seven disciplines. One challenge to finish.': 'Deux dés. Sept disciplines. Un défi à terminer.',
    'Players': 'Joueurs',
    'Add a player…': 'Ajouter un joueur…',
    'Player name': 'Nom du joueur',
    'Add player': 'Ajouter le joueur',
    'Add at least 2 players. Everyone plays around this one screen, taking turns.':
      'Ajoutez au moins 2 joueurs. Tout le monde joue à tour de rôle autour de cet écran.',
    'House Rules': 'Règles de la table',
    'Monkeys': 'Singes',
    'Ask a friend for a hint': 'Demander un indice à un ami',
    'Escapes': 'Échappatoires',
    'Throw the dice again': 'Relancer les dés',
    'Streak': 'Série',
    'Answer right, go again — max in a row': 'Bonne réponse, on rejoue — limite d’affilée',
    'Steal on a miss': 'Vol sur une carte manquée',
    'A missed card goes up for grabs': 'Une carte manquée est à prendre',
    'On': 'Activé',
    'Off': 'Désactivé',
    'Timer': 'Chronomètre',
    'Per question': 'Par question',
    'Say it out loud': 'Répondre à voix haute',
    'The game scores your answer': 'Le jeu note votre réponse',
    'Answer language': 'Langue de réponse',
    'Question Bank': 'Banque de questions',
    'The Challenge': 'Le défi',
    'Same for all': 'Le même pour tous',
    'One each': 'Un chacun',
    'One discipline': 'Une seule discipline',
    'Tonight\'s discipline — the category die stays in the box.': 'La discipline du soir — le dé de catégorie reste dans la boîte.',
    'Discipline': 'Discipline',
    'Only the difficulty die is thrown — every question of the game is <b style="color:{color}">{cat}</b>. A card still pays its colour, and every point is owed to that one discipline.':
      'Seul le dé de difficulté est lancé — toutes les questions de la partie sont en <b style="color:{color}">{cat}</b>. Une carte vaut toujours sa couleur, et chaque point est dû à cette seule discipline.',
    'No {cat} questions in the bank — pick another discipline.': 'Aucune question de {cat} dans la banque — choisissez une autre discipline.',
    'Short': 'Court',
    'Standard': 'Standard',
    'Marathon': 'Marathon',
    'Start the game': 'Lancer la partie',
    'Add at least 2 players to begin.': 'Ajoutez au moins 2 joueurs pour commencer.',

    /* --- setup: the stepped flow, the summary bar and the presets --- */
    'Your game': 'Votre partie',
    'Everyone plays around one screen, taking turns.': 'Tout le monde joue à tour de rôle autour d’un seul écran.',
    'Choose your game': 'Choisissez votre partie',
    'What you\'re racing to finish, and how long you have.': 'Ce que vous cherchez à terminer, et le temps dont vous disposez.',
    'House rules': 'Règles de la table',
    'Pick a preset, or fine-tune anything below.': 'Choisissez un préréglage, ou ajustez tout ci-dessous.',
    'Optional': 'Facultatif',
    'The challenge everyone chases': 'Le défi que tout le monde poursuit',
    'Relaxed': 'Détendu',
    'more help, no clock': 'plus d’aide, sans chrono',
    'the balanced default': 'l’équilibre par défaut',
    'Competitive': 'Compétitif',
    'fewer helps, timed': 'moins d’aides, chronométré',
    'The Standard preset sets the four rules below — change any of them and it becomes Custom.':
      'Le préréglage Standard fixe les quatre règles ci-dessous — modifiez-en une et il devient Personnalisé.',
    'The {preset} preset is set — change any rule below and it becomes Custom.':
      'Le préréglage {preset} est actif — modifiez une règle ci-dessous et il devient Personnalisé.',
    'Custom rules — tap a preset to reset, or keep tuning below.':
      'Règles personnalisées — touchez un préréglage pour réinitialiser, ou continuez d’ajuster.',
    'Custom': 'Personnalisé',
    'Rules': 'Règles',
    'Length': 'Durée',
    'Ready': 'Prêt',
    'Ready · {n}': 'Prêt · {n}',
    'One more': 'Encore un',
    'Add 2 players': 'Ajoutez 2 joueurs',
    'Empty discipline': 'Discipline vide',
    'No questions': 'Aucune question',
    'No questions in the bank': 'Aucune question dans la banque',
    'No {cat} questions — pick another discipline': 'Aucune question de {cat} — choisissez une autre discipline',
    'One more player and you can start': 'Encore un joueur et vous pouvez commencer',
    'Add at least 2 players': 'Ajoutez au moins 2 joueurs',
    'Add a player': 'Ajoutez un joueur',
    'Add a player to begin': 'Ajoutez un joueur pour commencer',
    'Add a player to begin. Everyone plays around this one screen, taking turns.':
      'Ajoutez un joueur pour commencer. Tout le monde joue à tour de rôle autour de cet écran.',
    'Just you — a solo round. Add more to play around the table.':
      'Rien que vous — une partie en solo. Ajoutez-en d’autres pour jouer autour de la table.',
    'All {n} cards are translated.': 'Les {n} cartes sont traduites.',
    '{n} translation(s) are out of date': '{n} traduction(s) ne sont plus à jour',
    'their English has changed since; those cards stay in English until re-translated.': 'leur version anglaise a changé depuis ; ces cartes restent en anglais jusqu’à une nouvelle traduction.',
    '{done} of {total} cards translated': '{done} cartes traduites sur {total}',
    'the rest are dealt in English, and scored in English.': 'les autres sont distribuées en anglais, et corrigées en anglais.',
    'No questions in the bank — load a file below.': 'Aucune question dans la banque — chargez un fichier ci-dessous.',
    '<b>{n}</b> players': '<b>{n}</b> joueurs',
    'Sound on/off': 'Son activé/désactivé',
    'Light or dark': 'Clair ou sombre',
    'Switch between light and dark': 'Basculer entre clair et sombre',
    'Toggle sound': 'Activer/désactiver le son',
    'End game': 'Terminer la partie',
    'Table talk': 'Autour de la table',
    'Challenge complete': 'Défi terminé',
    'Play again': 'Rejouer',
    'Change setup': 'Modifier la configuration',
    'Language': 'Langue',

    /* --- category & difficulty labels (config.js) --- */
    'Cardiology': 'Cardiologie',
    'Neurology': 'Neurologie',
    'Infectious Disease': 'Maladies infectieuses',
    'Gastro-Intestinal': 'Gastro-entérologie',
    'Nephrology': 'Néphrologie',
    'Endocrinology': 'Endocrinologie',
    'Emergency': 'Urgences',
    'Cardio': 'Cardio',
    'Neuro': 'Neuro',
    'Infect': 'Infect.',
    'GIT': 'Gastro',
    'Nephro': 'Néphro',
    'Endo': 'Endo',
    'ER': 'Urg.',
    'Easy': 'Facile',
    'Medium': 'Moyen',
    'Hard': 'Difficile',
    'Very Hard': 'Très difficile',

    /* --- challenge names & blurbs (config.js CHALLENGES) --- */
    'Triage': 'Triage',
    'A little of everything that walks through the door.': 'Un peu de tout ce qui passe la porte.',
    'First Opinion': 'Premier avis',
    'Bread and butter general practice, with a cardiac twist.': 'La médecine générale du quotidien, avec une touche cardiaque.',
    'Ward Round': 'Tournée médicale',
    'Every discipline, none of them deeply.': 'Toutes les disciplines, aucune en profondeur.',
    'The Internist': 'L’interniste',
    'Master the slow burners.': 'Maîtrisez les cas qui couvent lentement.',
    'The Critical Care Resident': 'L’interne de réanimation',
    'Everything is on fire and you are holding the extinguisher.': 'Tout est en feu et c’est vous qui tenez l’extincteur.',
    'Ward Cover': 'Garde de service',
    'Four points in every discipline. The whole hospital is yours tonight.': 'Quatre points dans chaque discipline. Tout l’hôpital est à vous ce soir.',
    'The Diplomate': 'Le diplômé',
    'Six points in every discipline. No shortcuts.': 'Six points dans chaque discipline. Aucun raccourci.',
    'The Referral Clinician': 'Le clinicien référent',
    'Cardiology and neurology to the hilt, with infectious disease on top. The original.':
      'Cardiologie et neurologie à fond, avec les maladies infectieuses en prime. L’original.',
    'One of Each': 'Un peu de tout',
    'Two points in every discipline. The whole table, same finish line.': 'Deux points dans chaque discipline. Toute la table, la même ligne d’arrivée.',

    /* --- one-discipline targets (config.js SOLO_CHALLENGES) --- */
    'Rotation': 'Rotation',
    'A stint on one service. Long enough to find the gaps.': 'Un passage dans un seul service. De quoi repérer les lacunes.',
    'The Deep Dive': 'Plongée en profondeur',
    'One discipline, properly. The easy points will not carry you.': 'Une discipline, pour de bon. Les points faciles ne suffiront pas.',
    'The Specialist': 'Le spécialiste',
    'Board-certified depth in a single subject. Bring coffee.': 'La profondeur d’un diplômé sur un seul sujet. Prévoyez du café.',

    /* --- js/speech.js --- */
    'This browser has no speech recognition. Chrome, Edge or Safari can do it — Firefox cannot.':
      'Ce navigateur ne reconnaît pas la voix. Chrome, Edge ou Safari le peuvent — pas Firefox.',
    'The microphone needs the game served over http://localhost — start it with “Play The Vet Rounds.command”.':
      'Le micro exige que le jeu soit servi via http://localhost — démarrez-le avec « Play The Vet Rounds.command ».',
    'The microphone was blocked. Allow it for this page and try again.': 'Le micro a été bloqué. Autorisez-le pour cette page et réessayez.',
    'No microphone found.': 'Aucun micro détecté.',
    'The microphone stopped: {err}.': 'Le micro s’est arrêté : {err}.',
    'The microphone did not start. Try again.': 'Le micro n’a pas démarré. Réessayez.',

    /* --- js/game.js: table talk --- */
    'Game on. Good luck, doctors.': 'C’est parti. Bonne chance, docteurs.',
    '{p} chose {value}.': '{p} a choisi {value}.',
    'No questions loaded for {cat}. Choose again.': 'Aucune question chargée pour {cat}. Choisissez à nouveau.',
    '{p} used an Escape and re-rolls.': '{p} utilise une échappatoire et relance.',
    '{p} called a Monkey on {helper}.': '{p} appelle {helper} en singe.',
    '{p} completed their challenge!': '{p} a terminé son défi !',
    '{p} answered {n} in a row — turn passes.': '{p} a répondu {n} fois d’affilée — le tour passe.',
    '{p} goes again — question {n} of {limit}.': '{p} rejoue — question {n} sur {limit}.',
    '{p} won {card}.': '{p} a gagné {card}.',
    '{n} pts in {cat}': '{n} pts en {cat}',
    '{n} pt in {cat}': '{n} pt en {cat}',
    '{p} missed a {cat} question.': '{p} a manqué une question de {cat}.',
    '{p} picked the right one.': '{p} a choisi la bonne réponse.',
    '{p} did not name one.': '{p} n’en a nommé aucune.',
    '{p} picked the wrong one.': '{p} a choisi la mauvaise réponse.',
    '{p} said it — {pct}%.': '{p} l’a dit — {pct} %.',
    '{p} answered {pct}%, needed {need}%.': '{p} a répondu {pct} %, il fallait {need} %.',
    '{p} buzzed in to steal.': '{p} a buzzé pour voler la carte.',
    'Nobody went for it.': 'Personne n’a tenté sa chance.',
    '{p} stole {card}!': '{p} a volé {card} !',
    '{p} could not steal it either.': '{p} n’a pas réussi à la voler non plus.',
    '{p} helped, and earns a free question.': '{p} a aidé, et gagne une question gratuite.',
    '{p}\'s hint did not land.': 'L’indice de {p} n’a pas fait mouche.',

    /* --- js/auth.js: practice accounts --- */
    'Sign in': 'Se connecter',
    'Create a practice': 'Créer une clinique',
    'Create practice': 'Créer la clinique',
    'Welcome back': 'Content de vous revoir',
    'Sign in to reach this practice’s CPD records.':
      'Connectez-vous pour accéder aux relevés de FCO de la clinique.',
    'One account for the practice. Everyone’s CPD records land in the same place.':
      'Un seul compte pour la clinique. Les relevés de FCO de chacun arrivent au même endroit.',
    'Show': 'Afficher',
    'Hide': 'Masquer',
    'Practice name': 'Nom de la clinique',
    'Riverside Veterinary Centre': 'Clinique vétérinaire des Tilleuls',
    'Your name': 'Votre nom',
    'this is the name on your CPD records': 'c’est le nom qui figurera sur vos relevés de FCO',
    'Email': 'E-mail',
    'Password': 'Mot de passe',
    'at least 12 characters': 'au moins 12 caractères',
    'The game itself needs no account. Signing in is what keeps CPD records together across the devices you play on.':
      'Le jeu lui-même ne demande aucun compte. La connexion sert à regrouper les relevés de FCO sur tous les appareils où vous jouez.',
    'CPD records belong to a practice': 'Les relevés de FCO appartiennent à une clinique',
    'A CPD record names a person, a date and the hours they earned, and it has to be the same record wherever it is opened. That needs an account, so sign in or create a practice to reach them.':
      'Un relevé de FCO nomme une personne, une date et les heures acquises, et il doit rester le même quel que soit l’appareil où on l’ouvre. Cela demande un compte : connectez-vous ou créez une clinique pour y accéder.',
    'Sessions already recorded in this browser: {n}. Creating a practice saves them into it — nothing is lost.':
      'Séances déjà enregistrées dans ce navigateur : {n}. Créer une clinique les y transfère — rien n’est perdu.',
    'The game needs no account. Only the records do.':
      'Le jeu ne demande aucun compte. Seuls les relevés en demandent un.',
    'There is no password reset yet, so keep this somewhere safe.':
      'La réinitialisation du mot de passe n’existe pas encore : conservez-le en lieu sûr.',
    'That email or password is not right.': 'Cet e-mail ou ce mot de passe est incorrect.',
    'That email address already has an account. Sign in instead.':
      'Cette adresse e-mail a déjà un compte. Connectez-vous plutôt.',
    'Choose a password of at least 12 characters.':
      'Choisissez un mot de passe d’au moins 12 caractères.',
    'Could not reach the server. Your records are still saved on this device.':
      'Serveur injoignable. Vos relevés restent enregistrés sur cet appareil.',
    'Practice created. Records from this device have been saved to it.':
      'Clinique créée. Les relevés de cet appareil y ont été enregistrés.',
    'Signed in. Your records are syncing.': 'Connecté. Vos relevés se synchronisent.',
    'Signed out. The records are on the practice’s account.':
      'Déconnecté. Les relevés sont sur le compte de la clinique.',
    'Signed out, but the last save did not reach the server. The records are still on this device.':
      'Déconnecté, mais la dernière sauvegarde n’a pas atteint le serveur. Les relevés restent sur cet appareil.',
    'Another practice’s records were on this device. They have been removed; they are safe in that practice’s own account.':
      'Les relevés d’une autre clinique se trouvaient sur cet appareil. Ils ont été supprimés ici ; ils restent en sécurité sur le compte de cette clinique.',
    'Signed in as {name} — open your profile':
      'Connecté en tant que {name} — ouvrir votre profil',
    'Sign in to keep this practice’s records together':
      'Connectez-vous pour regrouper les relevés de la clinique',
    'Your profile': 'Votre profil',
    'Practice': 'Clinique',
    'Owner': 'Titulaire',
    'Member': 'Membre',
    'CPD records made on this device are saved to the practice automatically.':
      'Les relevés de FCO créés sur cet appareil sont enregistrés automatiquement dans la clinique.',
    'Sign out': 'Se déconnecter',
    'Sign out of {practice}?': 'Se déconnecter de {practice} ?',
    'Sign out of this practice?': 'Se déconnecter de cette clinique ?',
    'The CPD records stay on the practice’s account. This device’s copy is saved there first and then cleared, so the next person to open the game does not see them.':
      'Les relevés de FCO restent sur le compte de la clinique. La copie de cet appareil y est d’abord enregistrée, puis effacée, afin que la prochaine personne qui ouvre le jeu ne la voie pas.',
    'Signing out…': 'Déconnexion…',

  });

  Object.assign(DICT.es, {
    'Discipline': 'Disciplina',
    'Escapes': 'Escapes',
    'Date': 'Fecha',
    'Disciplines': 'Disciplinas',
    'Participation': 'Participaci\u00f3n',
    /* --- index.html: the redesigned landing page --- */
    'Difficulty': 'Dificultad',
    'Hard \u00b7 3 pts': 'Dif\u00edcil \u00b7 3 pts',
    'Which cranial nerve is most often affected in idiopathic facial paralysis?':
      '\u00bfQu\u00e9 par craneal se afecta con m\u00e1s frecuencia en la par\u00e1lisis facial idiop\u00e1tica?',
    'Trigeminal (CN V)': 'Trig\u00e9mino (PC V)',
    'Facial (CN VII)': 'Facial (PC VII)',
    'Gather the table': 'Re\u00fanan la mesa',
    'Add everyone playing, set the house rules, pick how long you have.':
      'A\u00f1adan a todos los jugadores, ajusten las reglas de la casa y elijan cu\u00e1nto tiempo tienen.',
    'Throw the dice': 'Tiren los dados',
    'The dice choose the discipline and the difficulty. Answer, steal, argue.':
      'Los dados eligen la disciplina y la dificultad. Respondan, roben, discutan.',
    'Keep the evidence': 'Gu\u00e1rdense la prueba',
    'Everyone confirms they were there and writes a reflection. Print or keep.':
      'Cada persona confirma que estuvo y escribe su reflexi\u00f3n. Imprimir o guardar.',
    'The game': 'El juego',
    'The evidence': 'La prueba',
    'The account': 'La cuenta',
    'Monkeys, escapes, streaks and steals — all optional':
      'Monos, escapes, rachas y robos \u2014 todo opcional',
    'Answer out loud and let the game score it':
      'Responde en voz alta y deja que el juego lo puntu\u00e9',
    'One screen, the whole room around it': 'Una sola pantalla, toda la sala alrededor',
    'One record per participant, dated and numbered':
      'Un registro por participante, fechado y numerado',
    'Self-confirmed attendance, not asserted by the host':
      'Asistencia confirmada por cada persona, no afirmada por quien organiza',
    'Prints to A4, one person per page': 'Se imprime en A4, una persona por p\u00e1gina',
    'One account for the practice, any number of devices':
      'Una cuenta para la cl\u00ednica, en todos los dispositivos que quieran',
    'Records scoped to your practice and nobody else\u0027s':
      'Registros limitados a su cl\u00ednica y a ninguna otra',
    'Signing out takes them off the machine':
      'Cerrar sesi\u00f3n los retira del equipo',
    'Duration': 'Duraci\u00f3n',
    'Disciplines': 'Disciplinas',
    'Participation': 'Participaci\u00f3n',
    'Confirmed': 'Confirmada',
    'Reflection': 'Reflexi\u00f3n',
    'Roll the dice at lunch. Leave with the paperwork done.':
      'Tiren los dados a mediod\u00eda. Salgan con el papeleo hecho.',

    /* --- index.html: the setup screen --- */
    'Optional \u2014 the defaults play well': 'Opcional \u2014 los ajustes por defecto funcionan bien',
    'Who races what': 'Qui\u00e9n compite por qu\u00e9',
    'How long you have': 'Cu\u00e1nto tiempo tienen',
    'Nobody at the table yet': 'A\u00fan no hay nadie en la mesa',
    'The table is full': 'La mesa est\u00e1 completa',
    'One more player and you can start.': 'Un jugador m\u00e1s y pueden empezar.',
    /* --- index.html: the landing page --- */
    'Veterinary CPD for the whole practice': 'Formación continua veterinaria para toda la clínica',
    'Two dice. Seven disciplines.<br>A CPD record for everyone who played.':
      'Dos dados. Siete disciplinas.<br>Un registro de formación para cada participante.',
    'A trivia game built for the practice, with <b>{full} clinical questions</b> across cardiology, neurology, infectious disease, gastro-intestinal, nephrology, endocrinology and emergency medicine. Play it around one screen at lunch, and finish with a CPD record for every person who took part.':
      'Un juego de preguntas pensado para la clínica, con <b>{full} preguntas clínicas</b> de cardiología, neurología, enfermedades infecciosas, gastroenterología, nefrología, endocrinología y medicina de urgencias. Jueguen alrededor de una sola pantalla a mediodía y terminen con un registro de formación para cada persona que participó.',
    'Try a demo game': 'Probar una partida de demostración',
    'The demo needs no account and deals {demo} sample questions. The full bank and the CPD records come with a practice.':
      'La demostración no necesita cuenta y reparte {demo} preguntas de muestra. El banco completo y los registros de formación vienen con una clínica.',
    'A game, not a webinar': 'Un juego, no un seminario web',
    'Two dice pick the discipline and the difficulty. Players race to finish a challenge, steal each other\'s missed cards and argue about the answers. Half an hour over lunch, or a long evening — you choose the length before you start.':
      'Dos dados eligen la disciplina y la dificultad. Los jugadores compiten por terminar un reto, se roban las cartas falladas y discuten las respuestas. Media hora a mediodía o una tarde entera: la duración se elige antes de empezar.',
    'Evidence, made as you play': 'Pruebas, generadas mientras se juega',
    'Every session produces one record per person: the date, the elapsed hours, the disciplines covered and a reflection they write in their own words. Each player taps their own name to confirm they were there.':
      'Cada sesión produce un registro por persona: la fecha, las horas transcurridas, las disciplinas tratadas y una reflexión escrita con sus propias palabras. Cada jugador toca su propio nombre para confirmar que estuvo allí.',
    'Your practice, on its own': 'Su clínica, y solo la suya',
    'Records belong to the practice account and are never mixed with another\'s. Sign in from any device and the same records are there; sign out on a shared laptop and they leave with you.':
      'Los registros pertenecen a la cuenta de la clínica y nunca se mezclan con los de otra. Inicie sesión desde cualquier dispositivo y encontrará los mismos registros; cierre sesión en un portátil compartido y se van con usted.',
    'The Vet Rounds records participation in a structured learning activity. It is not an RCVS-accredited qualification, it is not awarded by any veterinary regulator or awarding body, and it does not by itself constitute compliance with any CPD requirement. Logging the hours — in the RCVS 1CPD platform or its equivalent in your jurisdiction — stays with each participant.':
      'The Vet Rounds acredita la participación en una actividad de aprendizaje estructurada. No es una cualificación acreditada por el RCVS, no la otorga ningún organismo regulador ni certificador veterinario, y por sí sola no constituye el cumplimiento de ningún requisito de formación continua. Registrar las horas — en la plataforma RCVS 1CPD o su equivalente en su jurisdicción — sigue siendo responsabilidad de cada participante.',

    /* --- demo mode --- */
    'Demo': 'Demo',
    'You are playing the demo: <b>{demo} sample questions</b> instead of the full bank of {full}. It plays exactly like the real thing, and it makes no CPD records.':
      'Está jugando la demostración: <b>{demo} preguntas de muestra</b> en lugar del banco completo de {full}. Se juega exactamente igual que el real y no genera ningún registro de formación.',
    'Leave the demo': 'Salir de la demostración',
    'That was the demo': 'Esa era la demostración',
    'That game used {demo} sample questions and produced no records. A practice account opens the full bank of {full}, and turns every session from here on into a CPD record for everyone at the table.':
      'Esa partida usó {demo} preguntas de muestra y no generó ningún registro. Una cuenta de clínica abre el banco completo de {full} y convierte cada sesión a partir de ahora en un registro de formación para todos los de la mesa.',

    /* --- index.html: static chrome --- */
    'Two dice. Seven disciplines. One challenge to finish.': 'Dos dados. Siete disciplinas. Un reto por terminar.',
    'Players': 'Jugadores',
    'Add a player…': 'Añadir un jugador…',
    'Player name': 'Nombre del jugador',
    'Add player': 'Añadir jugador',
    'Add at least 2 players. Everyone plays around this one screen, taking turns.':
      'Añade al menos 2 jugadores. Todos juegan por turnos alrededor de esta pantalla.',
    'House Rules': 'Reglas de la mesa',
    'Monkeys': 'Monos',
    'Ask a friend for a hint': 'Pedir una pista a un amigo',
    'Escapes': 'Escapes',
    'Throw the dice again': 'Volver a tirar los dados',
    'Streak': 'Racha',
    'Answer right, go again — max in a row': 'Acierta y sigue jugando — límite seguidas',
    'Steal on a miss': 'Robo al fallar',
    'A missed card goes up for grabs': 'Una carta fallada queda libre',
    'On': 'Activado',
    'Off': 'Desactivado',
    'Timer': 'Temporizador',
    'Per question': 'Por pregunta',
    'Say it out loud': 'Responder en voz alta',
    'The game scores your answer': 'El juego puntúa tu respuesta',
    'Answer language': 'Idioma de respuesta',
    'Question Bank': 'Banco de preguntas',
    'The Challenge': 'El reto',
    'Same for all': 'El mismo para todos',
    'One each': 'Uno para cada uno',
    'One discipline': 'Una sola disciplina',
    'Tonight\'s discipline — the category die stays in the box.': 'La disciplina de esta noche — el dado de categoría se queda en la caja.',
    'Discipline': 'Disciplina',
    'Only the difficulty die is thrown — every question of the game is <b style="color:{color}">{cat}</b>. A card still pays its colour, and every point is owed to that one discipline.':
      'Solo se tira el dado de dificultad — todas las preguntas de la partida son de <b style="color:{color}">{cat}</b>. Una carta sigue valiendo su color, y cada punto se debe a esa única disciplina.',
    'No {cat} questions in the bank — pick another discipline.': 'No hay preguntas de {cat} en el banco — elige otra disciplina.',
    'Short': 'Corto',
    'Standard': 'Estándar',
    'Marathon': 'Maratón',
    'Start the game': 'Empezar la partida',

    /* --- setup: the stepped flow, the summary bar and the presets --- */
    'Your game': 'Tu partida',
    'Everyone plays around one screen, taking turns.': 'Todos juegan por turnos alrededor de una sola pantalla.',
    'Choose your game': 'Elige tu partida',
    'What you\'re racing to finish, and how long you have.': 'Lo que intentáis completar y el tiempo del que disponéis.',
    'House rules': 'Reglas de la mesa',
    'Pick a preset, or fine-tune anything below.': 'Elige un preajuste o ajusta lo que quieras abajo.',
    'Optional': 'Opcional',
    'The challenge everyone chases': 'El reto que todos persiguen',
    'Relaxed': 'Relajado',
    'more help, no clock': 'más ayuda, sin reloj',
    'the balanced default': 'el equilibrio por defecto',
    'Competitive': 'Competitivo',
    'fewer helps, timed': 'menos ayudas, con tiempo',
    'The Standard preset sets the four rules below — change any of them and it becomes Custom.':
      'El preajuste Estándar fija las cuatro reglas de abajo: cambia cualquiera y pasa a Personalizado.',
    'The {preset} preset is set — change any rule below and it becomes Custom.':
      'El preajuste {preset} está activo: cambia una regla abajo y pasa a Personalizado.',
    'Custom rules — tap a preset to reset, or keep tuning below.':
      'Reglas personalizadas: toca un preajuste para reiniciar, o sigue ajustando.',
    'Custom': 'Personalizado',
    'Rules': 'Reglas',
    'Length': 'Duración',
    'Ready': 'Listo',
    'Ready · {n}': 'Listo · {n}',
    'One more': 'Uno más',
    'Add 2 players': 'Añade 2 jugadores',
    'Empty discipline': 'Disciplina vacía',
    'No questions': 'Sin preguntas',
    'No questions in the bank': 'No hay preguntas en el banco',
    'No {cat} questions — pick another discipline': 'No hay preguntas de {cat} — elige otra disciplina',
    'One more player and you can start': 'Un jugador más y podéis empezar',
    'Add at least 2 players': 'Añade al menos 2 jugadores',
    'Add a player': 'Añade un jugador',
    'Add a player to begin': 'Añade un jugador para empezar',
    'Add a player to begin. Everyone plays around this one screen, taking turns.':
      'Añade un jugador para empezar. Todos juegan por turnos alrededor de esta pantalla.',
    'Just you — a solo round. Add more to play around the table.':
      'Solo tú — una partida en solitario. Añade más para jugar alrededor de la mesa.',
    'Add at least 2 players to begin.': 'Añade al menos 2 jugadores para empezar.',
    'All {n} cards are translated.': 'Las {n} cartas están traducidas.',
    '{n} translation(s) are out of date': '{n} traducción(es) están desactualizadas',
    'their English has changed since; those cards stay in English until re-translated.': 'su versión inglesa ha cambiado desde entonces; esas cartas permanecen en inglés hasta que se retraduzcan.',
    '{done} of {total} cards translated': '{done} de {total} cartas traducidas',
    'the rest are dealt in English, and scored in English.': 'el resto se reparten en inglés, y se corrigen en inglés.',
    'No questions in the bank — load a file below.': 'No hay preguntas en el banco — carga un archivo abajo.',
    '<b>{n}</b> players': '<b>{n}</b> jugadores',
    'Sound on/off': 'Sonido activado/desactivado',
    'Light or dark': 'Claro u oscuro',
    'Switch between light and dark': 'Cambiar entre claro y oscuro',
    'Toggle sound': 'Activar o desactivar el sonido',
    'End game': 'Terminar partida',
    'Table talk': 'En la mesa',
    'Challenge complete': 'Reto completado',
    'Play again': 'Jugar de nuevo',
    'Change setup': 'Cambiar configuración',
    'Language': 'Idioma',

    /* --- category & difficulty labels (config.js) --- */
    'Cardiology': 'Cardiología',
    'Neurology': 'Neurología',
    'Infectious Disease': 'Enfermedades infecciosas',
    'Gastro-Intestinal': 'Gastroenterología',
    'Nephrology': 'Nefrología',
    'Endocrinology': 'Endocrinología',
    'Emergency': 'Urgencias',
    'Cardio': 'Cardio',
    'Neuro': 'Neuro',
    'Infect': 'Infec.',
    'GIT': 'Gastro',
    'Nephro': 'Nefro',
    'Endo': 'Endo',
    'ER': 'Urg.',
    'Easy': 'Fácil',
    'Medium': 'Medio',
    'Hard': 'Difícil',
    'Very Hard': 'Muy difícil',

    /* --- challenge names & blurbs (config.js CHALLENGES) --- */
    'Triage': 'Triaje',
    'A little of everything that walks through the door.': 'Un poco de todo lo que entra por la puerta.',
    'First Opinion': 'Primera opinión',
    'Bread and butter general practice, with a cardiac twist.': 'Medicina general del día a día, con un toque cardíaco.',
    'Ward Round': 'Ronda de sala',
    'Every discipline, none of them deeply.': 'Todas las disciplinas, ninguna a fondo.',
    'The Internist': 'El internista',
    'Master the slow burners.': 'Domina los casos de evolución lenta.',
    'The Critical Care Resident': 'El residente de cuidados intensivos',
    'Everything is on fire and you are holding the extinguisher.': 'Todo está en llamas y tú tienes el extintor.',
    'Ward Cover': 'Guardia de planta',
    'Four points in every discipline. The whole hospital is yours tonight.': 'Cuatro puntos en cada disciplina. Todo el hospital es tuyo esta noche.',
    'The Diplomate': 'El especialista certificado',
    'Six points in every discipline. No shortcuts.': 'Seis puntos en cada disciplina. Sin atajos.',
    'The Referral Clinician': 'El clínico de referencia',
    'Cardiology and neurology to the hilt, with infectious disease on top. The original.':
      'Cardiología y neurología a fondo, con enfermedades infecciosas de propina. El original.',
    'One of Each': 'Un poco de todo',
    'Two points in every discipline. The whole table, same finish line.': 'Dos puntos en cada disciplina. Toda la mesa, la misma meta.',

    /* --- one-discipline targets (config.js SOLO_CHALLENGES) --- */
    'Rotation': 'Rotación',
    'A stint on one service. Long enough to find the gaps.': 'Una estancia en un solo servicio. Lo justo para ver las lagunas.',
    'The Deep Dive': 'Inmersión profunda',
    'One discipline, properly. The easy points will not carry you.': 'Una disciplina, en serio. Los puntos fáciles no bastarán.',
    'The Specialist': 'El especialista',
    'Board-certified depth in a single subject. Bring coffee.': 'Profundidad de especialista en un solo tema. Trae café.',

    /* --- js/speech.js --- */
    'This browser has no speech recognition. Chrome, Edge or Safari can do it — Firefox cannot.':
      'Este navegador no reconoce la voz. Chrome, Edge o Safari sí pueden — Firefox no.',
    'The microphone needs the game served over http://localhost — start it with “Play The Vet Rounds.command”.':
      'El micrófono exige que el juego se sirva desde http://localhost — inícialo con «Play The Vet Rounds.command».',
    'The microphone was blocked. Allow it for this page and try again.': 'Se bloqueó el micrófono. Permítelo para esta página e inténtalo de nuevo.',
    'No microphone found.': 'No se encontró ningún micrófono.',
    'The microphone stopped: {err}.': 'El micrófono se detuvo: {err}.',
    'The microphone did not start. Try again.': 'El micrófono no se inició. Inténtalo de nuevo.',

    /* --- js/game.js: table talk --- */
    'Game on. Good luck, doctors.': 'Comienza el juego. Suerte, doctores.',
    '{p} chose {value}.': '{p} eligió {value}.',
    'No questions loaded for {cat}. Choose again.': 'No hay preguntas cargadas para {cat}. Elige de nuevo.',
    '{p} used an Escape and re-rolls.': '{p} usa un escape y vuelve a tirar.',
    '{p} called a Monkey on {helper}.': '{p} llama a {helper} como mono.',
    '{p} completed their challenge!': '¡{p} completó su reto!',
    '{p} answered {n} in a row — turn passes.': '{p} respondió {n} seguidas — el turno pasa.',
    '{p} goes again — question {n} of {limit}.': '{p} sigue jugando — pregunta {n} de {limit}.',
    '{p} won {card}.': '{p} ganó {card}.',
    '{n} pts in {cat}': '{n} pts en {cat}',
    '{n} pt in {cat}': '{n} pt en {cat}',
    '{p} missed a {cat} question.': '{p} falló una pregunta de {cat}.',
    '{p} picked the right one.': '{p} eligió la correcta.',
    '{p} did not name one.': '{p} no nombró ninguna.',
    '{p} picked the wrong one.': '{p} eligió la incorrecta.',
    '{p} said it — {pct}%.': '{p} lo dijo — {pct} %.',
    '{p} answered {pct}%, needed {need}%.': '{p} respondió {pct} %, hacía falta {need} %.',
    '{p} buzzed in to steal.': '{p} pulsó para robar la carta.',
    'Nobody went for it.': 'Nadie lo intentó.',
    '{p} stole {card}!': '¡{p} robó {card}!',
    '{p} could not steal it either.': 'Tampoco pudo robarla.',
    '{p} helped, and earns a free question.': '{p} ayudó, y gana una pregunta gratis.',
    '{p}\'s hint did not land.': 'La pista de {p} no acertó.',

    /* --- js/auth.js: practice accounts --- */
    'Sign in': 'Iniciar sesión',
    'Create a practice': 'Crear una clínica',
    'Create practice': 'Crear la clínica',
    'Welcome back': 'Nos alegra verle de nuevo',
    'Sign in to reach this practice’s CPD records.':
      'Inicie sesión para acceder a los registros de FCP de la clínica.',
    'One account for the practice. Everyone’s CPD records land in the same place.':
      'Una sola cuenta para la clínica. Los registros de FCP de todos llegan al mismo sitio.',
    'Show': 'Mostrar',
    'Hide': 'Ocultar',
    'Practice name': 'Nombre de la clínica',
    'Riverside Veterinary Centre': 'Centro Veterinario Ribera',
    'Your name': 'Su nombre',
    'this is the name on your CPD records': 'es el nombre que aparecerá en sus registros de FCP',
    'Email': 'Correo electrónico',
    'Password': 'Contraseña',
    'at least 12 characters': 'al menos 12 caracteres',
    'The game itself needs no account. Signing in is what keeps CPD records together across the devices you play on.':
      'El juego en sí no necesita ninguna cuenta. Iniciar sesión es lo que mantiene juntos los registros de FCP en todos los dispositivos donde juegue.',
    'CPD records belong to a practice': 'Los registros de FCP pertenecen a una clínica',
    'A CPD record names a person, a date and the hours they earned, and it has to be the same record wherever it is opened. That needs an account, so sign in or create a practice to reach them.':
      'Un registro de FCP indica una persona, una fecha y las horas obtenidas, y debe ser el mismo registro se abra donde se abra. Eso requiere una cuenta: inicie sesión o cree una clínica para acceder a ellos.',
    'Sessions already recorded in this browser: {n}. Creating a practice saves them into it — nothing is lost.':
      'Sesiones ya registradas en este navegador: {n}. Crear una clínica las guarda en ella: no se pierde nada.',
    'The game needs no account. Only the records do.':
      'El juego no necesita cuenta. Sólo los registros la necesitan.',
    'There is no password reset yet, so keep this somewhere safe.':
      'Todavía no existe el restablecimiento de contraseña, así que guárdela en un lugar seguro.',
    'That email or password is not right.': 'Ese correo o esa contraseña no son correctos.',
    'That email address already has an account. Sign in instead.':
      'Esa dirección de correo ya tiene una cuenta. Inicie sesión.',
    'Choose a password of at least 12 characters.':
      'Elija una contraseña de al menos 12 caracteres.',
    'Could not reach the server. Your records are still saved on this device.':
      'No se pudo contactar con el servidor. Sus registros siguen guardados en este dispositivo.',
    'Practice created. Records from this device have been saved to it.':
      'Clínica creada. Los registros de este dispositivo se han guardado en ella.',
    'Signed in. Your records are syncing.':
      'Sesión iniciada. Sus registros se están sincronizando.',
    'Signed out. The records are on the practice’s account.':
      'Sesión cerrada. Los registros están en la cuenta de la clínica.',
    'Signed out, but the last save did not reach the server. The records are still on this device.':
      'Sesión cerrada, pero el último guardado no llegó al servidor. Los registros siguen en este dispositivo.',
    'Another practice’s records were on this device. They have been removed; they are safe in that practice’s own account.':
      'En este dispositivo había registros de otra clínica. Se han eliminado de aquí; están a salvo en la cuenta de esa clínica.',
    'Signed in as {name} — open your profile':
      'Sesión iniciada como {name}: abra su perfil',
    'Sign in to keep this practice’s records together':
      'Inicie sesión para mantener juntos los registros de la clínica',
    'Your profile': 'Su perfil',
    'Practice': 'Clínica',
    'Owner': 'Titular',
    'Member': 'Miembro',
    'CPD records made on this device are saved to the practice automatically.':
      'Los registros de FCP creados en este dispositivo se guardan automáticamente en la clínica.',
    'Sign out': 'Cerrar sesión',
    'Sign out of {practice}?': '¿Cerrar la sesión de {practice}?',
    'Sign out of this practice?': '¿Cerrar la sesión de esta clínica?',
    'The CPD records stay on the practice’s account. This device’s copy is saved there first and then cleared, so the next person to open the game does not see them.':
      'Los registros de FCP permanecen en la cuenta de la clínica. La copia de este dispositivo se guarda allí primero y luego se borra, para que la siguiente persona que abra el juego no la vea.',
    'Signing out…': 'Cerrando sesión…',

  });

  /* --- js/ui.js: setup panels, game screen, voice/type panel, editor --- */
  Object.assign(DICT.fr, {
    'Remove {name}': 'Retirer {name}',
    'Measured average for a 4-player game': 'Moyenne mesurée pour une partie à 4 joueurs',
    'questions': 'questions',
    'a card pays its colour': 'une carte vaut sa couleur',
    'Every player races the same goal: <b>2 points in each of the {n} disciplines</b> — one 🟡, or two 🟢. First to fill all {n} wins.':
      'Chaque joueur vise le même objectif : <b>2 points dans chacune des {n} disciplines</b> — un 🟡, ou deux 🟢. Le premier à remplir les {n} gagne.',
    'Answer into the microphone and the game scores what it heard, out of the card\'s answer. How much you have to get: {bars}. <b>{tries} tries</b> each — miss twice and the card goes up for grabs like any other miss. A true/false or a multiple choice is <b>{closed}</b>: you name one and that is your answer. The table can always overrule it.':
      'Répondez dans le micro et le jeu note ce qu’il a entendu, par rapport à la réponse de la carte. Ce qu’il faut obtenir : {bars}. <b>{tries} essais</b> chacun — ratez deux fois et la carte est à prendre, comme n’importe quelle carte manquée. Un vrai/faux ou un choix multiple, c’est <b>{closed}</b> : vous en nommez un et c’est votre réponse. La table peut toujours annuler.',
    'Your full <b>Notion bank</b> — {n} questions across all {cats} disciplines, difficulty taken from your colour coding. <span class="ok">Ready.</span>':
      'Votre banque <b>Notion</b> complète — {n} questions dans les {cats} disciplines, difficulté reprise de votre code couleur. <span class="ok">Prête.</span>',
    'Running on the built-in <b>sample bank</b> ({n} questions). The Notion export is missing — check <code>js/questions.js</code>.':
      'Fonctionne avec la <b>banque d’exemple</b> intégrée ({n} questions). L’export Notion est introuvable — vérifiez <code>js/questions.js</code>.',
    'Loaded from <b>{src}</b> ({n} questions). <span class="ok">Ready.</span>': 'Chargée depuis <b>{src}</b> ({n} questions). <span class="ok">Prête.</span>',
    '{n} players. Everyone plays around this one screen, taking turns.': '{n} joueurs. Tout le monde joue à tour de rôle autour de cet écran.',
    '🔥 On a roll — question {n} of {limit}': '🔥 En pleine série — question {n} sur {limit}',
    'Still you — you earned another': 'Encore vous — vous en avez gagné une autre',
    'Round {n} · it\'s your turn': 'Manche {n} · c’est votre tour',
    'Get this one too and {rest}.': 'Réussissez celle-ci aussi et {rest}.',
    'you go again': 'vous rejouez',
    'you still hand over — {limit} in a row is the cap': 'vous passez quand même la main — {limit} d’affilée, c’est la limite',
    'Throw both dice to see what you\'re up against.': 'Lancez les deux dés pour voir ce qui vous attend.',
    'Throw the difficulty die — the discipline is already settled.': 'Lancez le dé de difficulté — la discipline est déjà fixée.',
    'Throw the dice': 'Lancer les dés',
    'Throw the die': 'Lancer le dé',
    'Monkey reward — free question': 'Récompense singe — question gratuite',
    'You helped. Now claim your card.': 'Vous avez aidé. Réclamez votre carte.',
    'No dice. Pick <b>any</b> category and <b>any</b> difficulty you like.': 'Pas de dés. Choisissez <b>n’importe quelle</b> discipline et <b>n’importe quelle</b> difficulté.',
    'No dice. Pick <b>any</b> difficulty you like.': 'Pas de dés. Choisissez <b>n’importe quelle</b> difficulté.',
    'Choose my card': 'Choisir ma carte',
    '{p} is rolling…': '{p} lance les dés…',
    'Your choice': 'Votre choix',
    'Pick any discipline.': 'Choisissez n’importe quelle discipline.',
    'The category die landed on <b>choose</b>. Pick your discipline.': 'Le dé de catégorie est tombé sur <b>choix</b>. Choisissez votre discipline.',
    'you need <b style="color:{color}">{n} more points</b> there. How greedy are you?': 'vous avez besoin de <b style="color:{color}">{n} points de plus</b> ici. À quel point êtes-vous gourmand ?',
    'you need <b style="color:{color}">{n} more point</b> there. How greedy are you?': 'vous avez besoin de <b style="color:{color}">{n} point de plus</b> ici. À quel point êtes-vous gourmand ?',
    'already banked. Nothing to win here — play it for the sport.': 'déjà acquis. Rien à gagner ici — jouez-la pour le sport.',
    'finishes it': 'termine le défi',
    '{n} left': '{n} restantes',
    '{p} draws': '{p} tire une carte',
    'Draw the question': 'Tirer la question',
    'Escape': 'Échappatoire',
    'Up for grabs!': 'À prendre !',
    '<b>{p}</b> missed it. Who buzzed in first? Get it right and the card is yours.': '<b>{p}</b> l’a manquée. Qui a buzzé en premier ? Trouvez la bonne réponse et la carte est à vous.',
    'Nobody went for it →': 'Personne n’a tenté sa chance →',
    'Call a Monkey': 'Appeler un singe',
    'Who do you want a hint from? If their hint lands, <b>they</b> get a free question afterwards.':
      'À qui voulez-vous demander un indice ? Si son indice porte ses fruits, <b>il ou elle</b> gagne une question gratuite ensuite.',
    'Never mind': 'Laisser tomber',
    'Did {p} help?': 'Est-ce que {p} a aidé ?',
    'The table decides. A hint that genuinely got {p} there earns {helper} a free question of their own choosing, right now.':
      'La table décide. Un indice qui a vraiment aidé {p} à trouver la réponse fait gagner à {helper} une question gratuite de son choix, tout de suite.',
    'Yes — they earned it': 'Oui — c’est mérité',
    'No, not really': 'Non, pas vraiment',
    '+{n} points!': '+{n} points !',
    '+{n} point!': '+{n} point !',
    '{p} keeps the dice — question {n} of {limit}.': '{p} garde les dés — question {n} sur {limit}.',
    '{limit} in a row — that\'s the limit. Turn passes.': '{limit} d’affilée — c’est la limite. Le tour passe.',
    '{p} stole it!': '{p} l’a volée !',
    '{p} missed, and the table pounced.': '{p} l’a manquée, et la table a bondi.',
    'Nobody got it': 'Personne ne l’a eue',
    '{p} could not steal it either — the card goes back in the deck.': '{p} n’a pas réussi à la voler non plus — la carte retourne dans le paquet.',
    'No card this time': 'Pas de carte cette fois',
    '{p} keeps their helps but leaves empty-handed.': '{p} garde ses aides mais repart les mains vides.',
    'Keep going: {name} →': 'On continue : {name} →',
    'Next: {name} →': 'Suivant : {name} →',
    'Die N-1 · Category': 'Dé N-1 · Catégorie',
    'Die N-2 · Difficulty': 'Dé N-2 · Difficulté',
    'Tonight · Discipline': 'Ce soir · Discipline',
    'no dice': 'sans dé',
    'YOUR CHOICE': 'VOTRE CHOIX',
    'pick anything': 'choisissez ce que vous voulez',
    'Overrule: stolen': 'Annuler : volée',
    'Stolen — {name} takes the card': 'Volée — {name} prend la carte',
    'Overrule: missed': 'Annuler : manquée',
    'Missed it too': 'Manquée aussi',
    'Overrule: got it': 'Annuler : réussie',
    'Got it': 'Réussi',
    'I don\'t know': 'Je ne sais pas',
    'I was wrong': 'J\'avais tort',
    'Monkey': 'Singe',
    'Monkey reward': 'Récompense singe',
    'Streak {n}/{limit}': 'Série {n}/{limit}',
    'Steal': 'Vol',
    'Image for this question': 'Image pour cette question',
    '<b>{name}</b> has been called in for a hint — talk it through out loud.': '<b>{name}</b> a été appelé en renfort pour un indice — discutez-en à voix haute.',
    '<b>{holder}</b> missed it. <b>{stealer}</b> buzzed in — same question, {tries}, no helps.':
      '<b>{holder}</b> l’a manquée. <b>{stealer}</b> a buzzé — même question, {tries}, sans aide.',
    'Reveals the answer to everyone — no steal after this': 'Révèle la réponse à tout le monde — plus de vol possible après ça',
    'Show answer': 'Voir la réponse',
    'Nothing was heard. Try again.': 'Rien n’a été entendu. Réessayez.',
    'one shot': 'un seul essai',
    '{n} tries': '{n} essais',
    '{dot} say <b style="color:{color}">true or false</b>': '{dot} dites <b style="color:{color}">vrai ou faux</b>',
    '{dot} name <b style="color:{color}">one option</b>': '{dot} nommez <b style="color:{color}">une option</b>',
    '{dot} needs <b style="color:{color}">{pct}</b> of the answer': '{dot} il faut <b style="color:{color}">{pct}</b> de la réponse',
    'no tries left': 'plus d’essais',
    'try {n} of {total}': 'essai {n} sur {total}',
    'Type the answer instead, or judge it by hand below.': 'Tapez la réponse à la place, ou jugez-la à la main ci-dessous.',
    'listening…': 'écoute en cours…',
    'Done — score it': 'Terminé — noter',
    /* --- the option buttons --- */
    'True': 'Vrai',
    'False': 'Faux',
    'The card goes up for grabs.': 'La carte est à prendre.',
    'That is a miss.': 'C’est un échec.',
    'Only one option was left — nothing to steal.': 'Il ne restait qu’une option — rien à voler.',
    'picked: “{text}”': 'choisi : « {text} »',
    'This card is answered with <b>True / False</b> buttons — read off the verdict the answer starts with.':
      'Cette carte se répond avec les boutons <b>Vrai / Faux</b>, d’après le verdict par lequel commence la réponse.',
    'This card is answered with <b>option buttons</b>, read out of the question text itself. Edit the options there and the buttons follow.':
      'Cette carte se répond avec des <b>boutons d’options</b>, lus dans le texte même de la question. Modifiez-y les options et les boutons suivront.',
    '✓ That is the one': '✓ C’est la bonne réponse',
    'That is not the one': 'Ce n’est pas la bonne réponse',
    'Neither true nor false was heard': 'Ni vrai ni faux n’a été entendu',
    'That did not name one of the options': 'Aucune des options n’a été nommée',
    '✓ That\'s it — <b>{pct}</b>': '✓ C’est ça — <b>{pct}</b>',
    'On the right track, but not precise enough — <b>{pct}</b>': 'Sur la bonne voie, mais pas assez précis — <b>{pct}</b>',
    'That\'s not the answer — <b>{pct}</b>': 'Ce n’est pas la réponse — <b>{pct}</b>',
    'Booking the card…': 'Enregistrement de la carte…',
    'Out of tries — that is a miss.': 'Plus d’essais — c’est un échec.',
    'Out of tries — the card goes up for grabs.': 'Plus d’essais — la carte est à prendre.',
    '{n} try left. Say it again, more precisely.': '{n} essai restant. Redites-le, plus précisément.',
    'the bar for this colour': 'le seuil pour cette couleur',
    'heard: “{text}”': 'entendu : « {text} »',
    'Try again': 'Réessayer',
    'One shot on a true or false — tap it above, say the one you mean, or type it below.': 'Un seul essai pour un vrai ou faux — dites celui que vous pensez, ou tapez-le ci-dessous.',
    'One shot on a multiple choice — tap it above, name the option or its letter, or type it below.': 'Un seul essai pour un choix multiple — nommez l’option, sa lettre, ou tapez-la ci-dessous.',
    'Say it in your own words, or type it — the game scores whichever you give it against the card.':
      'Dites-le avec vos propres mots, ou tapez-le — le jeu note ce que vous lui donnez par rapport à la carte.',
    'Answer out loud': 'Répondre à voix haute',
    'or': 'ou',
    'Type your answer…': 'Tapez votre réponse…',
    'Submit': 'Valider',
    'Answer': 'Réponse',
    'Fix this card': 'Corriger cette carte',
    'edited': 'modifiée',
    'Correct this question, answer or tags': 'Corriger cette question, la réponse ou les tags',
    'Close': 'Fermer',
    'This card is <b>retired</b> — it will not be dealt again. Revert to put it back.':
      'Cette carte est <b>retirée</b> — elle ne sera plus distribuée. Annulez pour la remettre en jeu.',
    'Question': 'Question',
    'Explanation': 'Explication',
    'optional — shown under the answer': 'facultatif — affiché sous la réponse',
    'Accepted out loud': 'Accepté à voix haute',
    'optional — what counts as saying it, several answers separated by /': 'facultatif — ce qui compte comme l’avoir dit, plusieurs réponses séparées par /',
    'Discipline': 'Discipline',
    'Difficulty': 'Difficulté',
    'This is a multiple-choice card — its options are left as they are.': 'C’est une carte à choix multiple — ses options restent telles quelles.',
    'Saved to <code>data/corrections.json</code> next to the game, on top of the Notion bank. Re-exporting from Notion keeps every fix.':
      'Enregistrée dans <code>data/corrections.json</code> à côté du jeu, par-dessus la banque Notion. Une nouvelle exportation depuis Notion conserve toutes les corrections.',
    'Retire this card': 'Retirer cette carte',
    'Revert to original': 'Revenir à l’original',
    'Cancel': 'Annuler',
    'Save correction': 'Enregistrer la correction',
    'Both a question and an answer are needed.': 'Il faut à la fois une question et une réponse.',
    'Retire this card? It stays in your bank file but is never dealt again.': 'Retirer cette carte ? Elle reste dans votre fichier de banque mais ne sera plus jamais distribuée.',
    '✓ Saved to data/corrections.json': '✓ Enregistrée dans data/corrections.json',
    'Saved in this browser only — start the game with “Play The Vet Rounds.command” to write corrections to disk.':
      'Enregistrée dans ce navigateur seulement — démarrez le jeu avec « Play The Vet Rounds.command » pour écrire les corrections sur le disque.',
    'stealing': 'vol en cours',
    'free question': 'question gratuite',
    'streak {n}/{limit} · {c}/{a} correct': 'série {n}/{limit} · {c}/{a} correctes',
    'now playing · {c}/{a} correct': 'en train de jouer · {c}/{a} correctes',
    'Challenge': 'Défi',
    'Player': 'Joueur',
    'Points': 'Points',
    'Correct': 'Correctes',
    'Helps left': 'Aides restantes',
    'completed <b>{name}</b> in {n} round — {c}/{a} correct': 'a terminé <b>{name}</b> en {n} manche — {c}/{a} correctes',
    'completed <b>{name}</b> in {n} rounds — {c}/{a} correct': 'a terminé <b>{name}</b> en {n} manches — {c}/{a} correctes',
    'End this game and go back to setup?': 'Terminer cette partie et revenir à la configuration ?',
    'No usable questions found. Each row needs a category, a difficulty and a question.':
      'Aucune question utilisable trouvée. Chaque ligne a besoin d’une catégorie, d’une difficulté et d’une question.',
  });

  Object.assign(DICT.es, {
    'Remove {name}': 'Eliminar a {name}',
    'Measured average for a 4-player game': 'Media medida para una partida de 4 jugadores',
    'questions': 'preguntas',
    'a card pays its colour': 'una carta vale su color',
    'Every player races the same goal: <b>2 points in each of the {n} disciplines</b> — one 🟡, or two 🟢. First to fill all {n} wins.':
      'Cada jugador persigue el mismo objetivo: <b>2 puntos en cada una de las {n} disciplinas</b> — un 🟡, o dos 🟢. El primero en completar las {n} gana.',
    'Answer into the microphone and the game scores what it heard, out of the card\'s answer. How much you have to get: {bars}. <b>{tries} tries</b> each — miss twice and the card goes up for grabs like any other miss. A true/false or a multiple choice is <b>{closed}</b>: you name one and that is your answer. The table can always overrule it.':
      'Responde al micrófono y el juego puntúa lo que oyó, según la respuesta de la carta. Lo que hay que conseguir: {bars}. <b>{tries} intentos</b> cada uno — falla dos veces y la carta queda libre, como cualquier otro fallo. Un verdadero/falso o una opción múltiple es <b>{closed}</b>: nombras una y esa es tu respuesta. La mesa siempre puede anular el veredicto.',
    'Your full <b>Notion bank</b> — {n} questions across all {cats} disciplines, difficulty taken from your colour coding. <span class="ok">Ready.</span>':
      'Tu <b>banco de Notion</b> completo — {n} preguntas en las {cats} disciplinas, dificultad tomada de tu código de colores. <span class="ok">Listo.</span>',
    'Running on the built-in <b>sample bank</b> ({n} questions). The Notion export is missing — check <code>js/questions.js</code>.':
      'Funcionando con el <b>banco de ejemplo</b> integrado ({n} preguntas). Falta la exportación de Notion — revisa <code>js/questions.js</code>.',
    'Loaded from <b>{src}</b> ({n} questions). <span class="ok">Ready.</span>': 'Cargado desde <b>{src}</b> ({n} preguntas). <span class="ok">Listo.</span>',
    '{n} players. Everyone plays around this one screen, taking turns.': '{n} jugadores. Todos juegan por turnos alrededor de esta pantalla.',
    '🔥 On a roll — question {n} of {limit}': '🔥 En racha — pregunta {n} de {limit}',
    'Still you — you earned another': 'Sigues tú — te has ganado otra',
    'Round {n} · it\'s your turn': 'Ronda {n} · es tu turno',
    'Get this one too and {rest}.': 'Acierta esta también y {rest}.',
    'you go again': 'sigues jugando',
    'you still hand over — {limit} in a row is the cap': 'aun así cedes el turno — {limit} seguidas es el límite',
    'Throw both dice to see what you\'re up against.': 'Tira los dos dados para ver a qué te enfrentas.',
    'Throw the difficulty die — the discipline is already settled.': 'Tira el dado de dificultad — la disciplina ya está decidida.',
    'Throw the dice': 'Tirar los dados',
    'Throw the die': 'Tirar el dado',
    'Monkey reward — free question': 'Recompensa de mono — pregunta gratis',
    'You helped. Now claim your card.': 'Ayudaste. Ahora reclama tu carta.',
    'No dice. Pick <b>any</b> category and <b>any</b> difficulty you like.': 'Sin dados. Elige <b>cualquier</b> categoría y <b>cualquier</b> dificultad.',
    'No dice. Pick <b>any</b> difficulty you like.': 'Sin dados. Elige <b>cualquier</b> dificultad.',
    'Choose my card': 'Elegir mi carta',
    '{p} is rolling…': '{p} está tirando los dados…',
    'Your choice': 'Tu elección',
    'Pick any discipline.': 'Elige cualquier disciplina.',
    'The category die landed on <b>choose</b>. Pick your discipline.': 'El dado de categoría cayó en <b>elegir</b>. Elige tu disciplina.',
    'you need <b style="color:{color}">{n} more points</b> there. How greedy are you?': 'necesitas <b style="color:{color}">{n} puntos más</b> ahí. ¿Cuánto quieres arriesgar?',
    'you need <b style="color:{color}">{n} more point</b> there. How greedy are you?': 'necesitas <b style="color:{color}">{n} punto más</b> ahí. ¿Cuánto quieres arriesgar?',
    'already banked. Nothing to win here — play it for the sport.': 'ya conseguido. Nada que ganar aquí — juégala por diversión.',
    'finishes it': 'completa el reto',
    '{n} left': 'quedan {n}',
    '{p} draws': '{p} roba una carta',
    'Draw the question': 'Sacar la pregunta',
    'Escape': 'Escape',
    'Up for grabs!': '¡Libre para todos!',
    '<b>{p}</b> missed it. Who buzzed in first? Get it right and the card is yours.': '<b>{p}</b> la falló. ¿Quién pulsó primero? Acierta y la carta es tuya.',
    'Nobody went for it →': 'Nadie lo intentó →',
    'Call a Monkey': 'Llamar a un mono',
    'Who do you want a hint from? If their hint lands, <b>they</b> get a free question afterwards.':
      '¿A quién le pides una pista? Si su pista funciona, <b>esa persona</b> gana una pregunta gratis después.',
    'Never mind': 'Déjalo',
    'Did {p} help?': '¿Ayudó {p}?',
    'The table decides. A hint that genuinely got {p} there earns {helper} a free question of their own choosing, right now.':
      'La mesa decide. Una pista que de verdad ayudó a {p} a llegar hasta ahí le da a {helper} una pregunta gratis de su elección, ahora mismo.',
    'Yes — they earned it': 'Sí — se lo ganó',
    'No, not really': 'No, la verdad que no',
    '+{n} points!': '¡+{n} puntos!',
    '+{n} point!': '¡+{n} punto!',
    '{p} keeps the dice — question {n} of {limit}.': '{p} conserva los dados — pregunta {n} de {limit}.',
    '{limit} in a row — that\'s the limit. Turn passes.': '{limit} seguidas — ese es el límite. El turno pasa.',
    '{p} stole it!': '¡{p} la robó!',
    '{p} missed, and the table pounced.': '{p} falló, y la mesa se abalanzó.',
    'Nobody got it': 'Nadie la acertó',
    '{p} could not steal it either — the card goes back in the deck.': '{p} tampoco pudo robarla — la carta vuelve al mazo.',
    'No card this time': 'Sin carta esta vez',
    '{p} keeps their helps but leaves empty-handed.': '{p} conserva sus ayudas pero se va con las manos vacías.',
    'Keep going: {name} →': 'Seguimos: {name} →',
    'Next: {name} →': 'Siguiente: {name} →',
    'Die N-1 · Category': 'Dado N-1 · Categoría',
    'Die N-2 · Difficulty': 'Dado N-2 · Dificultad',
    'Tonight · Discipline': 'Esta noche · Disciplina',
    'no dice': 'sin dado',
    'YOUR CHOICE': 'TU ELECCIÓN',
    'pick anything': 'elige lo que quieras',
    'Overrule: stolen': 'Anular: robada',
    'Stolen — {name} takes the card': 'Robada — {name} se lleva la carta',
    'Overrule: missed': 'Anular: fallada',
    'Missed it too': 'También la falló',
    'Overrule: got it': 'Anular: acertada',
    'Got it': 'Acertó',
    'I don\'t know': 'No lo sé',
    'I was wrong': 'Me equivoqué',
    'Monkey': 'Mono',
    'Monkey reward': 'Recompensa de mono',
    'Streak {n}/{limit}': 'Racha {n}/{limit}',
    'Steal': 'Robo',
    'Image for this question': 'Imagen para esta pregunta',
    '<b>{name}</b> has been called in for a hint — talk it through out loud.': '<b>{name}</b> fue llamado para dar una pista — coméntenlo en voz alta.',
    '<b>{holder}</b> missed it. <b>{stealer}</b> buzzed in — same question, {tries}, no helps.':
      '<b>{holder}</b> la falló. <b>{stealer}</b> pulsó — misma pregunta, {tries}, sin ayudas.',
    'Reveals the answer to everyone — no steal after this': 'Revela la respuesta a todos — ya no se puede robar después de esto',
    'Show answer': 'Ver la respuesta',
    'Nothing was heard. Try again.': 'No se oyó nada. Inténtalo de nuevo.',
    'one shot': 'un solo intento',
    '{n} tries': '{n} intentos',
    '{dot} say <b style="color:{color}">true or false</b>': '{dot} di <b style="color:{color}">verdadero o falso</b>',
    '{dot} name <b style="color:{color}">one option</b>': '{dot} nombra <b style="color:{color}">una opción</b>',
    '{dot} needs <b style="color:{color}">{pct}</b> of the answer': '{dot} hace falta <b style="color:{color}">{pct}</b> de la respuesta',
    'no tries left': 'sin intentos restantes',
    'try {n} of {total}': 'intento {n} de {total}',
    'Type the answer instead, or judge it by hand below.': 'Escribe la respuesta en su lugar, o júzgala a mano abajo.',
    'listening…': 'escuchando…',
    'Done — score it': 'Listo — puntuar',
    /* --- the option buttons --- */
    'True': 'Verdadero',
    'False': 'Falso',
    'The card goes up for grabs.': 'La carta queda libre.',
    'That is a miss.': 'Eso es un fallo.',
    'Only one option was left — nothing to steal.': 'Solo quedaba una opción — nada que robar.',
    'picked: “{text}”': 'elegido: «{text}»',
    'This card is answered with <b>True / False</b> buttons — read off the verdict the answer starts with.':
      'Esta carta se responde con los botones <b>Verdadero / Falso</b>, según el veredicto con el que empieza la respuesta.',
    'This card is answered with <b>option buttons</b>, read out of the question text itself. Edit the options there and the buttons follow.':
      'Esta carta se responde con <b>botones de opción</b>, leídos del propio texto de la pregunta. Edita ahí las opciones y los botones las siguen.',
    '✓ That is the one': '✓ Esa es la correcta',
    'That is not the one': 'Esa no es la correcta',
    'Neither true nor false was heard': 'No se oyó ni verdadero ni falso',
    'That did not name one of the options': 'Eso no nombró ninguna de las opciones',
    '✓ That\'s it — <b>{pct}</b>': '✓ Eso es — <b>{pct}</b>',
    'On the right track, but not precise enough — <b>{pct}</b>': 'Vas por buen camino, pero no es lo bastante preciso — <b>{pct}</b>',
    'That\'s not the answer — <b>{pct}</b>': 'Esa no es la respuesta — <b>{pct}</b>',
    'Booking the card…': 'Registrando la carta…',
    'Out of tries — that is a miss.': 'Sin intentos — eso es un fallo.',
    'Out of tries — the card goes up for grabs.': 'Sin intentos — la carta queda libre.',
    '{n} try left. Say it again, more precisely.': 'Queda {n} intento. Dilo de nuevo, con más precisión.',
    'the bar for this colour': 'el umbral para este color',
    'heard: “{text}”': 'se oyó: «{text}»',
    'Try again': 'Intentar de nuevo',
    'One shot on a true or false — tap it above, say the one you mean, or type it below.': 'Un solo intento para verdadero o falso — di el que crees, o escríbelo abajo.',
    'One shot on a multiple choice — tap it above, name the option or its letter, or type it below.': 'Un solo intento para una opción múltiple — nombra la opción, su letra, o escríbela abajo.',
    'Say it in your own words, or type it — the game scores whichever you give it against the card.':
      'Dilo con tus propias palabras, o escríbelo — el juego puntúa lo que le des frente a la carta.',
    'Answer out loud': 'Responder en voz alta',
    'or': 'o',
    'Type your answer…': 'Escribe tu respuesta…',
    'Submit': 'Enviar',
    'Answer': 'Respuesta',
    'Fix this card': 'Corregir esta carta',
    'edited': 'editada',
    'Correct this question, answer or tags': 'Corregir esta pregunta, la respuesta o las etiquetas',
    'Close': 'Cerrar',
    'This card is <b>retired</b> — it will not be dealt again. Revert to put it back.':
      'Esta carta está <b>retirada</b> — no volverá a salir. Revierte para devolverla al juego.',
    'Question': 'Pregunta',
    'Explanation': 'Explicación',
    'optional — shown under the answer': 'opcional — se muestra bajo la respuesta',
    'Accepted out loud': 'Aceptado en voz alta',
    'optional — what counts as saying it, several answers separated by /': 'opcional — qué cuenta como decirlo, varias respuestas separadas por /',
    'Discipline': 'Disciplina',
    'Difficulty': 'Dificultad',
    'This is a multiple-choice card — its options are left as they are.': 'Esta es una carta de opción múltiple — sus opciones se dejan tal cual.',
    'Saved to <code>data/corrections.json</code> next to the game, on top of the Notion bank. Re-exporting from Notion keeps every fix.':
      'Guardada en <code>data/corrections.json</code> junto al juego, por encima del banco de Notion. Volver a exportar desde Notion conserva todas las correcciones.',
    'Retire this card': 'Retirar esta carta',
    'Revert to original': 'Volver al original',
    'Cancel': 'Cancelar',
    'Save correction': 'Guardar corrección',
    'Both a question and an answer are needed.': 'Hace falta tanto una pregunta como una respuesta.',
    'Retire this card? It stays in your bank file but is never dealt again.': '¿Retirar esta carta? Se queda en tu archivo de banco pero nunca se volverá a repartir.',
    '✓ Saved to data/corrections.json': '✓ Guardada en data/corrections.json',
    'Saved in this browser only — start the game with “Play The Vet Rounds.command” to write corrections to disk.':
      'Guardada solo en este navegador — inicia el juego con «Play The Vet Rounds.command» para escribir las correcciones en el disco.',
    'stealing': 'robando',
    'free question': 'pregunta gratis',
    'streak {n}/{limit} · {c}/{a} correct': 'racha {n}/{limit} · {c}/{a} correctas',
    'now playing · {c}/{a} correct': 'jugando ahora · {c}/{a} correctas',
    'Challenge': 'Reto',
    'Player': 'Jugador',
    'Points': 'Puntos',
    'Correct': 'Correctas',
    'Helps left': 'Ayudas restantes',
    'completed <b>{name}</b> in {n} round — {c}/{a} correct': 'completó <b>{name}</b> en {n} ronda — {c}/{a} correctas',
    'completed <b>{name}</b> in {n} rounds — {c}/{a} correct': 'completó <b>{name}</b> en {n} rondas — {c}/{a} correctas',
    'End this game and go back to setup?': '¿Terminar esta partida y volver a la configuración?',
    'No usable questions found. Each row needs a category, a difficulty and a question.':
      'No se encontraron preguntas utilizables. Cada fila necesita una categoría, una dificultad y una pregunta.',
  });


  /* =========================================================
     CPD RECORDS — js/outcomes.js, js/cpd.js, js/cpd-ui.js and
     the three document screens in index.html. The learning
     outcome statements are translated in full: the whole point
     of a stated, measurable objective is that the person being
     assessed can read it.
     ========================================================= */

  Object.assign(DICT.fr, {
    /* --- entry points & attendance --- */
    '📋 CPD records': '📋 Attestations de formation',
    '📋 Create CPD records': '📋 Créer les attestations',
    'Before the records are made': 'Avant de créer les attestations',
    'Who took part?': 'Qui a participé ?',
    'Each person taps their own name. A record is still produced for anyone who does not, marked as unconfirmed — nobody is quietly dropped from a session they sat through.':
      'Chaque personne touche son propre nom. Une attestation est tout de même produite pour ceux qui ne le font pas, marquée comme non confirmée — personne n’est discrètement retiré d’une séance à laquelle il a assisté.',
    'Skip — no records this time': 'Passer — pas d’attestations cette fois',
    'Create the records': 'Créer les attestations',
    'Create the records ({n} of {all} confirmed)': 'Créer les attestations ({n} sur {all} confirmés)',
    'I took part in this session': 'J’ai participé à cette séance',
    'Tap to confirm': 'Touchez pour confirmer',
    '{n} questions faced': '{n} questions posées',
    '{activity} · {date} · {mins} minutes · session <b>{id}</b>': '{activity} · {date} · {mins} minutes · séance <b>{id}</b>',

    /* --- ending a game --- */
    'End the session': 'Terminer la séance',
    '{n} questions have been answered. Records can be produced for everyone who took part — it takes one tap each.':
      '{n} questions ont été posées. Des attestations peuvent être produites pour tous les participants — il suffit d’une touche chacun.',
    'End without records': 'Terminer sans attestations',
    'Keep playing': 'Continuer à jouer',
    'End and create records': 'Terminer et créer les attestations',

    /* --- the record document --- */
    'Session records': 'Attestations de la séance',
    '{date} · {mins} minutes · {n} participants · session <b>{id}</b>': '{date} · {mins} minutes · {n} participants · séance <b>{id}</b>',
    'Printing produces one page per participant. Choose “Save as PDF” in the print dialog to file the pack electronically.':
      'L’impression produit une page par participant. Choisissez « Enregistrer en PDF » dans la boîte de dialogue d’impression pour archiver le dossier au format électronique.',
    'Print / Save as PDF': 'Imprimer / Enregistrer en PDF',
    'this one': 'celle-ci',
    'Record': 'Attestation',
    'issued {stamp}': 'émise le {stamp}',
    'Continuing professional development — record of participation': 'Formation continue — attestation de participation',
    'Participant': 'Participant',
    'Attendance': 'Présence',
    'Self-confirmed by the participant at {stamp}': 'Confirmée par le participant lui-même le {stamp}',
    'Not confirmed by the participant at the end of the session': 'Non confirmée par le participant à la fin de la séance',
    'Activity': 'Activité',
    'Type of activity': 'Type d’activité',
    'Structured group learning, facilitated, in practice — question-and-answer format across seven clinical disciplines at four levels of difficulty':
      'Formation collective structurée, animée, en clinique — format questions-réponses couvrant sept disciplines cliniques à quatre niveaux de difficulté',
    'Date': 'Date',
    'Time': 'Horaire',
    'Duration': 'Durée',
    '{mins} minutes of elapsed session time': '{mins} minutes de séance effectivement écoulées',
    'Questions faced': 'Questions posées',
    '{n} answered correctly': '{n} réponses correctes',
    'Disciplines covered': 'Disciplines couvertes',
    'none — this participant did not face a question': 'aucune — ce participant n’a pas eu de question',
    'Learning outcomes engaged': 'Objectifs pédagogiques travaillés',
    '{n} of {all}': '{n} sur {all}',
    'Session reference': 'Référence de la séance',
    'What was covered': 'Ce qui a été couvert',
    'Total': 'Total',
    'Read as answered correctly / faced. Difficulty is the level the question was set at, not a mark awarded.':
      'À lire comme réponses correctes / questions posées. La difficulté est le niveau auquel la question a été posée, et non une note attribuée.',
    'Questions not answered correctly': 'Questions sans réponse correcte',
    'The specific content behind the reflection below. These are the questions this participant did not answer correctly on the night.':
      'Le contenu précis sur lequel porte la réflexion ci-dessous. Ce sont les questions auxquelles ce participant n’a pas répondu correctement ce soir-là.',
    'own turn': 'son tour',
    'steal attempt': 'tentative de vol',
    'bonus question': 'question bonus',
    'Reflection': 'Réflexion',
    'Reflection last edited {stamp}.': 'Réflexion modifiée pour la dernière fois le {stamp}.',
    'This draft was generated from this participant\'s own answers. It is theirs to edit — the record id, the timestamps and every figure above are not editable.':
      'Ce brouillon a été généré à partir des réponses de ce participant. Il lui appartient de le modifier — l’identifiant de l’attestation, les horodatages et tous les chiffres ci-dessus ne sont pas modifiables.',

    /* --- the reflection draft itself --- */
    '{list} and {last}': '{list} et {last}',
    ', and ': ', et ',
    'no discipline': 'aucune discipline',
    'What went well: {text}.': 'Ce qui a bien marché : {text}.',
    '{n} colleague': '{n} collègue',
    '{n} colleagues': '{n} collègues',
    '{h} hour': '{h} heure',
    '{h} hours': '{h} heures',
    'I answered everything I was asked in {disciplines}': 'j’ai répondu à toutes les questions posées en {disciplines}',
    'Where the gaps were: {summary}.': 'Là où étaient les lacunes : {summary}.',
    '{cat} ({correct} of {faced})': '{cat} ({correct} sur {faced})',
    'The specific things I could not answer were:': 'Les points précis auxquels je n’ai pas su répondre :',
    '  • {topic} — {cat}, {band}': '  • {topic} — {cat}, {band}',
    '  • …and {n} more, listed in full above.': '  • …et {n} autres, détaillées ci-dessus.',

    /* --- the dashboard --- */
    'Dashboard': 'Tableau de bord',
    'Back to setup': 'Retour à la configuration',
    'Practice CPD': 'Formation continue de la clinique',
    'Who did what, and for how long': 'Qui a fait quoi, et pendant combien de temps',
    'Every session played on this machine, and every record it produced.': 'Toutes les séances jouées sur cet ordinateur, et toutes les attestations produites.',
    'All records (JSON)': 'Toutes les attestations (JSON)',
    'Export the lot (CSV)': 'Tout exporter (CSV)',
    'Year': 'Année',
    'All years': 'Toutes les années',
    'people': 'personnes',
    'sessions': 'séances',
    'CPD hours across the team': 'heures de formation, toute l’équipe',
    'records issued': 'attestations émises',
    'No sessions recorded yet. Play a game, confirm who took part at the end, and the records land here.':
      'Aucune séance enregistrée pour l’instant. Jouez une partie, confirmez qui a participé à la fin, et les attestations apparaîtront ici.',
    'Hours per person': 'Heures par personne',
    'all time': 'depuis le début',
    'Person': 'Personne',
    'Sessions': 'Séances',
    'Hours': 'Heures',
    'Questions': 'Questions',
    'Outcomes': 'Objectifs',
    'Last attended': 'Dernière participation',
    '{n} of their records were never confirmed by them': '{n} de ses attestations n’ont jamais été confirmées par lui',
    'Records': 'Attestations',
    'People are matched by the name typed at setup. Type it the same way each time and the hours add up; type “A. Patel” one week and “Anita Patel” the next and they will not.':
      'Les personnes sont identifiées par le nom saisi à la configuration. Saisissez-le de la même façon à chaque fois et les heures s’additionnent ; saisissez « A. Patel » une semaine et « Anita Patel » la suivante et elles ne s’additionneront pas.',
    'Took part': 'Participants',
    'Confirmed': 'Confirmés',
    'Session': 'Séance',
    'Open': 'Ouvrir',
    'The learning outcomes': 'Les objectifs pédagogiques',
    '{n} statements': '{n} énoncés',
    'Personal CPD pack': 'Dossier de formation personnel',
    '{n} sessions · {hours} hours recorded': '{n} séances · {hours} heures enregistrées',
    '✓ Saved to data/cpd-sessions.json': '✓ Enregistré dans data/cpd-sessions.json',
    'Saved in this browser only — start the game with “Play The Vet Rounds.command” to write records to disk.':
      'Enregistré uniquement dans ce navigateur — lancez le jeu avec « Play The Vet Rounds.command » pour écrire les attestations sur le disque.',

    /* --- the bands --- */
    'Recall and recognise': 'Connaître et reconnaître',
    'Apply': 'Appliquer',
    'Differentiate': 'Différencier',
    'Critically appraise': 'Évaluer de façon critique',
    'Knowledge': 'Connaissance',
    'Application': 'Application',
    'Analysis': 'Analyse',
    'Evaluation': 'Évaluation',
    'By taking part in this activity, the participant has engaged with the following stated learning outcomes. On completion, the participant will be better able to:':
      'En participant à cette activité, le participant a travaillé les objectifs pédagogiques énoncés ci-dessous. À l’issue de celle-ci, le participant sera davantage en mesure de :',

    /* --- the 28 learning outcomes --- */
    'Recall the normal structure, function and auscultatory landmarks of the canine and feline heart, and recognise the presenting signs of congestive heart failure.':
      'Rappeler la structure, la fonction et les foyers d’auscultation normaux du cœur du chien et du chat, et reconnaître les signes d’appel de l’insuffisance cardiaque congestive.',
    'Apply current staging and first-line management to degenerative mitral valve disease and feline cardiomyopathy, selecting appropriate diagnostics and interpreting routine thoracic radiographs and ECG traces.':
      'Appliquer la classification et la prise en charge de première intention de la maladie valvulaire mitrale dégénérative et des cardiomyopathies félines, en choisissant les examens adaptés et en interprétant les radiographies thoraciques et les tracés ECG courants.',
    'Differentiate arrhythmias and less common congenital or acquired cardiac disease from their clinical, radiographic and electrocardiographic findings, and justify a revised plan when first-line therapy fails.':
      'Différencier les arythmies et les cardiopathies congénitales ou acquises moins fréquentes à partir des données cliniques, radiographiques et électrocardiographiques, et justifier une modification du plan thérapeutique en cas d’échec du traitement de première intention.',
    'Critically appraise the evidence underpinning contemporary cardiac therapeutics and interventional options, recognising the limits of first-opinion management and the point at which referral is indicated.':
      'Évaluer de façon critique les données probantes qui sous-tendent les traitements cardiologiques actuels et les options interventionnelles, en reconnaissant les limites de la prise en charge en première opinion et le moment où le référé s’impose.',

    'Recall the functional anatomy of the nervous system and recognise the cardinal signs — seizure, ataxia, paresis, altered mentation — that identify a neurological presentation.':
      'Rappeler l’anatomie fonctionnelle du système nerveux et reconnaître les signes cardinaux — crise convulsive, ataxie, parésie, altération de la vigilance — qui caractérisent une atteinte neurologique.',
    'Apply the neurological examination to localise a lesion within the nervous system, and select appropriate first-line diagnostics and management for common seizure and spinal disorders.':
      'Appliquer l’examen neurologique à la localisation d’une lésion du système nerveux, et choisir les examens et la prise en charge de première intention adaptés aux affections épileptiques et médullaires courantes.',
    'Differentiate the principal differentials for multifocal, progressive and paroxysmal neurological disease, and prioritise advanced imaging, CSF analysis and treatment where the presentation is ambiguous.':
      'Différencier les principaux diagnostics différentiels des affections neurologiques multifocales, progressives et paroxystiques, et hiérarchiser imagerie avancée, analyse du LCS et traitement lorsque le tableau est ambigu.',
    'Critically appraise the investigation and management of uncommon inflammatory, degenerative and neoplastic neurological disease, recognising prognostic limits and when onward referral better serves the patient.':
      'Évaluer de façon critique l’exploration et la prise en charge des affections neurologiques inflammatoires, dégénératives et tumorales peu fréquentes, en reconnaissant les limites pronostiques et les situations où le référé sert mieux le patient.',

    'Recall the principal infectious agents of dogs and cats, their routes of transmission, and the core vaccination and preventive measures that reduce risk across a practice population.':
      'Rappeler les principaux agents infectieux du chien et du chat, leurs modes de transmission, ainsi que la vaccination essentielle et les mesures préventives qui réduisent le risque au sein d’une patientèle.',
    'Apply appropriate diagnostic testing and first-line therapy to common infectious presentations, interpreting serology and PCR results in the light of vaccination status and clinical signs.':
      'Appliquer les examens et le traitement de première intention adaptés aux tableaux infectieux courants, en interprétant sérologies et PCR à la lumière du statut vaccinal et des signes cliniques.',
    'Differentiate atypical, vector-borne and imported infectious disease from its clinical and laboratory findings, and justify treatment, isolation and public health action where zoonotic risk exists.':
      'Différencier les maladies infectieuses atypiques, vectorielles et d’importation à partir des données cliniques et biologiques, et justifier traitement, isolement et mesures de santé publique en cas de risque zoonotique.',
    'Critically appraise antimicrobial selection, resistance and treatment failure in complex infectious disease, recognising the limits of available testing and the demands of antimicrobial stewardship.':
      'Évaluer de façon critique le choix des antibiotiques, les résistances et les échecs thérapeutiques dans les infections complexes, en reconnaissant les limites des tests disponibles et les exigences du bon usage des antimicrobiens.',

    'Recall the normal structure and function of the gastrointestinal tract, liver and pancreas, and recognise the signs that distinguish upper from lower gastrointestinal disease.':
      'Rappeler la structure et la fonction normales du tube digestif, du foie et du pancréas, et reconnaître les signes qui distinguent une atteinte digestive haute d’une atteinte basse.',
    'Apply a structured diagnostic approach to acute and chronic vomiting, diarrhoea and weight loss, selecting appropriate imaging, laboratory testing and dietary or medical management.':
      'Appliquer une démarche diagnostique structurée aux vomissements, diarrhées et amaigrissements aigus et chroniques, en choisissant l’imagerie, les analyses et la prise en charge diététique ou médicale adaptées.',
    'Differentiate the causes of chronic enteropathy, hepatobiliary and pancreatic disease from overlapping clinical and laboratory findings, and justify biopsy, surgery or immunosuppressive therapy.':
      'Différencier les causes d’entéropathie chronique et d’affection hépatobiliaire ou pancréatique à partir de données cliniques et biologiques qui se recoupent, et justifier biopsie, chirurgie ou traitement immunosuppresseur.',
    'Critically appraise the investigation and long-term management of refractory gastrointestinal and hepatic disease, recognising when a treatment trial has failed and further investigation or referral is indicated.':
      'Évaluer de façon critique l’exploration et la prise en charge au long cours des affections digestives et hépatiques réfractaires, en reconnaissant quand un essai thérapeutique a échoué et quand une exploration complémentaire ou un référé s’impose.',

    'Recall renal and lower urinary tract anatomy and physiology, and recognise the clinical signs and routine laboratory changes that indicate urinary disease.':
      'Rappeler l’anatomie et la physiologie du rein et du bas appareil urinaire, et reconnaître les signes cliniques et les anomalies biologiques courantes qui traduisent une atteinte urinaire.',
    'Apply IRIS staging to chronic kidney disease and interpret urinalysis, proteinuria and blood pressure findings to select appropriate dietary, antihypertensive and supportive management.':
      'Appliquer la classification IRIS à la maladie rénale chronique et interpréter l’analyse d’urine, la protéinurie et la pression artérielle pour choisir la prise en charge diététique, antihypertensive et de soutien adaptée.',
    'Differentiate acute kidney injury from decompensated chronic disease, and prioritise fluid, electrolyte and obstructive management in the azotaemic, hyperkalaemic or anuric patient.':
      'Différencier une insuffisance rénale aiguë d’une maladie chronique décompensée, et hiérarchiser la prise en charge hydro-électrolytique et obstructive chez le patient azotémique, hyperkaliémique ou anurique.',
    'Critically appraise the advanced management of renal and ureteral disease, including glomerular disease, extracorporeal therapy and interventional options, recognising the limits of first-opinion care.':
      'Évaluer de façon critique la prise en charge avancée des affections rénales et urétérales, y compris les glomérulopathies, l’épuration extracorporelle et les options interventionnelles, en reconnaissant les limites de la première opinion.',

    'Recall the principal endocrine glands, the hormones they produce, and the classic presenting signs of the common endocrinopathies of dogs and cats.':
      'Rappeler les principales glandes endocrines, les hormones qu’elles produisent, et les signes d’appel classiques des endocrinopathies courantes du chien et du chat.',
    'Apply appropriate screening and confirmatory testing for diabetes mellitus, hypothyroidism and hyperthyroidism, and initiate and monitor first-line treatment.':
      'Appliquer les tests de dépistage et de confirmation adaptés au diabète sucré, à l’hypothyroïdie et à l’hyperthyroïdie, et instaurer puis surveiller le traitement de première intention.',
    'Differentiate hyperadrenocorticism, hypoadrenocorticism and their mimics where test results are equivocal or concurrent illness confounds them, and justify the next diagnostic or therapeutic step.':
      'Différencier hyperadrénocorticisme, hypoadrénocorticisme et leurs imitations lorsque les résultats sont équivoques ou qu’une affection concomitante les fausse, et justifier l’étape diagnostique ou thérapeutique suivante.',
    'Critically appraise the management of unstable, atypical and concurrent endocrine disease, recognising the limitations of endocrine testing and the point at which specialist input is required.':
      'Évaluer de façon critique la prise en charge des endocrinopathies instables, atypiques et associées, en reconnaissant les limites des tests endocriniens et le moment où l’avis d’un spécialiste devient nécessaire.',

    'Recall the primary survey and recognise the signs of shock, respiratory distress and cardiovascular collapse that identify a patient needing immediate intervention.':
      'Rappeler l’examen primaire et reconnaître les signes de choc, de détresse respiratoire et de collapsus cardiovasculaire qui identifient un patient nécessitant une intervention immédiate.',
    'Apply triage, fluid resuscitation, oxygen therapy and analgesia to the common emergency presentations, selecting and interpreting appropriate point-of-care diagnostics.':
      'Appliquer le triage, la réanimation liquidienne, l’oxygénothérapie et l’analgésie aux urgences courantes, en choisissant et en interprétant les examens au chevet du patient adaptés.',
    'Differentiate the causes of the collapsed, dyspnoeic or haemorrhaging patient under time pressure, and prioritise stabilisation, transfusion and emergency surgical decision-making.':
      'Différencier, sous contrainte de temps, les causes du patient en collapsus, dyspnéique ou hémorragique, et hiérarchiser stabilisation, transfusion et décision chirurgicale en urgence.',
    'Critically appraise the management of the complex critical patient — cardiopulmonary resuscitation, ventilation and multi-organ dysfunction — recognising prognostic limits and the ethics of continuing care.':
      'Évaluer de façon critique la prise en charge du patient en état critique complexe — réanimation cardio-pulmonaire, ventilation et défaillance multiviscérale — en reconnaissant les limites pronostiques et les enjeux éthiques de la poursuite des soins.',


    /* --- the deepened reflection --- */
    'I took part in a structured clinical knowledge session ({session}) lasting {mins} minutes, with {peers}, covering {disciplines}. I was asked {faced} questions and answered {correct} of them correctly.':
      'J’ai participé à une séance structurée de connaissances cliniques ({session}) de {mins} minutes, avec {peers}, portant sur {disciplines}. {faced} questions m’ont été posées et j’ai répondu correctement à {correct} d’entre elles.',
    'the hardest question I answered correctly was at {band} level, on {topic}':
      'la question la plus difficile à laquelle j’ai répondu correctement était de niveau {band}, sur {topic}',
    'Where the gaps were: I did not miss a question all evening. That tells me the level I was asked at sat inside what I already knew, which is comfortable rather than useful.':
      'Là où étaient les lacunes : je n’ai manqué aucune question de la soirée. Cela me dit que le niveau auquel j’ai été interrogé restait dans ce que je savais déjà, ce qui est confortable plus qu’utile.',
    'What I will do about it: the honest weakness here is reach, not recall. I saw least of {cat} tonight, so next session I will call for it deliberately and take it at very hard level, where I have least to lose and most to learn. Before {date} I will also write down the one thing from tonight\'s discussion — not from my own questions — that changed how I would manage a case.':
      'Ce que je vais faire : la vraie faiblesse ici est l’ambition, pas les connaissances. C’est en {cat} que j’ai vu le moins de questions ce soir : à la prochaine séance je la demanderai délibérément et je la prendrai au niveau très difficile, là où j’ai le moins à perdre et le plus à apprendre. D’ici le {date}, je noterai aussi la seule chose issue de la discussion de ce soir — et non de mes propres questions — qui a changé ma façon de gérer un cas.',
    'What I will do about it: the honest weakness here is reach, not recall. Next session I will call for the very hard cards rather than banking easy ones, and before {date} I will write down the one thing from tonight\'s discussion that changed how I would manage a case.':
      'Ce que je vais faire : la vraie faiblesse ici est l’ambition, pas les connaissances. À la prochaine séance je demanderai les cartes très difficiles plutôt que d’empocher des faciles, et d’ici le {date} je noterai la seule chose issue de la discussion de ce soir qui a changé ma façon de gérer un cas.',
    'they sat in {disciplines} rather than being scattered across the evening, so this is a specific hole rather than a general one':
      'elles se concentraient en {disciplines} au lieu d’être dispersées sur la soirée, ce qui en fait une lacune précise et non générale',
    'they were spread across {n} disciplines rather than concentrated in one, so this is less a hole in a subject than the breadth of the evening finding its edges':
      'elles se répartissaient sur {n} disciplines au lieu de se concentrer sur une seule, ce qui tient moins d’une lacune dans une matière que de l’étendue de la soirée trouvant ses limites',
    'they were spread across {n} disciplines, with {cat} accounting for most of them':
      'elles se répartissaient sur {n} disciplines, la {cat} en concentrant la plupart',
    'and they sat mainly at the hard end, which is where I am asked to differentiate and appraise rather than simply recall — reading alone is unlikely to close that':
      'et elles se situaient surtout du côté difficile, là où l’on me demande de différencier et d’évaluer plutôt que de simplement restituer — la lecture seule a peu de chances d’y suffire',
    'and they sat mainly at the easy and medium end, which is recall and routine application — that is closeable by reading, and it is on me to close it':
      'et elles se situaient surtout du côté facile et moyen, c’est-à-dire des connaissances et de leur application courante — cela se comble par la lecture, et c’est à moi de le combler',
    'and they sat at a mix of levels, so part of this is recall and part of it is judgement':
      'et elles se situaient à des niveaux variés, une partie relevant des connaissances et l’autre du jugement clinique',
    'What this tells me: {text}.': 'Ce que cela me dit : {text}.',
    ', ': ', ',
    '{n} of them were questions I buzzed in for on somebody else\'s turn, which is a different thing from being caught out on my own.':
      '{n} d’entre elles étaient des questions sur lesquelles je me suis lancé au tour de quelqu’un d’autre, ce qui n’est pas la même chose que d’être pris en défaut sur mon propre tour.',
    'What I will do about it: I will read around {disciplines} — specifically {topics} — and I will have done it before {date}.':
      'Ce que je vais faire : je vais me documenter en {disciplines} — précisément sur {topics} — et je l’aurai fait d’ici le {date}.',
    'Because these sat at the hard end, I will take at least one of them to a clinical meeting rather than only reading about it — the point is to hear how someone else reasons through it.':
      'Comme elles se situaient du côté difficile, j’en apporterai au moins une à une réunion clinique plutôt que de me contenter de lire : l’intérêt est d’entendre le raisonnement de quelqu’un d’autre.',
    'These are things I should simply know, so this is reading rather than discussion, and there is no excuse for the same card catching me twice.':
      'Ce sont des choses que je devrais simplement savoir : cela relève de la lecture et non de la discussion, et rien n’excuserait que la même carte me prenne deux fois.',
    'The one I most want to be sure of is {topic}. The answer was: {answer} I will check that against my own approach the next time I see a case like it in {cat}.':
      'Celle dont je veux le plus être sûr, c’est {topic}. La réponse était : {answer} Je confronterai cela à ma propre approche la prochaine fois que je verrai un cas de ce genre en {cat}.',
    'The one I most want to be sure of is {topic}, and I will check my own approach against it the next time I see a case like it in {cat}.':
      'Celle dont je veux le plus être sûr, c’est {topic}, et j’y confronterai ma propre approche la prochaine fois que je verrai un cas de ce genre en {cat}.',
    'Next time I will call for {cat} deliberately instead of steering around it, and take it at {band} level, so I can see whether any of this has actually stuck.':
      'La prochaine fois, je demanderai délibérément la {cat} au lieu de l’éviter, et je la prendrai au niveau {band}, pour voir si tout cela a vraiment tenu.',

    /* --- the honest footer --- */
    'This record was generated automatically by The Vet Rounds from data captured during the session named above. The participant confirmed their own attendance at the end of play.':
      'Cette attestation a été générée automatiquement par The Vet Rounds à partir des données recueillies pendant la séance nommée ci-dessus. Le participant a confirmé lui-même sa présence à la fin de la partie.',
    'This record was generated automatically by The Vet Rounds from data captured during the session named above. The participant did not confirm their own attendance at the end of play, so the attendance shown rests on whoever ran the session rather than on the participant.':
      'Cette attestation a été générée automatiquement par The Vet Rounds à partir des données recueillies pendant la séance nommée ci-dessus. Le participant n’a pas confirmé lui-même sa présence à la fin de la partie : la présence indiquée repose donc sur l’organisateur de la séance et non sur le participant.',
    'Hours shown are elapsed session time, not an estimate. This is a record of participation in a structured learning activity: it is not an RCVS-accredited qualification, it is not awarded by any veterinary regulator or awarding body, and it does not by itself constitute compliance with any CPD requirement.':
      'Les heures indiquées correspondent au temps de séance réellement écoulé, et non à une estimation. Il s’agit d’une attestation de participation à une activité de formation structurée : ce n’est pas un titre accrédité par le RCVS, elle n’est délivrée par aucun organisme de réglementation ou de certification vétérinaire, et elle ne constitue pas à elle seule une preuve de conformité à une quelconque obligation de formation continue.',
    'Responsibility for logging CPD — in the RCVS 1CPD platform, or the equivalent in your jurisdiction — and for the accuracy of the reflection it contains remains with the participant.':
      'La responsabilité de la déclaration de la formation continue — sur la plateforme RCVS 1CPD, ou son équivalent dans votre juridiction — et de l’exactitude de la réflexion qui y figure incombe au participant.',
  });

  Object.assign(DICT.es, {
    /* --- entry points & attendance --- */
    '📋 CPD records': '📋 Registros de formación',
    '📋 Create CPD records': '📋 Crear registros de formación',
    'Before the records are made': 'Antes de crear los registros',
    'Who took part?': '¿Quién participó?',
    'Each person taps their own name. A record is still produced for anyone who does not, marked as unconfirmed — nobody is quietly dropped from a session they sat through.':
      'Cada persona toca su propio nombre. Aun así se produce un registro para quien no lo haga, marcado como no confirmado — nadie queda excluido en silencio de una sesión a la que asistió.',
    'Skip — no records this time': 'Omitir — sin registros esta vez',
    'Create the records': 'Crear los registros',
    'Create the records ({n} of {all} confirmed)': 'Crear los registros ({n} de {all} confirmados)',
    'I took part in this session': 'Participé en esta sesión',
    'Tap to confirm': 'Toca para confirmar',
    '{n} questions faced': '{n} preguntas recibidas',
    '{activity} · {date} · {mins} minutes · session <b>{id}</b>': '{activity} · {date} · {mins} minutos · sesión <b>{id}</b>',

    /* --- ending a game --- */
    'End the session': 'Terminar la sesión',
    '{n} questions have been answered. Records can be produced for everyone who took part — it takes one tap each.':
      'Se han respondido {n} preguntas. Se pueden generar registros para todos los que participaron — basta con un toque de cada uno.',
    'End without records': 'Terminar sin registros',
    'Keep playing': 'Seguir jugando',
    'End and create records': 'Terminar y crear los registros',

    /* --- the record document --- */
    'Session records': 'Registros de la sesión',
    '{date} · {mins} minutes · {n} participants · session <b>{id}</b>': '{date} · {mins} minutos · {n} participantes · sesión <b>{id}</b>',
    'Printing produces one page per participant. Choose “Save as PDF” in the print dialog to file the pack electronically.':
      'La impresión produce una página por participante. Elige «Guardar como PDF» en el diálogo de impresión para archivar el conjunto en formato electrónico.',
    'Print / Save as PDF': 'Imprimir / Guardar como PDF',
    'this one': 'este',
    'Record': 'Registro',
    'issued {stamp}': 'emitido el {stamp}',
    'Continuing professional development — record of participation': 'Formación continuada — registro de participación',
    'Participant': 'Participante',
    'Attendance': 'Asistencia',
    'Self-confirmed by the participant at {stamp}': 'Confirmada por el propio participante el {stamp}',
    'Not confirmed by the participant at the end of the session': 'No confirmada por el participante al final de la sesión',
    'Activity': 'Actividad',
    'Type of activity': 'Tipo de actividad',
    'Structured group learning, facilitated, in practice — question-and-answer format across seven clinical disciplines at four levels of difficulty':
      'Formación grupal estructurada, dirigida, en la clínica — formato de preguntas y respuestas sobre siete disciplinas clínicas en cuatro niveles de dificultad',
    'Date': 'Fecha',
    'Time': 'Horario',
    'Duration': 'Duración',
    '{mins} minutes of elapsed session time': '{mins} minutos de sesión realmente transcurridos',
    'Questions faced': 'Preguntas recibidas',
    '{n} answered correctly': '{n} respondidas correctamente',
    'Disciplines covered': 'Disciplinas cubiertas',
    'none — this participant did not face a question': 'ninguna — este participante no recibió ninguna pregunta',
    'Learning outcomes engaged': 'Objetivos de aprendizaje trabajados',
    '{n} of {all}': '{n} de {all}',
    'Session reference': 'Referencia de la sesión',
    'What was covered': 'Lo que se cubrió',
    'Total': 'Total',
    'Read as answered correctly / faced. Difficulty is the level the question was set at, not a mark awarded.':
      'Se lee como respondidas correctamente / recibidas. La dificultad es el nivel al que se planteó la pregunta, no una nota otorgada.',
    'Questions not answered correctly': 'Preguntas no respondidas correctamente',
    'The specific content behind the reflection below. These are the questions this participant did not answer correctly on the night.':
      'El contenido concreto sobre el que trata la reflexión de abajo. Son las preguntas que este participante no respondió correctamente esa noche.',
    'own turn': 'su turno',
    'steal attempt': 'intento de robo',
    'bonus question': 'pregunta extra',
    'Reflection': 'Reflexión',
    'Reflection last edited {stamp}.': 'Reflexión editada por última vez el {stamp}.',
    'This draft was generated from this participant\'s own answers. It is theirs to edit — the record id, the timestamps and every figure above are not editable.':
      'Este borrador se ha generado a partir de las propias respuestas de este participante. Es suyo para editarlo — el identificador del registro, las marcas de tiempo y todas las cifras de arriba no son editables.',

    /* --- the reflection draft itself --- */
    '{list} and {last}': '{list} y {last}',
    ', and ': ', y ',
    'no discipline': 'ninguna disciplina',
    'What went well: {text}.': 'Lo que fue bien: {text}.',
    '{n} colleague': '{n} compañero',
    '{n} colleagues': '{n} compañeros',
    '{h} hour': '{h} hora',
    '{h} hours': '{h} horas',
    'I answered everything I was asked in {disciplines}': 'respondí a todo lo que me preguntaron en {disciplines}',
    'Where the gaps were: {summary}.': 'Dónde estaban las lagunas: {summary}.',
    '{cat} ({correct} of {faced})': '{cat} ({correct} de {faced})',
    'The specific things I could not answer were:': 'Lo concreto que no supe responder:',
    '  • {topic} — {cat}, {band}': '  • {topic} — {cat}, {band}',
    '  • …and {n} more, listed in full above.': '  • …y {n} más, detalladas arriba.',

    /* --- the dashboard --- */
    'Dashboard': 'Panel',
    'Back to setup': 'Volver a la configuración',
    'Practice CPD': 'Formación continuada de la clínica',
    'Who did what, and for how long': 'Quién hizo qué, y durante cuánto tiempo',
    'Every session played on this machine, and every record it produced.': 'Todas las sesiones jugadas en este ordenador, y todos los registros que produjeron.',
    'All records (JSON)': 'Todos los registros (JSON)',
    'Export the lot (CSV)': 'Exportarlo todo (CSV)',
    'Year': 'Año',
    'All years': 'Todos los años',
    'people': 'personas',
    'sessions': 'sesiones',
    'CPD hours across the team': 'horas de formación de todo el equipo',
    'records issued': 'registros emitidos',
    'No sessions recorded yet. Play a game, confirm who took part at the end, and the records land here.':
      'Todavía no hay sesiones registradas. Juega una partida, confirma quién participó al final, y los registros aparecerán aquí.',
    'Hours per person': 'Horas por persona',
    'all time': 'desde el principio',
    'Person': 'Persona',
    'Sessions': 'Sesiones',
    'Hours': 'Horas',
    'Questions': 'Preguntas',
    'Outcomes': 'Objetivos',
    'Last attended': 'Última asistencia',
    '{n} of their records were never confirmed by them': '{n} de sus registros nunca fueron confirmados por él',
    'Records': 'Registros',
    'People are matched by the name typed at setup. Type it the same way each time and the hours add up; type “A. Patel” one week and “Anita Patel” the next and they will not.':
      'Las personas se identifican por el nombre escrito en la configuración. Escríbelo igual cada vez y las horas se suman; escribe «A. Patel» una semana y «Anita Patel» la siguiente y no se sumarán.',
    'Took part': 'Participantes',
    'Confirmed': 'Confirmados',
    'Session': 'Sesión',
    'Open': 'Abrir',
    'The learning outcomes': 'Los objetivos de aprendizaje',
    '{n} statements': '{n} enunciados',
    'Personal CPD pack': 'Expediente personal de formación',
    '{n} sessions · {hours} hours recorded': '{n} sesiones · {hours} horas registradas',
    '✓ Saved to data/cpd-sessions.json': '✓ Guardado en data/cpd-sessions.json',
    'Saved in this browser only — start the game with “Play The Vet Rounds.command” to write records to disk.':
      'Guardado solo en este navegador — inicia el juego con «Play The Vet Rounds.command» para escribir los registros en el disco.',

    /* --- the bands --- */
    'Recall and recognise': 'Recordar y reconocer',
    'Apply': 'Aplicar',
    'Differentiate': 'Diferenciar',
    'Critically appraise': 'Evaluar críticamente',
    'Knowledge': 'Conocimiento',
    'Application': 'Aplicación',
    'Analysis': 'Análisis',
    'Evaluation': 'Evaluación',
    'By taking part in this activity, the participant has engaged with the following stated learning outcomes. On completion, the participant will be better able to:':
      'Al participar en esta actividad, el participante ha trabajado los objetivos de aprendizaje que se enuncian a continuación. Al finalizar, el participante estará en mejores condiciones de:',

    /* --- the 28 learning outcomes --- */
    'Recall the normal structure, function and auscultatory landmarks of the canine and feline heart, and recognise the presenting signs of congestive heart failure.':
      'Recordar la estructura, la función y los focos de auscultación normales del corazón del perro y del gato, y reconocer los signos de presentación de la insuficiencia cardíaca congestiva.',
    'Apply current staging and first-line management to degenerative mitral valve disease and feline cardiomyopathy, selecting appropriate diagnostics and interpreting routine thoracic radiographs and ECG traces.':
      'Aplicar la estadificación y el manejo de primera línea de la enfermedad valvular mitral degenerativa y de las miocardiopatías felinas, eligiendo las pruebas adecuadas e interpretando radiografías torácicas y trazados de ECG habituales.',
    'Differentiate arrhythmias and less common congenital or acquired cardiac disease from their clinical, radiographic and electrocardiographic findings, and justify a revised plan when first-line therapy fails.':
      'Diferenciar las arritmias y las cardiopatías congénitas o adquiridas menos frecuentes a partir de los hallazgos clínicos, radiográficos y electrocardiográficos, y justificar un cambio de plan cuando falla el tratamiento de primera línea.',
    'Critically appraise the evidence underpinning contemporary cardiac therapeutics and interventional options, recognising the limits of first-opinion management and the point at which referral is indicated.':
      'Evaluar críticamente la evidencia que sustenta los tratamientos cardiológicos actuales y las opciones intervencionistas, reconociendo los límites del manejo en primera opinión y el momento en que procede la derivación.',

    'Recall the functional anatomy of the nervous system and recognise the cardinal signs — seizure, ataxia, paresis, altered mentation — that identify a neurological presentation.':
      'Recordar la anatomía funcional del sistema nervioso y reconocer los signos cardinales — convulsión, ataxia, paresia, alteración del estado mental — que identifican una presentación neurológica.',
    'Apply the neurological examination to localise a lesion within the nervous system, and select appropriate first-line diagnostics and management for common seizure and spinal disorders.':
      'Aplicar el examen neurológico a la localización de una lesión en el sistema nervioso, y elegir las pruebas y el manejo de primera línea adecuados para los trastornos convulsivos y medulares comunes.',
    'Differentiate the principal differentials for multifocal, progressive and paroxysmal neurological disease, and prioritise advanced imaging, CSF analysis and treatment where the presentation is ambiguous.':
      'Diferenciar los principales diagnósticos diferenciales de la enfermedad neurológica multifocal, progresiva y paroxística, y priorizar imagen avanzada, análisis de LCR y tratamiento cuando la presentación es ambigua.',
    'Critically appraise the investigation and management of uncommon inflammatory, degenerative and neoplastic neurological disease, recognising prognostic limits and when onward referral better serves the patient.':
      'Evaluar críticamente la investigación y el manejo de la enfermedad neurológica inflamatoria, degenerativa y neoplásica poco frecuente, reconociendo los límites pronósticos y cuándo la derivación sirve mejor al paciente.',

    'Recall the principal infectious agents of dogs and cats, their routes of transmission, and the core vaccination and preventive measures that reduce risk across a practice population.':
      'Recordar los principales agentes infecciosos del perro y del gato, sus vías de transmisión, y la vacunación esencial y las medidas preventivas que reducen el riesgo en una población de pacientes.',
    'Apply appropriate diagnostic testing and first-line therapy to common infectious presentations, interpreting serology and PCR results in the light of vaccination status and clinical signs.':
      'Aplicar las pruebas diagnósticas y el tratamiento de primera línea adecuados a las presentaciones infecciosas comunes, interpretando serología y PCR a la luz del estado vacunal y de los signos clínicos.',
    'Differentiate atypical, vector-borne and imported infectious disease from its clinical and laboratory findings, and justify treatment, isolation and public health action where zoonotic risk exists.':
      'Diferenciar la enfermedad infecciosa atípica, transmitida por vectores e importada a partir de sus hallazgos clínicos y de laboratorio, y justificar tratamiento, aislamiento y actuación en salud pública cuando existe riesgo zoonótico.',
    'Critically appraise antimicrobial selection, resistance and treatment failure in complex infectious disease, recognising the limits of available testing and the demands of antimicrobial stewardship.':
      'Evaluar críticamente la elección de antimicrobianos, las resistencias y el fracaso terapéutico en la enfermedad infecciosa compleja, reconociendo los límites de las pruebas disponibles y las exigencias del uso prudente de antimicrobianos.',

    'Recall the normal structure and function of the gastrointestinal tract, liver and pancreas, and recognise the signs that distinguish upper from lower gastrointestinal disease.':
      'Recordar la estructura y la función normales del tracto gastrointestinal, el hígado y el páncreas, y reconocer los signos que distinguen la enfermedad digestiva alta de la baja.',
    'Apply a structured diagnostic approach to acute and chronic vomiting, diarrhoea and weight loss, selecting appropriate imaging, laboratory testing and dietary or medical management.':
      'Aplicar un enfoque diagnóstico estructurado al vómito, la diarrea y la pérdida de peso agudos y crónicos, eligiendo la imagen, las pruebas de laboratorio y el manejo dietético o médico adecuados.',
    'Differentiate the causes of chronic enteropathy, hepatobiliary and pancreatic disease from overlapping clinical and laboratory findings, and justify biopsy, surgery or immunosuppressive therapy.':
      'Diferenciar las causas de enteropatía crónica y de enfermedad hepatobiliar y pancreática a partir de hallazgos clínicos y de laboratorio que se solapan, y justificar biopsia, cirugía o tratamiento inmunosupresor.',
    'Critically appraise the investigation and long-term management of refractory gastrointestinal and hepatic disease, recognising when a treatment trial has failed and further investigation or referral is indicated.':
      'Evaluar críticamente la investigación y el manejo a largo plazo de la enfermedad gastrointestinal y hepática refractaria, reconociendo cuándo ha fracasado una prueba terapéutica y procede ampliar el estudio o derivar.',

    'Recall renal and lower urinary tract anatomy and physiology, and recognise the clinical signs and routine laboratory changes that indicate urinary disease.':
      'Recordar la anatomía y la fisiología renal y del tracto urinario inferior, y reconocer los signos clínicos y los cambios de laboratorio habituales que indican enfermedad urinaria.',
    'Apply IRIS staging to chronic kidney disease and interpret urinalysis, proteinuria and blood pressure findings to select appropriate dietary, antihypertensive and supportive management.':
      'Aplicar la estadificación IRIS a la enfermedad renal crónica e interpretar el urianálisis, la proteinuria y la presión arterial para elegir el manejo dietético, antihipertensivo y de soporte adecuado.',
    'Differentiate acute kidney injury from decompensated chronic disease, and prioritise fluid, electrolyte and obstructive management in the azotaemic, hyperkalaemic or anuric patient.':
      'Diferenciar la lesión renal aguda de la enfermedad crónica descompensada, y priorizar el manejo hídrico, electrolítico y obstructivo en el paciente azotémico, hiperpotasémico o anúrico.',
    'Critically appraise the advanced management of renal and ureteral disease, including glomerular disease, extracorporeal therapy and interventional options, recognising the limits of first-opinion care.':
      'Evaluar críticamente el manejo avanzado de la enfermedad renal y ureteral, incluidas las glomerulopatías, la terapia extracorpórea y las opciones intervencionistas, reconociendo los límites de la atención en primera opinión.',

    'Recall the principal endocrine glands, the hormones they produce, and the classic presenting signs of the common endocrinopathies of dogs and cats.':
      'Recordar las principales glándulas endocrinas, las hormonas que producen, y los signos de presentación clásicos de las endocrinopatías comunes del perro y del gato.',
    'Apply appropriate screening and confirmatory testing for diabetes mellitus, hypothyroidism and hyperthyroidism, and initiate and monitor first-line treatment.':
      'Aplicar las pruebas de cribado y confirmación adecuadas para la diabetes mellitus, el hipotiroidismo y el hipertiroidismo, e instaurar y monitorizar el tratamiento de primera línea.',
    'Differentiate hyperadrenocorticism, hypoadrenocorticism and their mimics where test results are equivocal or concurrent illness confounds them, and justify the next diagnostic or therapeutic step.':
      'Diferenciar el hiperadrenocorticismo, el hipoadrenocorticismo y sus imitadores cuando los resultados son equívocos o una enfermedad concurrente los confunde, y justificar el siguiente paso diagnóstico o terapéutico.',
    'Critically appraise the management of unstable, atypical and concurrent endocrine disease, recognising the limitations of endocrine testing and the point at which specialist input is required.':
      'Evaluar críticamente el manejo de la enfermedad endocrina inestable, atípica y concurrente, reconociendo las limitaciones de las pruebas endocrinas y el momento en que se requiere la opinión de un especialista.',

    'Recall the primary survey and recognise the signs of shock, respiratory distress and cardiovascular collapse that identify a patient needing immediate intervention.':
      'Recordar la evaluación primaria y reconocer los signos de shock, dificultad respiratoria y colapso cardiovascular que identifican a un paciente que necesita intervención inmediata.',
    'Apply triage, fluid resuscitation, oxygen therapy and analgesia to the common emergency presentations, selecting and interpreting appropriate point-of-care diagnostics.':
      'Aplicar el triaje, la fluidoterapia de reanimación, la oxigenoterapia y la analgesia a las urgencias comunes, eligiendo e interpretando las pruebas a pie de paciente adecuadas.',
    'Differentiate the causes of the collapsed, dyspnoeic or haemorrhaging patient under time pressure, and prioritise stabilisation, transfusion and emergency surgical decision-making.':
      'Diferenciar, bajo presión de tiempo, las causas del paciente colapsado, disneico o con hemorragia, y priorizar la estabilización, la transfusión y la decisión quirúrgica de urgencia.',
    'Critically appraise the management of the complex critical patient — cardiopulmonary resuscitation, ventilation and multi-organ dysfunction — recognising prognostic limits and the ethics of continuing care.':
      'Evaluar críticamente el manejo del paciente crítico complejo — reanimación cardiopulmonar, ventilación y disfunción multiorgánica — reconociendo los límites pronósticos y la ética de continuar el tratamiento.',


    /* --- the deepened reflection --- */
    'I took part in a structured clinical knowledge session ({session}) lasting {mins} minutes, with {peers}, covering {disciplines}. I was asked {faced} questions and answered {correct} of them correctly.':
      'Participé en una sesión estructurada de conocimientos clínicos ({session}) de {mins} minutos, con {peers}, sobre {disciplines}. Me hicieron {faced} preguntas y respondí correctamente a {correct} de ellas.',
    'the hardest question I answered correctly was at {band} level, on {topic}':
      'la pregunta más difícil que respondí correctamente era de nivel {band}, sobre {topic}',
    'Where the gaps were: I did not miss a question all evening. That tells me the level I was asked at sat inside what I already knew, which is comfortable rather than useful.':
      'Dónde estaban las lagunas: no fallé ni una pregunta en toda la sesión. Eso me dice que el nivel al que se me preguntó estaba dentro de lo que ya sabía, lo cual es cómodo más que útil.',
    'What I will do about it: the honest weakness here is reach, not recall. I saw least of {cat} tonight, so next session I will call for it deliberately and take it at very hard level, where I have least to lose and most to learn. Before {date} I will also write down the one thing from tonight\'s discussion — not from my own questions — that changed how I would manage a case.':
      'Lo que voy a hacer al respecto: la debilidad real aquí es la ambición, no los conocimientos. De {cat} fue de lo que menos vi esta noche, así que en la próxima sesión la pediré deliberadamente y la tomaré en nivel muy difícil, donde menos tengo que perder y más que aprender. Antes del {date} anotaré además lo único de la discusión de esta noche — no de mis propias preguntas — que cambió cómo manejaría un caso.',
    'What I will do about it: the honest weakness here is reach, not recall. Next session I will call for the very hard cards rather than banking easy ones, and before {date} I will write down the one thing from tonight\'s discussion that changed how I would manage a case.':
      'Lo que voy a hacer al respecto: la debilidad real aquí es la ambición, no los conocimientos. En la próxima sesión pediré las cartas muy difíciles en lugar de acumular fáciles, y antes del {date} anotaré lo único de la discusión de esta noche que cambió cómo manejaría un caso.',
    'they sat in {disciplines} rather than being scattered across the evening, so this is a specific hole rather than a general one':
      'se concentraron en {disciplines} en lugar de repartirse por toda la sesión, así que es un hueco concreto y no uno general',
    'they were spread across {n} disciplines rather than concentrated in one, so this is less a hole in a subject than the breadth of the evening finding its edges':
      'se repartieron entre {n} disciplinas en lugar de concentrarse en una, así que es menos un hueco en una materia que la amplitud de la sesión encontrando sus límites',
    'they were spread across {n} disciplines, with {cat} accounting for most of them':
      'se repartieron entre {n} disciplinas, y {cat} concentró la mayoría',
    'and they sat mainly at the hard end, which is where I am asked to differentiate and appraise rather than simply recall — reading alone is unlikely to close that':
      'y se situaron sobre todo en el extremo difícil, que es donde se me pide diferenciar y evaluar en lugar de simplemente recordar — leer por mi cuenta difícilmente lo cerrará',
    'and they sat mainly at the easy and medium end, which is recall and routine application — that is closeable by reading, and it is on me to close it':
      'y se situaron sobre todo en el extremo fácil y medio, que es memoria y aplicación rutinaria — eso se cierra leyendo, y me toca a mí cerrarlo',
    'and they sat at a mix of levels, so part of this is recall and part of it is judgement':
      'y se situaron en niveles mixtos, con parte de memoria y parte de criterio clínico',
    'What this tells me: {text}.': 'Lo que esto me dice: {text}.',
    ', ': ', ',
    '{n} of them were questions I buzzed in for on somebody else\'s turn, which is a different thing from being caught out on my own.':
      '{n} de ellas fueron preguntas a las que me lancé en el turno de otro, lo cual no es lo mismo que que me pillen en el mío.',
    'What I will do about it: I will read around {disciplines} — specifically {topics} — and I will have done it before {date}.':
      'Lo que voy a hacer al respecto: voy a documentarme sobre {disciplines} — en concreto sobre {topics} — y lo habré hecho antes del {date}.',
    'Because these sat at the hard end, I will take at least one of them to a clinical meeting rather than only reading about it — the point is to hear how someone else reasons through it.':
      'Como estaban en el extremo difícil, llevaré al menos una de ellas a una sesión clínica en lugar de solo leer sobre ella: lo importante es oír cómo la razona otra persona.',
    'These are things I should simply know, so this is reading rather than discussion, and there is no excuse for the same card catching me twice.':
      'Son cosas que simplemente debería saber, así que esto es leer y no discutir, y no hay excusa para que la misma carta me pille dos veces.',
    'The one I most want to be sure of is {topic}. The answer was: {answer} I will check that against my own approach the next time I see a case like it in {cat}.':
      'De la que más quiero estar seguro es {topic}. La respuesta era: {answer} Lo contrastaré con mi propio enfoque la próxima vez que vea un caso parecido en {cat}.',
    'The one I most want to be sure of is {topic}, and I will check my own approach against it the next time I see a case like it in {cat}.':
      'De la que más quiero estar seguro es {topic}, y contrastaré mi propio enfoque con ella la próxima vez que vea un caso parecido en {cat}.',
    'Next time I will call for {cat} deliberately instead of steering around it, and take it at {band} level, so I can see whether any of this has actually stuck.':
      'La próxima vez pediré {cat} deliberadamente en lugar de esquivarla, y la tomaré en nivel {band}, para ver si algo de esto ha calado de verdad.',

    /* --- the honest footer --- */
    'This record was generated automatically by The Vet Rounds from data captured during the session named above. The participant confirmed their own attendance at the end of play.':
      'Este registro ha sido generado automáticamente por The Vet Rounds a partir de los datos recogidos durante la sesión indicada arriba. El participante confirmó su propia asistencia al final del juego.',
    'This record was generated automatically by The Vet Rounds from data captured during the session named above. The participant did not confirm their own attendance at the end of play, so the attendance shown rests on whoever ran the session rather than on the participant.':
      'Este registro ha sido generado automáticamente por The Vet Rounds a partir de los datos recogidos durante la sesión indicada arriba. El participante no confirmó su propia asistencia al final del juego, por lo que la asistencia mostrada se apoya en quien dirigió la sesión y no en el participante.',
    'Hours shown are elapsed session time, not an estimate. This is a record of participation in a structured learning activity: it is not an RCVS-accredited qualification, it is not awarded by any veterinary regulator or awarding body, and it does not by itself constitute compliance with any CPD requirement.':
      'Las horas indicadas corresponden al tiempo de sesión realmente transcurrido, no a una estimación. Es un registro de participación en una actividad formativa estructurada: no es una titulación acreditada por el RCVS, no la otorga ningún organismo regulador o certificador veterinario, y no constituye por sí misma el cumplimiento de ningún requisito de formación continuada.',
    'Responsibility for logging CPD — in the RCVS 1CPD platform, or the equivalent in your jurisdiction — and for the accuracy of the reflection it contains remains with the participant.':
      'La responsabilidad de registrar la formación continuada — en la plataforma RCVS 1CPD, o su equivalente en tu jurisdicción — y de la exactitud de la reflexión que contiene recae en el participante.',
  });

  return { LANGS, get lang() { return lang; }, setLang, onChange, t, DICT };
})();
