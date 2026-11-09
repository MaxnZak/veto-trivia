import type { Locale } from "@vet-rounds/domain"

/*
 * Per-language word lists. Every word is stored already stripped of its
 * accents, because that is the shape every comparison happens in (see flatten).
 */

export interface LanguagePack {
  readonly stop: ReadonlySet<string>
  /** Stop words no other language shares: what language detection counts. */
  readonly ownStop: ReadonlySet<string>
  /** Words a vet answer leans on without saying anything. */
  readonly filler: ReadonlySet<string>
  readonly numbers: Readonly<Record<string, number>>
  readonly decimal: ReadonlySet<string>
  readonly percent: RegExp
}

const words = (s: string): Set<string> => new Set(s.split(/\s+/).filter(Boolean))

const RAW = {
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
    filler: `answer question case patient animal cause causes caused common commonly typical typically
      usually often associated related due considered known called name named form type kind
      sign signs symptom symptoms clinical result results lead leads present presents presence
      seen found occur occurs occurring generally mainly mostly particularly especially
      approximately roughly around about likely possible possibly may might can could should`,
    numbers: {
      zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
      ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
      seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
      sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
      first: 1, second: 2, third: 3, fourth: 4, fifth: 5, half: 0.5,
    },
    decimal: ["point"],
    percent: /\b(per\s*cent|percent)\b/g,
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
    numbers: {
      zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8,
      neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
      vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, septante: 70,
      octante: 80, nonante: 90, cent: 100, cents: 100, mille: 1000,
      premier: 1, premiere: 1, deuxieme: 2, troisieme: 3, demi: 0.5, demie: 0.5,
    },
    decimal: ["virgule"],
    percent: /\b(pour\s*cent|pourcent|pourcentage)\b/g,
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
    numbers: {
      cero: 0, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8,
      nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16,
      diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22,
      treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80,
      noventa: 90, cien: 100, ciento: 100, mil: 1000,
      primero: 1, primera: 1, segundo: 2, segunda: 2, tercero: 3, medio: 0.5, media: 0.5,
    },
    decimal: ["coma", "punto"],
    percent: /\b(por\s*ciento|porciento|porcentaje)\b/g,
  },
} as const

const LANGS = ["en", "fr", "es"] as const satisfies ReadonlyArray<Locale>

type RawPack = (typeof RAW)[Locale]

const stopOf = (raw: RawPack): Set<string> => words(raw.stop)

/* A stop word shared with another language says nothing about which one this
   is ("la", "si"), so detection only counts the words a language has to itself. */
const build = (lang: Locale): LanguagePack => {
  const raw = RAW[lang]
  const stop = stopOf(raw)
  const others = LANGS.filter((l) => l !== lang).map((l) => stopOf(RAW[l]))
  return {
    stop,
    ownStop: new Set([...stop].filter((w) => !others.some((o) => o.has(w)))),
    filler: words(raw.filler),
    numbers: raw.numbers,
    decimal: new Set<string>(raw.decimal),
    percent: raw.percent,
  }
}

export const PACKS: Readonly<Record<Locale, LanguagePack>> = { en: build("en"), fr: build("fr"), es: build("es") }

export const LANGUAGES = LANGS

/** Marks that belong to one language only: Spanish opening marks, French elision. */
export const MARKS: Partial<Record<Locale, RegExp>> = { fr: /(?:^|[\s(])(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu)'/, es: /[¿¡]/ }

/**
 * Words that carry a sentence without carrying the answer. Rarity weighs a
 * term, and "exceeds" is rare while meaning nothing clinically, so these are
 * made light (not dropped).
 */
export const WEAK = words(`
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
`)

/** Units said a dozen ways and meaning one thing. Longest first. */
export const UNITS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(millimet(?:er|re)s? of mercury|mm de mercure|milimetros de mercurio|mm hg)\b/g, "mmhg"],
  [/\b(beats? per minute|battements? par minute|latidos? por minuto|bpm)\b/g, "bpm"],
  [/\b(international units?|unites? internationales?|unidades? internacionales?|ui|iu)\b/g, "iu"],
  [/\b(degrees? (?:celsius|centigrade)|degres? celsius|grados? (?:celsius|centigrados?))\b/g, "celsius"],
  [/\b(millimet(?:er|re)s?|millimetres?|milimetros?)\b/g, "mm"],
  [/\b(centimet(?:er|re)s?|centimetres?|centimetros?)\b/g, "cm"],
  [/\b(microgram(?:me)?s?|microgramos?|mcg|ug)\b/g, "mcg"],
  [/\b(milligram(?:me)?s?|milligrammes?|miligramos?)\b/g, "mg"],
  [/\b(kilogram(?:me)?s?|kilogrammes?|kilogramos?|kilos?)\b/g, "kg"],
  [/\b(gram(?:me)?s?|grammes?|gramos?)\b/g, "g"],
  [/\b(millilit(?:er|re)s?|millilitres?|mililitros?)\b/g, "ml"],
  [/\b(lit(?:er|re)s?|litres?|litros?)\b/g, "l"],
  [/\b(hours?|heures?|horas?)\b/g, "h"],
  [/\b(minutes?|minutos?)\b/g, "min"],
  [/\b(seconds?|secondes?|segundos?)\b/g, "sec"],
  [/\b(percentages?|pourcentages?|porcentajes?)\b/g, "%"],
]
