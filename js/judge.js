/* ============================================================
   JUDGE — how close a spoken answer is to the card's answer.

   Text in, verdict out. No DOM, no microphone: the same code runs in
   the browser and under `node tools/judge-test.js`, which is the only
   honest way to tune it — it scores all 1429 real cards at once.

   The problem this solves is that the bank's answers are prose, not
   keys. "Cats are at increased risk of thrombus formation when the
   left atrial diameter exceeds approximately 15–16 mm" is a correct
   answer to a question whose correct spoken answer is "fifteen
   millimetres". So the scorer does not compare strings. It pulls the
   answer's terms apart, weighs each by how rare it is in the bank
   (`pimobendan` counts, `dog` barely does), discounts the ones the
   question already gave away, and asks how much of that weight the
   player actually said.

   Works the same in English, French and Spanish: the language is
   detected per card, and drives the stop words, the number words and
   the stemming.
   ============================================================ */

const Judge = (() => {
  'use strict';

  /* =========================================================
     1 · LANGUAGES
     Stop words are stored already stripped of their accents,
     because that is the shape every comparison happens in.
     ========================================================= */

  const PACKS = {
    en: {
      stop: `a about above after again against all almost along also although always am an and another
             any anything are around as at be because become been before being below between both but
             by came can cannot come could did do does doing done down due during each either else even
             ever every few for found from further gave get give given go goes had has have having he
             help her here hers him his how however i if in into is it its itself just keep known least
             less like made make many may me might more moreover most much must my near need needed
             neither never new next no nor not nothing now of off often on once one only onto or other
             others otherwise ought our out over own per perhaps rather really said same see seen seem
             seems several shall she should since so some something still such take than that the their
             them then there therefore these they this those though through thus to together too toward
             under until up upon us use used using usually very via was way we well were what when where
             whether which while who whom whose why will with within without would yet you your`,
      // the words a vet answer leans on without saying anything
      filler: `answer question case patient animal cause causes caused common commonly typical typically
               usually often associated related due considered known called name named form type kind
               sign signs symptom symptoms clinical result results lead leads present presents presence
               seen found occur occurs occurring generally mainly mostly particularly especially
               approximately roughly around about likely possible possibly may might can could should`,
      num: { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
             ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
             seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
             sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
             first: 1, second: 2, third: 3, fourth: 4, fifth: 5, half: 0.5 },
      decimal: ['point'],
      percent: /\b(per\s*cent|percent)\b/g,
      or: /\b(or|either)\b/,
    },

    fr: {
      stop: `a afin ai ainsi alors apres au aucun aucune aupres aussi autant autre autres aux avaient
             avait avant avec avoir beaucoup bien car ce ceci cela celle celles celui cependant certain
             certaine ces cet cette ceux chaque chez comme comment dans de dedans dehors deja depuis des
             devant devrait doit donc dont du elle elles en encore entre est et etaient etait etant etc
             etre eu eux fait faire fois font hors ici il ils jusqu jusque la laquelle le lequel les leur
             leurs lors lui ma mais malgre me meme memes mes moi moins mon ne ni nos notre nous on ont ou
             oui par parce parfois pas pendant peu peut peuvent plus plusieurs pour pourquoi pres puis
             quand que quel quelle quelles quels qui quoi sa sans se sera seront ses seulement si sinon
             soit son sont sous souvent sur ta te tel telle tels tes toi ton tous tout toute toutes tres
             trop tu un une vers voici voila vos votre vous y`,
      filler: `reponse question cas patient animal cause causes cause provoque commun communement typique
               typiquement souvent associe associee lie liee du considere connu appele appelee nom nomme
               signe signes symptome symptomes clinique resultat resultats entraine entrainer presence
               present presente observe observee retrouve survient generalement principalement surtout
               notamment environ approximativement peut peuvent doit devrait possible probablement`,
      num: { zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8,
             neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
             vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, septante: 70,
             octante: 80, nonante: 90, cent: 100, cents: 100, mille: 1000,
             premier: 1, premiere: 1, deuxieme: 2, troisieme: 3, demi: 0.5, demie: 0.5 },
      decimal: ['virgule'],
      percent: /\b(pour\s*cent|pourcent|pourcentage)\b/g,
      or: /\b(ou)\b/,
    },

    es: {
      stop: `a al algo algun alguna algunas alguno algunos ante antes aqui asi aun aunque bajo bien cada
             casi como con contra cual cuales cuando de del desde donde dos durante e el ella ellas ello
             ellos en entre era eran es esa esas ese eso esos esta estan estas este esto estos fue fueron
             ha habia han hasta hay incluso la las le les lo los mas me mi mientras mis mucho muchos muy
             nada ni no nos nosotros nuestra nuestro o os otra otras otro otros para pero poco por porque
             pues que quien quienes se segun ser si siempre sin sino sobre solo son su sus tal tambien
             tan tanto te tiene tienen toda todas todo todos tras tu tus un una unas uno unos y ya`,
      filler: `respuesta pregunta caso paciente animal causa causas causado comun comunmente tipico
               tipicamente frecuentemente asociado asociada relacionado debido considerado conocido
               llamado llamada nombre signo signos sintoma sintomas clinico resultado resultados provoca
               presencia presente observado encontrado ocurre generalmente principalmente sobre todo
               especialmente aproximadamente puede pueden debe deberia posible probablemente`,
      num: { cero: 0, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8,
             nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16,
             diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22,
             treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80,
             noventa: 90, cien: 100, ciento: 100, mil: 1000,
             primero: 1, primera: 1, segundo: 2, segunda: 2, tercero: 3, medio: 0.5, media: 0.5 },
      decimal: ['coma', 'punto'],
      percent: /\b(por\s*ciento|porciento|porcentaje)\b/g,
      or: /\b(o|u)\b/,
    },
  };

  /** Words that carry a sentence without carrying the answer. Rarity is
      what weighs a term here, and `exceeds` is rare in the bank while
      meaning nothing clinically — left alone it costs as much as
      `thrombus`. Not dropped, only made light: an answer built out of
      nothing else ("increased", to "is potassium up or down?") is still
      scored on the words it has, because every weight is relative. */
  const WEAK = new Set(`
    increase increased increases increasing decrease decreased decreases decreasing exceed exceeds
    exceeding greater lesser higher lower larger smaller longer shorter above below reach reaches
    reaching define defined show shows shown demonstrate demonstrates indicate indicates suggest
    suggests reveal reveals occur occurs develop develops become becomes remain remains persist
    persists appear appears range ranges value values level levels amount signify signifies
    signifying represent represents correspond corresponds consist consists
    augmente augmentee augmentation diminue diminuee diminution depasse depassant superieur
    superieure inferieur inferieure eleve elevee atteint atteinte montre indique suggere revele
    survient devient reste persiste apparait valeur niveau taux signifie represente correspond
    aumenta aumentado aumento disminuye disminuido disminucion supera superior inferior mayor menor
    alcanza muestra indica sugiere revela ocurre aparece permanece valor nivel significa
    representa corresponde
  `.split(/\s+/).filter(Boolean));

  const LANGS = Object.keys(PACKS);

  // Built once, on first use: word -> true.
  for (const p of Object.values(PACKS)) {
    p.stopSet = new Set(p.stop.split(/\s+/).filter(Boolean));
    p.fillerSet = new Set(p.filler.split(/\s+/).filter(Boolean));
    p.decimalSet = new Set(p.decimal);
  }

  /* A stop word shared with another language says nothing about which of
     them this is — "la" and "si" are both French and Spanish, and a short
     card made of those alone was being decided by nothing at all. Only the
     words one language has to itself are counted. */
  for (const [lang, p] of Object.entries(PACKS)) {
    const others = Object.entries(PACKS).filter(([l]) => l !== lang).map(([, o]) => o.stopSet);
    p.ownStopSet = new Set([...p.stopSet].filter((w) => !others.some((o) => o.has(w))));
  }

  /** Marks that belong to one language and to no other: Spanish opens its
      questions and exclamations, French elides before a vowel. They carry
      the short cards, where there are barely any stop words to count. */
  const MARKS = { fr: /(?:^|[\s(])(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu)'/, es: /[¿¡]/ };

  /** Units said a dozen ways and meaning one thing. Longest first, so
      "millimetres of mercury" is not eaten by "millimetres". */
  const UNITS = [
    [/\b(millimet(?:er|re)s? of mercury|mm de mercure|milimetros de mercurio|mm hg)\b/g, 'mmhg'],
    [/\b(beats? per minute|battements? par minute|latidos? por minuto|bpm)\b/g, 'bpm'],
    [/\b(international units?|unites? internationales?|unidades? internacionales?|ui|iu)\b/g, 'iu'],
    [/\b(degrees? (?:celsius|centigrade)|degres? celsius|grados? (?:celsius|centigrados?))\b/g, 'celsius'],
    [/\b(millimet(?:er|re)s?|millimetres?|milimetros?)\b/g, 'mm'],
    [/\b(centimet(?:er|re)s?|centimetres?|centimetros?)\b/g, 'cm'],
    [/\b(microgram(?:me)?s?|microgramos?|mcg|ug)\b/g, 'mcg'],
    [/\b(milligram(?:me)?s?|milligrammes?|miligramos?)\b/g, 'mg'],
    [/\b(kilogram(?:me)?s?|kilogrammes?|kilogramos?|kilos?)\b/g, 'kg'],
    [/\b(gram(?:me)?s?|grammes?|gramos?)\b/g, 'g'],
    [/\b(millilit(?:er|re)s?|millilitres?|mililitros?)\b/g, 'ml'],
    [/\b(lit(?:er|re)s?|litres?|litros?)\b/g, 'l'],
    [/\b(hours?|heures?|horas?)\b/g, 'h'],
    [/\b(minutes?|minutos?)\b/g, 'min'],
    [/\b(seconds?|secondes?|segundos?)\b/g, 'sec'],
    [/\b(percentages?|pourcentages?|porcentajes?)\b/g, '%'],
  ];

  /* =========================================================
     2 · NORMALISING
     ========================================================= */

  /** Lower case, no accents, no typographic punctuation. Everything
      downstream — stop words, number words, stems — is written in
      this shape, so nothing has to worry about "réponse" vs "reponse". */
  function flatten(text) {
    return String(text == null ? '' : text)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')   // é -> e
      .toLowerCase()
      .replace(/[‘’ʼ]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—−]/g, '-')              // en/em dash, minus
      .replace(/ /g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Which of the three languages this text is written in. Stop words are
      the giveaway: they are frequent, short, and almost disjoint between
      the three. Ties go to English, which is what the bank is in today. */
  function detect(text) {
    const flat = flatten(text);
    const words = flat.split(/[^a-z']+/).filter(Boolean);
    if (!words.length) return 'en';
    let best = 'en', bestHits = -1;
    for (const lang of LANGS) {
      // A language only wins on its own stop words, not on shared ones.
      const set = PACKS[lang].ownStopSet;
      let hits = 0;
      for (const w of words) if (set.has(w)) hits++;
      if (MARKS[lang] && MARKS[lang].test(flat)) hits++;
      if (hits > bestHits) { best = lang; bestHits = hits; }
    }
    return best;
  }

  /** Phrase-level clean-up that has to happen before words are split:
      units, percentages, and the ranges that would otherwise read as
      two unrelated numbers. */
  function preclean(text, pack) {
    let s = flatten(text);
    s = s.replace(pack.percent, ' % ');
    s = s.replace(/\b(per\s*cent|pour\s*cent|por\s*ciento)\b/g, ' % ');
    for (const [re, to] of UNITS) s = s.replace(re, ` ${to} `);
    return s.replace(/\s+/g, ' ').trim();
  }

  /* =========================================================
     3 · TOKENS AND NUMBERS
     ========================================================= */

  /** Split into words and numbers. Decimals and ranges survive as one
      piece; everything else that is not a letter or a digit is a break. */
  function rawTokens(s) {
    const out = [];
    const re = /(\d+(?:[.,]\d+)?)|([a-z][a-z']*)|(%)/g;
    let m;
    while ((m = re.exec(s))) {
      if (m[1]) out.push({ w: m[1].replace(',', '.'), n: parseFloat(m[1].replace(',', '.')) });
      else out.push({ w: m[2] || m[3], n: null });
    }
    return out;
  }

  /** "fifteen" -> 15, "dix-sept" -> 17, "quatre vingt dix" -> 90,
      "one point six" -> 1.6. Spoken numbers arrive as words about as
      often as digits, depending on the browser and the speaker, and a
      dose or a ratio is usually the whole answer. */
  function foldNumbers(toks, pack) {
    const num = pack.num;
    const isWord = (t) => !!t && t.n == null && Object.prototype.hasOwnProperty.call(num, t.w);
    const val = (t) => (!t ? null : t.n != null ? t.n : (isWord(t) ? num[t.w] : null));
    const out = [];
    let i = 0;

    while (i < toks.length) {
      let v = val(toks[i]);
      if (v == null) { out.push(toks[i]); i++; continue; }
      const src = toks[i].w;
      let j = i + 1;

      // quatre-vingt(s) = 4 x 20, the one place French multiplies downward
      if (v < 10 && val(toks[j]) === 20) { v = v * 20; j++; }

      // dix-sept, soixante-dix, quatre-vingt-dix: a ten carrying a teen
      let next = val(toks[j]);
      if (v >= 10 && v % 10 === 0 && next != null && next >= 10 && next < 20) { v += next; j++; }
      // twenty-five, cinquante-deux, treinta y dos
      else if (v >= 20 && v % 10 === 0 && next != null && next > 0 && next < 10) { v += next; j++; }

      // "two hundred and six". Only ever a written-out hundred: "90 100"
      // is two numbers side by side, most often the ends of a range, and
      // multiplying them out to 9000 is how that reads to nobody.
      while (isWord(toks[j]) && (num[toks[j].w] === 100 || num[toks[j].w] === 1000) && v < num[toks[j].w]) {
        v *= num[toks[j].w]; j++;
        const after = val(toks[j]);
        if (after != null && after < v) { v += after; j++; }
      }

      // "one point six" / "un virgule six" -> 1.6
      if (toks[j] && pack.decimalSet.has(toks[j].w)) {
        const dec = val(toks[j + 1]);
        if (dec != null && dec >= 0) {
          v += dec / Math.pow(10, String(Math.round(dec)).length);
          j += 2;
        }
      }

      out.push({ w: String(v), n: v, src, span: j - i });
      i = j;
    }
    return out;
  }

  /** "one" and "un" are numbers about a tenth of the time they are said;
      the rest of the time they are "the mitral one" and "un chien". Taken
      alone they are dropped as the stop words they usually are — inside a
      longer number ("one point six", "cent un") they were folded already
      and never reach here. */
  const AMBIGUOUS_ONE = new Set(['one', 'un', 'une', 'uno', 'una', 'a']);

  function tokenise(text, lang) {
    const pack = PACKS[lang] || PACKS.en;
    return foldNumbers(rawTokens(preclean(text, pack)), pack);
  }

  /* =========================================================
     4 · STEMS AND SIMILARITY
     ========================================================= */

  /** Deliberately shallow: enough that plurals and genders stop being
      different words, not so much that different words collapse into
      one. Fuzzy comparison below catches whatever this misses. */
  function stem(w, lang) {
    if (w.length < 5) return w;
    let s = w;
    if (lang === 'fr') {
      s = s.replace(/(aux)$/, 'al').replace(/(eaux)$/, 'eau')
           .replace(/(ements?|ments?)$/, '').replace(/(euses?|eurs?)$/, 'eur')
           .replace(/(ques?)$/, 'que').replace(/(ives?)$/, 'if')
           .replace(/(iques?)$/, 'ique').replace(/[sx]$/, '').replace(/e$/, '');
    } else if (lang === 'es') {
      s = s.replace(/(ciones|cion)$/, 'cion').replace(/(mente)$/, '')
           .replace(/(es)$/, '').replace(/s$/, '').replace(/[oa]$/, '');
    } else {
      s = s.replace(/(ies)$/, 'y').replace(/(sses|shes|ches|xes)$/, '')
           .replace(/(ing|edly|ed|ly)$/, '').replace(/s$/, '');
    }
    return s.length >= 3 ? s : w;
  }

  /** 0..1, 1 being the same string. Levenshtein over the shorter of the
      two lengths, so "arrhythmia" against "arrythmia" — which is what a
      recogniser hands back half the time — still reads as the same word. */
  function similar(a, b) {
    if (a === b) return 1;
    const la = a.length, lb = b.length;
    if (!la || !lb) return 0;
    if (Math.abs(la - lb) / Math.max(la, lb) > 0.5) return 0;
    let prev = new Array(lb + 1);
    let cur = new Array(lb + 1);
    for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) {
      cur[0] = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= lb; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      const t = prev; prev = cur; cur = t;
    }
    return 1 - prev[lb] / Math.max(la, lb);
  }

  /* --- initials -------------------------------------------------------
     Vet medicine runs on initials and a player says whichever form they
     think in, so HCM and "hypertrophic cardiomyopathy" have to be the
     same answer. Plain first-letters is not enough: the M of HCM comes
     out of the middle of cardioMyopathy, as does the A of DKA and the V
     of AV. So a word may supply several letters, as long as they appear
     in it in order and the first of them starts the word.
  --------------------------------------------------------------------- */

  const looksLikeAcronym = (w) => w.length >= 2 && w.length <= 6 && !/\d/.test(w);

  /** Can `acr` be spelled out of the words starting at `words[i]`?
      Returns how many words it takes, or 0.

      Backtracks, because greedy does the wrong thing: ARVC against
      "arrhythmogenic right ventricular cardiomyopathy" would let the
      first word swallow the R that belongs to `right` and then fail. */
  function acronymSpan(acr, words, i) {
    const go = (k, wi) => {
      if (k === acr.length) return wi - i;
      if (wi >= words.length) return 0;
      const w = words[wi];
      if (w[0] !== acr[k]) return 0;               // a word must start a letter

      // This word gives one letter…
      let used = go(k + 1, wi + 1);
      if (used) return used;
      // …or several, in the order they sit inside it: cardioMyopathy.
      let cursor = 1, kk = k + 1;
      while (kk < acr.length) {
        const at = w.indexOf(acr[kk], cursor);
        if (at < 0) break;
        cursor = at + 1; kk++;
        used = go(kk, wi + 1);
        if (used) return used;
      }
      return 0;
    };
    return go(0, i);
  }

  /** Any run of `words` that spells `acr`. */
  function acronymHit(acr, words) {
    if (!looksLikeAcronym(acr)) return false;
    for (let i = 0; i < words.length; i++) if (acronymSpan(acr, words, i)) return true;
    return false;
  }

  /** The other direction: the player said "HCM" and the card spells it
      out. Hands back stand-in spoken terms for the words the acronym
      covers, so the normal scoring sees them as said. */
  function expandAcronyms(spokenTerms, referenceText, lang) {
    const words = tokenise(referenceText, lang).filter((t) => t.num == null && t.w.length > 1).map((t) => t.w);
    if (!words.length) return spokenTerms;
    const extra = [];

    for (const s of spokenTerms) {
      if (s.num != null || !looksLikeAcronym(s.w)) continue;
      for (let i = 0; i < words.length; i++) {
        const used = acronymSpan(s.w, words, i);
        if (!used) continue;
        for (let k = 0; k < used; k++) {
          const w = words[i + k];
          extra.push({ key: stem(w, lang), w, num: null, stem: stem(w, lang), weight: s.weight / used });
        }
        break;
      }
    }
    return extra.length ? spokenTerms.concat(extra) : spokenTerms;
  }

  /* =========================================================
     5 · WHAT AN ANSWER IS MADE OF
     ========================================================= */

  let DF = null;        // term -> in how many answers of the bank it appears
  let DOCS = 0;

  /** Weigh every term by how rare it is across the bank, so `pimobendan`
      is most of a card and `dog` is nearly none of it. Called once, from
      Bank, whenever the bank changes. */
  function indexBank(questions) {
    DF = new Map();
    DOCS = 0;
    picks = new WeakMap();      // which option is right is weighed against the bank
    for (const q of questions || []) {
      const lang = detect(`${q.question} ${q.answer}`);
      const seen = new Set();
      for (const t of tokenise(q.answer || '', lang)) {
        const k = stem(t.w, lang);
        if (!seen.has(k)) { seen.add(k); DF.set(k, (DF.get(k) || 0) + 1); }
      }
      DOCS++;
    }
    return DOCS;
  }

  const MAX_IDF = 8;

  function idf(key) {
    if (!DF || !DOCS) return 4;                     // un-indexed: everything equal
    const df = DF.get(key) || 0;
    return Math.min(MAX_IDF, Math.log((DOCS + 1) / (df + 1)) + 1);
  }

  /** The terms of a piece of text, with a weight each. Stop words and
      clinical filler are dropped; what is left is what the player has
      to have said.

      `opts.quantitative` is set when the question asked for a figure. The
      figure is then the answer and the sentence around it is set dressing
      — "1.6" answers "what is the upper limit of the LA/Ao ratio" as
      completely as reciting the card does. */
  function termsOf(text, lang, opts = {}) {
    const pack = PACKS[lang] || PACKS.en;
    const toks = tokenise(text, lang);
    const out = [];
    const seen = new Map();

    for (const t of toks) {
      const w = t.w;
      if (t.n != null && t.span === 1 && AMBIGUOUS_ONE.has(t.src)) continue;
      if (t.n == null) {
        if (w.length < 2) continue;
        if (pack.stopSet.has(w) || pack.fillerSet.has(w)) continue;
      }
      const key = t.n != null ? `#${t.n}` : stem(w, lang);
      if (seen.has(key)) continue;

      let weight = t.n != null ? idf(key) * 1.35 : idf(key);
      if (t.n == null && w.length <= 3) weight *= 0.7;      // mm, iu, av: real but small
      if (t.n == null && WEAK.has(w)) weight *= 0.35;
      if (opts.quantitative) weight *= t.n != null ? 2.6 : 0.45;
      const term = { key, w, num: t.n, stem: t.n != null ? key : stem(w, lang), weight, hit: 0 };
      seen.set(key, term);
      out.push(term);
    }

    // A range reads as one fact, not two: "15-16 mm" is answered by 15.
    if (opts.ranges !== false) collapseRanges(out, text);
    return out;
  }

  /** "90 - 100 mmHg", "15–16 mm", "30 to 50%": the two numbers are the
      ends of one number, and either end — or anything between — is the
      answer. */
  function collapseRanges(terms, text) {
    const s = flatten(text);
    const re = /(\d+(?:[.,]\d+)?)\s*(?:-|to|a|hasta|au?|and|et|y)\s*(\d+(?:[.,]\d+)?)/g;
    let m;
    while ((m = re.exec(s))) {
      const lo = parseFloat(m[1].replace(',', '.'));
      const hi = parseFloat(m[2].replace(',', '.'));
      if (!(hi > lo) || hi / lo > 100) continue;
      const a = terms.find((t) => t.num === lo);
      const b = terms.find((t) => t.num === hi);
      if (!a || !b) continue;
      a.range = [lo, hi];
      b.merged = true;                       // scored through its partner
    }
    for (let i = terms.length - 1; i >= 0; i--) if (terms[i].merged) terms.splice(i, 1);
  }

  /* =========================================================
     6 · MATCHING
     ========================================================= */

  const FUZZ = 0.84;      // below this two words are simply different

  /** How well one term of the reference was covered by what was said. */
  function matchTerm(term, spoken, lang) {
    if (term.num != null) {
      for (const s of spoken) {
        if (s.num == null) continue;
        if (term.range) {
          if (s.num >= term.range[0] - 1e-9 && s.num <= term.range[1] + 1e-9) return 1;
        } else if (s.num === term.num) return 1;
        else if (term.num !== 0 && Math.abs(s.num - term.num) / Math.abs(term.num) <= 0.02) return 0.9;
      }
      return 0;
    }

    let best = 0;
    for (const s of spoken) {
      if (s.num != null) continue;
      if (s.w === term.w || s.stem === term.stem) return 1;
      const sim = Math.max(similar(s.w, term.w), similar(s.stem, term.stem));
      if (sim > best) best = sim;
    }
    if (best >= FUZZ) return best;

    // The card says HCM and the player spelled it out. (Said the other way
    // round, expandAcronyms has already put the words into `spoken`.)
    if (acronymHit(term.w, spoken.filter((s) => s.num == null).map((s) => s.w))) return 0.95;
    return 0;
  }

  /* =========================================================
     7 · SCORING
     ========================================================= */

  /* --- what kind of thing was asked for -------------------------------
     A question that asks for a figure is answered by the figure. This is
     the difference between a scorer that works on this bank and one that
     does not, because the cards answer "at what diameter…" with a whole
     sentence and the player just says the number.
  --------------------------------------------------------------------- */
  const ASKS_A_FIGURE = [
    /\bhow (?:much|many|long|often|fast|old|high|low|big|wide|deep)\b/,
    /\bat what\b/, /\bby what\b/, /\bwithin what\b/,
    /\bcombien\b/, /\ba partir de qu/, /\bau bout de\b/, /\bdans quel delai\b/,
    /\bcuant[oa]s?\b/, /\ba partir de qu/, /\ben cuanto\b/,
  ];

  /** The nouns that name a measurement, in all three languages at once —
      they barely overlap, so one list does. */
  const MEASURED = new RegExp('\\b(?:'
    + 'value|limit|range|ratio|dose|dosage|rate|diameter|pressure|concentration|level|threshold'
    + '|percentage|number|volume|weight|temperature|duration|age|size|count|interval|half.life|dosing'
    + '|valeur|limite|posologie|taux|diametre|pression|seuil|pourcentage|nombre|poids|temperature'
    + '|duree|taille|intervalle|rapport|delai|frequence|demi.vie'
    + '|valor|dosis|tasa|presion|umbral|porcentaje|numero|peso|temperatura|duracion|edad|tamano'
    + '|intervalo|relacion|frecuencia'
    + ')\\b');

  /** Does this question want a figure back? Only asked of cards whose
      answer actually holds one, which is what keeps it from firing on
      every question that happens to mention a dose. */
  function isQuantitative(questionText, referenceTerms) {
    if (!referenceTerms.some((t) => t.num != null)) return false;
    const s = flatten(questionText);
    return ASKS_A_FIGURE.some((re) => re.test(s)) || MEASURED.test(s);
  }

  /** Terms the question already handed over are context, not answer.
      Half the bank's answers restate the question before answering it,
      and repeating the question back is not knowing the answer, so a
      term the player was just handed is worth almost nothing. What is
      scored is what the player added: "mitral" fully answers "which
      heart valve…", because the valve was never the part in doubt. */
  const CONTEXT_DISCOUNT = 0.06;

  /** Extra material is free up to half the weight of the answer; past
      that it is a player listing possibilities and hoping one lands. */
  const NOISE_FREE = 0.5;
  const NOISE_COST = 0.3;

  /** How far below the bar still counts as "nearly" — the difference
      between "no" and "you are on it, say it properly". Proportional to
      the bar, so half an easy answer ("polyuria", when the card wants
      polyuria and polydipsia) reads as near, while the same 45% against
      a red card, where 45% is roughly what saying nothing useful scores,
      does not. */
  const NEAR_RATIO = 0.55;

  function weigh(terms) { return terms.reduce((s, t) => s + t.weight, 0); }

  /** Score one candidate answer text against what was said. */
  function scoreAgainst(refTerms, spoken, lang) {
    const total = weigh(refTerms);
    if (!total) return { score: 0, matched: [], missed: [] };

    let got = 0;
    const matched = [], missed = [];
    for (const t of refTerms) {
      const m = matchTerm(t, spoken, lang);
      got += t.weight * m;
      (m >= 0.5 ? matched : missed).push(t);
      t.hit = m;
    }
    const recall = got / total;

    // What was said that the answer has no room for.
    let noise = 0;
    for (const s of spoken) {
      const covered = refTerms.some((t) => matchTerm(t, [s], lang) >= 0.5);
      if (!covered) noise += s.weight;
    }
    const excess = Math.max(0, noise / total - NOISE_FREE);
    const penalty = 1 - NOISE_COST * Math.min(1, excess);

    return { score: Math.max(0, Math.min(1, recall * penalty)), matched, missed };
  }

  /** Split a prose answer into the pieces a player might legitimately
      answer with: the whole thing, each sentence, and — when the answer
      is plainly a list of alternatives — each item on its own. */
  function targets(reference, lang) {
    const out = [{ text: reference, kind: 'whole' }];

    const sentences = reference.split(/(?<=[.!?])\s+|\s*\n+\s*/).map((s) => s.trim()).filter((s) => s.length > 2);
    if (sentences.length > 1) {
      sentences.forEach((s, i) => out.push({ text: s, kind: i === 0 ? 'lead' : 'sentence' }));
    }

    // "Persian - maine coon - ragdoll - sphynx": name one and you named it.
    const parts = reference.split(/\s*[\/;]\s*|\s+-\s+|\s*–\s*|,\s+(?=[a-zA-Z])/)
      .map((s) => s.trim().replace(/^(?:or|ou|o)\s+/i, '')).filter(Boolean);
    const looksLikeList = parts.length >= 2
      && parts.every((p) => p.split(/\s+/).length <= 5)
      && !/\d\s*(?:-|to|a)\s*\d/.test(flatten(reference));      // that is a range, not a list
    if (looksLikeList) for (const p of parts) out.push({ text: p, kind: 'alternative' });

    return out;
  }

  /**
   * Score a spoken answer against a card.
   *
   *   spoken     what the recogniser heard
   *   question   { question, answer, accept?, choices?, correct? }
   *   opts       { lang, need }
   *
   * Returns { score, need, pass, near, heard, matched, missed, lang }.
   */
  function score(spoken, question, opts = {}) {
    const heard = String(spoken || '').trim();
    const reference = String((question && (question.accept || question.answer)) || '').trim();
    const lang = opts.lang && PACKS[opts.lang] ? opts.lang
      : detect(`${(question && question.question) || ''} ${reference}`);

    const need = opts.need != null ? opts.need : 0.8;
    const empty = { score: 0, need, pass: false, near: false, heard, matched: [], missed: [], lang };
    if (!heard || !reference) return empty;

    // A card whose whole answer is "Oui." / "Sí." leaves the term scorer
    // nothing to weigh: in French and Spanish the verdict word is itself a
    // stop word, so the reference comes out empty and every player fails,
    // however plainly they said it. Read it as the verdict it is — but only
    // when there is genuinely nothing else to score on, since "Yes." in
    // English is a term like any other and grades better as one. A card
    // that *asks* for a verdict is a tf pick and never reaches here; this
    // is the open question that happens to be answered by one.
    const refVerdict = termsOf(reference, lang).length ? null : bareVerdict(reference, lang);
    if (refVerdict != null) {
      const said = matchTrueFalse(heard, lang);
      const pass = said != null && said === refVerdict;
      return { ...empty, score: pass ? 1 : 0, pass, kind: 'verdict' };
    }

    const asked = (question && question.question) || '';
    const quantitative = isQuantitative(asked, termsOf(reference, lang));

    let spokenTerms = termsOf(heard, lang, { ranges: false, quantitative });
    if (!spokenTerms.length) return empty;
    spokenTerms = expandAcronyms(spokenTerms, reference, lang);

    // Terms the question gave away are worth a fraction of a term nobody
    // handed the player.
    const askedKeys = new Set(termsOf(asked, lang).map((t) => t.key));

    let best = null;
    for (const target of targets(reference, lang)) {
      const terms = termsOf(target.text, lang, { quantitative });
      if (!terms.length) continue;

      // An answer made only of the question's own words has to be scored
      // on those words — there is nothing else to score it on.
      const novel = terms.filter((t) => !askedKeys.has(t.key));
      if (novel.length) {
        for (const t of terms) {
          // A question that offers the figures — "~5mm? ~10mm? ~15mm?" —
          // has not given the answer away. Picking the right one out of
          // the list is the entire question.
          if (quantitative && t.num != null) continue;
          if (askedKeys.has(t.key)) t.weight *= CONTEXT_DISCOUNT;
        }
      }

      const r = scoreAgainst(terms, spokenTerms, lang);

      // Answering one sentence of a three-sentence answer is answering the
      // card if that sentence is where the information is. Weigh the part
      // by how much of the whole it carries — except for the first
      // sentence, which in this bank is the answer, with the rest of the
      // card explaining it. "Concentric hypertrophy." is the whole of what
      // anybody says out loud; the paragraph after it is for reading.
      let credit = 1;
      if (target.kind === 'sentence' || target.kind === 'lead') {
        const share = weigh(terms) / Math.max(1, weigh(termsOf(reference, lang, { quantitative })));
        const floor = target.kind === 'lead' ? 0.86 : 0.8;
        credit = floor + (1 - floor) * Math.min(1, share * 2);
      }

      const value = r.score * credit;
      if (!best || value > best.score) {
        best = { score: value, matched: r.matched, missed: r.missed, kind: target.kind, target: target.text };
      }
    }

    if (!best) return empty;
    const s = Math.round(best.score * 1000) / 1000;
    return {
      score: s,
      need,
      pass: s >= need,
      near: s < need && s >= need * NEAR_RATIO,
      heard,
      matched: best.matched.map((t) => t.w),
      missed: best.missed.map((t) => t.w),
      kind: best.kind,
      lang,
    };
  }

  /* =========================================================
     6 · CLOSED CARDS — true/false, and multiple choice

     A card whose answer is a pick rather than a sentence. Nothing
     below scores prose: the player either named the right one or
     they did not. That is also why the game gives them a single
     try at it — see Game.voiceTries(). There is no "more precise"
     second go at a card with two options on it, only the other
     option, and guessing your way in is not answering.
     ========================================================= */

  /** How the bank asks for a verdict, in all three languages. */
  const TF_ASKED = /\b(true or false|true\s*\/\s*false|vrai ou faux|vrai\s*\/\s*faux|verdadero o falso|verdadero\s*\/\s*falso|cierto o falso)\b/;

  const TF_TRUE = new Set(`true vrai vraie verdadero verdadera verdad cierto cierta
                           yes yeah yep yup oui ouais correct correcte correcto correcta`.split(/\s+/));
  const TF_FALSE = new Set(`false faux fausse falso falsa
                            no non nope nah incorrect incorrecte incorrecto incorrecta`.split(/\s+/));

  /** "it is not true" is an answer of false. Only ever read backwards from
      a verdict word, and only a couple of words back — beyond that "no" in
      one clause has nothing to do with "true" in the next. */
  const TF_NEG = new Set(`not no non ne n't nt pas jamais never nunca tampoco neither nor ni`.split(/\s+/));
  const isNeg = (w) => TF_NEG.has(w) || /n't$/.test(w);

  /** "no idea" is a player saying they do not know, not a player saying
      false — and on a card with two options, half of not knowing would
      otherwise win the card. */
  const TF_SHRUG = new Set(`idea ideas clue clues`.split(/\s+/));

  /** Is this word a verdict on its own? "si" is yes in Spanish and "if" in
      French — worth reading only in the language where it answers. */
  const isVerdictWord = (w, lang) =>
    TF_TRUE.has(w) || TF_FALSE.has(w) || (w === 'si' && lang === 'es');

  /** Every true/false word in a piece of text, in order, with the ones a
      negation turns over already turned. */
  function verdicts(text, lang) {
    const words = flatten(text).split(/[^a-z']+/).filter(Boolean);
    const out = [];
    words.forEach((w, i) => {
      const yes = TF_TRUE.has(w) || (w === 'si' && lang === 'es');
      const nay = TF_FALSE.has(w) && !TF_SHRUG.has(words[i + 1]);
      if (!yes && !nay) return;
      let v = yes;
      for (let j = Math.max(0, i - 2); j < i; j++) {
        if (!isNeg(words[j])) continue;
        /* "no" is both a verdict and a negation. Said right against
           another verdict — "no, false" — it is emphasis and changes
           nothing; with a verb between them — "no es cierto", "ce n'est
           pas vrai" — it is the negation it looks like. */
        if (i - j === 1 && isVerdictWord(words[j], lang)) continue;
        v = !v;
        break;
      }
      out.push(v);
    });
    return out;
  }

  /** The verdict a one-word answer simply *is* — "Yes.", "Non.", "Sí." —
      or null for an answer with anything more to it than that. */
  function bareVerdict(text, lang) {
    const words = flatten(text).split(/[^a-z']+/).filter(Boolean);
    if (words.length !== 1 || !isVerdictWord(words[0], lang)) return null;
    const v = verdicts(text, lang);
    return v.length ? v[0] : null;
  }

  /** The card's own verdict, read off the front of its answer — the bank
      writes them as "False. There is limited evidence that…". Null when
      the answer does not open on one, which is what keeps a question that
      merely says "true or false" in passing from being graded as one. */
  function cardVerdict(question) {
    const answer = String((question && (question.accept || question.answer)) || '');
    const lead = answer.split(/(?<=[.!?])\s+|[\n—–:;,]/)[0] || '';
    const v = verdicts(lead, detect(answer));
    return v.length ? v[0] : null;
  }

  /** What the player said: true, false, or null for neither. The last one
      said is the one meant — "true or false… false" is an answer of false,
      and so is "no, not true". */
  function matchTrueFalse(spoken, lang) {
    const v = verdicts(spoken, lang || detect(spoken));
    return v.length ? v[v.length - 1] : null;
  }

  function isTrueFalse(question) {
    if (!question || (question.choices && question.choices.length)) return false;
    if (!TF_ASKED.test(flatten(question.question || ''))) return false;
    return cardVerdict(question) != null;
  }

  /** Multiple choice: "B", or the text of B. Returns the index, or -1. */
  function matchChoice(spoken, choices, lang) {
    const heard = flatten(spoken);
    if (!heard || !choices || !choices.length) return -1;
    const l = lang || detect(spoken);

    const letters = 'abcde';
    const solo = heard.replace(/[^a-z0-9]/g, '');
    if (solo.length === 1 && letters.indexOf(solo) >= 0 && letters.indexOf(solo) < choices.length) {
      return letters.indexOf(solo);
    }
    const spokenTerms = termsOf(heard, l, { ranges: false });
    let best = -1, bestScore = 0;
    choices.forEach((c, i) => {
      const r = scoreAgainst(termsOf(c, l), spokenTerms, l);
      if (r.score > bestScore) { bestScore = r.score; best = i; }
    });
    return bestScore >= 0.6 ? best : -1;
  }

  /* --- the options a card hides inside its own question ----------------
     This bank has no options column. It writes them into the question
     instead, the way a person writing questions in a document does:

       "At what approximate diameter of left atrial dilation is a cat
        considered at risk for thrombus formation: ~5mm? ~10mm? ~15mm?"

     That is a multiple choice with three buttons on it, and there are
     about two hundred of them. So they are pulled back out: the run of
     short pieces ending in "?" is the option list, and whatever comes
     before the colon (or the full stop) is the question.

     Everything here errs towards leaving a card alone. A question that
     is really two questions — "…? why?" — must not become an option
     list, so anything that reads as a question of its own is refused,
     and so is anything too long to be a button.
  --------------------------------------------------------------------- */

  const OPT_MAX_WORDS = 10;
  const OPT_MAX_CHARS = 80;

  /** An option is a thing you pick, never a question you answer. */
  const OPT_ASKS = /^(what|which|who|whom|why|how|where|when|give|name|list|describe|explain|quel|quelle|quels|combien|pourquoi|comment|donne|cite|cual|cuanto|como|por que)\b/i;

  /** A figure, however it is written: 15, ~35%, <2mm, 6-8. */
  const FIGURE = /^[~<>≤≥±≈]*\d/;

  const wordCount = (s) => s.split(/\s+/).filter(Boolean).length;

  /** Notion strikethrough survives the export; it is not part of the text. */
  const tidy = (s) => String(s == null ? '' : s).replace(/~~/g, '').replace(/\s+/g, ' ').trim();

  /** Strip the bullets, dashes and "or" that separate one option from
      the next, leaving the option itself. */
  // `¿`/`¡` lead each Spanish option because the list is split on '?', so
  // correctly punctuated Spanish hands every option an opening mark that
  // belongs to the sentence, not to the button label.
  const trimOption = (s) => tidy(s)
    .replace(/^[\s\-–—•*¿¡]+/, '')
    .replace(/[\s\-–—•*,;.]+$/, '')
    // Spanish turns "o" into "u" before an o- sound — "¿u 8-10 semanas?" —
    // and "y" into "e" before an i- sound, so both spellings have to go.
    .replace(/^(?:or|ou|o|u|and|et|y|e)\s+/i, '')
    .trim();

  function isOption(s) {
    if (!s) return false;
    if (s.length > OPT_MAX_CHARS || wordCount(s) > OPT_MAX_WORDS) return false;
    // Flattened, so the accents the Spanish actually carries are read:
    // "¿y por qué?" is the same question word as the listed "por que".
    if (OPT_ASKS.test(flatten(s))) return false;
    // "(both A. phagocytophylum and A. platys)" cut in half is not an option
    if ((s.match(/\(/g) || []).length !== (s.match(/\)/g) || []).length) return false;
    return /[a-z0-9]/i.test(s);
  }

  /** { stem, choices, tail } if the question carries its own option list,
      otherwise null. `tail` is the rest of the sentence when the options
      sit in the middle of it — "…regained ~35%? ~55%? ~75%? of their
      strength?" — so the question still reads whole with the options
      lifted out of it. */
  function parseOptions(questionText) {
    const text = tidy(questionText);
    const parts = text.split('?');
    if (parts.length < 3) return null;            // needs two "?" at the very least
    let tail = parts.pop();                       // whatever followed the last one

    const raw = parts.slice(1).filter((s) => trimOption(s));   // "? ?" is one option, not two
    const options = raw.map(trimOption);
    if (!options.length) return null;

    /* A last piece that is not an option, or that breaks the pattern the
       others keep, is the end of the sentence rather than a choice:
         "…Spironolactone? Or hydrochlorothiazide? and why?"
         "…~35%? ~55%? ~75%? of their strength?"
       It goes back onto the tail as it was written. */
    const last = () => options[options.length - 1];
    const strays = options.length >= 3
      && (!isOption(last())
        || (options.slice(0, -1).every((o) => FIGURE.test(o)) && !FIGURE.test(last())));
    if (strays) { tail = `${tidy(raw[options.length - 1])}? ${tail}`; options.pop(); }

    if (!options.every(isOption)) return null;
    const figures = options.every((o) => FIGURE.test(o));

    const head = parts[0];
    let stem = head, first = null;

    // The first option usually sits at the end of the head, after the
    // colon that introduces the list — or after the full stop, when the
    // list is a sentence of its own. Two lowercase letters before that
    // stop, so "E. coli" is not read as the end of anything.
    let cut = head.lastIndexOf(':');
    let afterStop = false;
    if (cut < 0) {
      const re = /[a-z]{2}\.\s+(?=\S)/g;
      let m; while ((m = re.exec(head))) cut = m.index + 2;
      afterStop = cut >= 0;
    }
    if (cut >= 0) {
      const cand = trimOption(head.slice(cut + 1));
      // A sentence break is weaker evidence than a colon, so it only
      // counts when the piece it hands over looks like the other options.
      if (isOption(cand) && (!afterStop || !figures || FIGURE.test(cand))) {
        first = cand;
        stem = head.slice(0, cut);
      }
    }
    // No punctuation to cut on, but every option is a figure — then the
    // head ends in one too: "…is 26%? 35%? 53%? more effective."
    if (!first && figures) {
      const re = /[~<>≤≥±≈]*\d\S*/g;
      let m, at = -1; while ((m = re.exec(head))) at = m.index;
      if (at > 0) {
        const cand = trimOption(head.slice(at));
        const rest = head.slice(0, at);
        if (isOption(cand) && !cand.includes('.') && wordCount(cand) <= 5 && wordCount(rest.trim()) >= 3) {
          first = cand;
          stem = rest;
        }
      }
    }

    const choices = first ? [first, ...options] : options;
    if (choices.length < 2) return null;
    const lower = choices.map((c) => c.toLowerCase());
    if (new Set(lower).size !== lower.length) return null;   // the same option twice is a mis-read

    stem = tidy(stem).replace(/[\s:;,.]+$/, '');
    tail = tidy(tail).replace(/^[\s\-–—]+|[\s\-–—]+$/g, '');
    if (!/[a-z0-9]/i.test(tail)) tail = '';       // a stray "-" is not a sentence
    return stem ? { stem, choices, tail } : null;
  }

  /* --- what the card asks you to pick ---------------------------------
     One question for the whole game: is this card answered by choosing?
     Three ways it can be, in order of how much they are to be trusted —
     the options an imported file spelled out, a verdict the answer opens
     on, and the options the question keeps inside itself.

     A pick is only ever reported when the right one is known, because
     the point of it is a button the game can grade. Which one is right
     is read off the answer with the same matcher that grades a spoken
     pick; when that cannot decide — eight cards in this bank, where the
     answer paraphrases its own option — the card stays an ordinary open
     question and nothing is lost.
  --------------------------------------------------------------------- */

  let picks = new WeakMap();

  function pick(question) {
    if (!question) return null;
    const memo = picks.get(question);
    // Questions are edited in place by ✎ Fix this card, so the memo is
    // only good for the text it was made from.
    if (memo && memo.q === question.question && memo.a === (question.accept || question.answer)) return memo.pick;

    const found = computePick(question);
    picks.set(question, { q: question.question, a: question.accept || question.answer, pick: found });
    return found;
  }

  function computePick(question) {
    const answer = String(question.accept || question.answer || '');

    if (question.choices && question.choices.length >= 2 && question.correct != null) {
      return { kind: 'mcq', choices: question.choices.slice(), correct: question.correct, stem: null, tail: '' };
    }
    const verdict = isTrueFalse(question) ? cardVerdict(question) : null;
    if (verdict != null) {
      return { kind: 'tf', choices: null, correct: verdict ? 0 : 1, stem: null, tail: '' };
    }
    const parsed = parseOptions(question.question || '');
    if (!parsed) return null;

    const correct = matchChoice(answer, parsed.choices, detect(`${question.question} ${answer}`));
    if (correct < 0) return null;          // ungradeable: leave it as prose
    return { kind: 'mcq', choices: parsed.choices, correct, stem: parsed.stem, tail: parsed.tail };
  }

  /** 'mcq' | 'tf' | null — what kind of pick the card asks for, if any. */
  function closedKind(question) {
    const p = pick(question);
    return p ? p.kind : null;
  }

  return {
    score, matchChoice, indexBank, detect,
    pick, closedKind, isTrueFalse, matchTrueFalse, cardVerdict,
    // exposed for tools/judge-test.js
    _internals: { flatten, tokenise, termsOf, stem, similar, targets, idf, isQuantitative, NEAR_RATIO, parseOptions },
  };
})();

/* Loaded from node by tools/judge-test.js as well as by the page. */
if (typeof module !== 'undefined' && module.exports) module.exports = Judge;
