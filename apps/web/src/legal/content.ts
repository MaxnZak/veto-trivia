import type { Locale } from "@vet-rounds/domain"
import { HOSTS, OPERATOR } from "./operator"

/*
 * The three legal texts (docs/spec/RGPD.md §7) in each language: privacy
 * policy, terms of use, legal notice. Plain words, short sections. The
 * substance follows RGPD.md; change that document first, then these.
 */

export type LegalDoc = "privacy" | "terms" | "notice"
export const LEGAL_DOCS: ReadonlyArray<LegalDoc> = ["privacy", "terms", "notice"]

export interface LegalText {
  readonly title: string
  readonly sections: ReadonlyArray<{ readonly heading: string; readonly body: ReadonlyArray<string> }>
}

const o = OPERATOR

const fr: Record<LegalDoc, LegalText> = {
  privacy: {
    title: "Politique de confidentialité",
    sections: [
      { heading: "Qui est responsable", body: [`${o.name}, ${o.address}, exploite The Vet Rounds et décide de l’usage des données. Contact : ${o.email}.`] },
      {
        heading: "Ce que nous enregistrons",
        body: [
          "Votre adresse e-mail et votre identifiant Google, pour vous connecter.",
          "Le nom de votre clinique, son pays et son fuseau horaire ; votre nom sur les attestations et votre rôle.",
          "Les séances et les attestations de formation continue : noms saisis à la table, questions posées, résultats, erreurs et réflexion. C’est l’objet même du service.",
          "Les signalements de cartes : votre nom, votre clinique et votre commentaire, visibles des seuls administrateurs.",
          "Des statistiques de réussite par carte, anonymes : aucune personne ni clinique n’y figure.",
        ],
      },
      {
        heading: "Pourquoi, et sur quelle base",
        body: [
          "Le compte, la clinique et les attestations servent à rendre le service que vous demandez (exécution du contrat).",
          "Les signalements, les statistiques anonymes et les journaux techniques servent à corriger et sécuriser le service (intérêt légitime).",
          "Rien n’est vendu, rien ne sert à la publicité. Aucune mesure d’audience, aucun cookie publicitaire.",
        ],
      },
      {
        heading: "Qui voit quoi",
        body: [
          "Le propriétaire d’une clinique lit toutes les attestations de sa clinique, erreurs comprises. Un membre ne lit que les siennes.",
          "Aucune clinique ne voit les données d’une autre.",
          "Nos hébergeurs, Supabase et Railway, traitent les données pour notre compte, dans l’Union européenne, sous contrat. La connexion passe par Google.",
        ],
      },
      {
        heading: "Combien de temps",
        body: [
          "Votre compte : jusqu’à sa suppression. Une attestation : six ans après sa séance, puis elle est effacée.",
          "Une clinique fermée par son propriétaire est effacée 30 jours plus tard, avec toutes ses attestations.",
          "Les liens d’invitation sont effacés 90 jours après leur expiration ; les noms dans les signalements, deux ans après leur traitement. Les journaux techniques : 30 jours.",
        ],
      },
      {
        heading: "Sur votre appareil",
        body: [
          "La partie en cours, une copie des attestations pour jouer hors ligne, la banque de cartes, la langue et le thème restent dans le navigateur. Ce stockage est nécessaire au service et ne demande pas de consentement.",
          "Si vous activez la réponse à voix haute, rien de ce qui est entendu n’est conservé par The Vet Rounds, mais la reconnaissance vocale du navigateur peut passer par le service de son éditeur (c’est le cas de Chrome).",
        ],
      },
      {
        heading: "Vos droits",
        body: [
          "Vous pouvez télécharger vos attestations et supprimer votre compte depuis la page Compte. Vos attestations restent alors à la clinique, à votre nom, comme preuves de formation.",
          `Pour faire rectifier votre nom, faire anonymiser vos attestations ou pour toute autre demande, écrivez à ${o.email}. Réponse sous un mois.`,
          "Vous pouvez aussi saisir l’autorité de protection des données de votre pays : la CNIL en France, l’AEPD en Espagne, l’ICO au Royaume-Uni.",
        ],
      },
    ],
  },
  terms: {
    title: "Conditions d’utilisation",
    sections: [
      { heading: "Le service", body: ["The Vet Rounds est un jeu de questions vétérinaires qui produit des attestations de participation à une activité de formation. Il est gratuit et fourni tel quel, sans garantie de disponibilité."] },
      {
        heading: "Les attestations",
        body: [
          "Une attestation prouve la participation à une séance. Ce n’est pas une formation accréditée : aucune instance vétérinaire (RCVS, Ordre des vétérinaires, Colegios) ne la délivre ni ne la valide.",
          "Chacun reste responsable de déclarer sa formation continue auprès de son instance, et de l’exactitude de sa réflexion.",
        ],
      },
      { heading: "Le contenu", body: ["Les cartes sont un support pédagogique. Elles ne remplacent ni le jugement clinique, ni le résumé des caractéristiques d’un médicament, ni les recommandations en vigueur. Une erreur peut être signalée depuis la carte."] },
      {
        heading: "Votre compte",
        body: [
          "Une personne, un compte, une clinique. Le propriétaire invite et retire les membres, et peut fermer la clinique.",
          "Utilisez à la table le même nom à chaque séance : les attestations sont regroupées par nom.",
          "Nous pouvons retirer une carte, ou suspendre un compte qui abuse du service.",
        ],
      },
      { heading: "Contact", body: [`${o.name}, ${o.address}. ${o.email}.`] },
    ],
  },
  notice: {
    title: "Mentions légales",
    sections: [
      { heading: "Éditeur", body: [`${o.name}`, `${o.address}`, `Contact : ${o.email}`, `Directeur de la publication : ${o.publisher}`] },
      { heading: "Hébergement", body: HOSTS.map((h) => `${h.name} (${h.role.fr}), ${h.address}, ${h.site}`) },
      { heading: "Crédits", body: ["Gravures du jeu : Lorc et Delapouite, game-icons.net, sous licence CC BY 3.0.", "Polices Alfa Slab One et Karla, sous licence SIL Open Font License."] },
    ],
  },
}

const en: Record<LegalDoc, LegalText> = {
  privacy: {
    title: "Privacy policy",
    sections: [
      { heading: "Who is responsible", body: [`${o.name}, ${o.address}, runs The Vet Rounds and decides how data is used. Contact: ${o.email}.`] },
      {
        heading: "What we keep",
        body: [
          "Your email address and Google identifier, to sign you in.",
          "Your practice's name, country and time zone; your name on the records and your role.",
          "Sessions and CPD records: names typed at the table, questions asked, results, misses and reflection. This is what the service is for.",
          "Reports on cards: your name, your practice and your comment, seen only by administrators.",
          "Pass rates per card, anonymous: no person or practice appears in them.",
        ],
      },
      {
        heading: "Why, and on what basis",
        body: [
          "The account, the practice and the records provide the service you ask for (performance of a contract).",
          "Reports, anonymous statistics and technical logs keep the service correct and secure (legitimate interest).",
          "Nothing is sold and nothing is used for advertising. No analytics, no advertising cookies.",
        ],
      },
      {
        heading: "Who sees what",
        body: [
          "A practice owner reads every record of the practice, misses included. A member reads only their own.",
          "No practice sees another's data.",
          "Our hosts, Supabase and Railway, process data on our behalf, in the European Union, under contract. Sign-in goes through Google.",
        ],
      },
      {
        heading: "How long",
        body: [
          "Your account: until you delete it. A record: six years after its session, then it is erased.",
          "A practice closed by its owner is erased 30 days later, with all its records.",
          "Invitation links are erased 90 days after they expire; names in reports, two years after they are handled. Technical logs: 30 days.",
        ],
      },
      {
        heading: "On your device",
        body: [
          "The game in progress, a copy of the records for playing offline, the card bank, the language and the theme stay in the browser. This storage is needed for the service and needs no consent.",
          "If you turn on spoken answers, nothing heard is kept by The Vet Rounds, but the browser's speech recognition may go through its maker's service (Chrome's does).",
        ],
      },
      {
        heading: "Your rights",
        body: [
          "You can download your records and delete your account from the Account page. Your records then stay with the practice, under your name, as evidence of training.",
          `To have your name corrected, your records anonymised, or anything else, write to ${o.email}. We answer within a month.`,
          "You can also contact the data protection authority of your country: the ICO in the United Kingdom, the CNIL in France, the AEPD in Spain.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of use",
    sections: [
      { heading: "The service", body: ["The Vet Rounds is a veterinary quiz game that produces records of participation in a learning activity. It is free and provided as is, with no guarantee of availability."] },
      {
        heading: "The records",
        body: [
          "A record shows participation in a session. It is not an accredited qualification: no veterinary regulator (RCVS, Ordre des vétérinaires, Colegios) awards or endorses it.",
          "Each person remains responsible for logging their CPD with their regulator, and for the accuracy of their reflection.",
        ],
      },
      { heading: "The content", body: ["The cards are teaching material. They do not replace clinical judgement, a medicine's product information or current guidelines. A mistake can be reported from the card."] },
      {
        heading: "Your account",
        body: [
          "One person, one account, one practice. The owner invites and removes members, and can close the practice.",
          "Use the same name at the table every session: records are grouped by name.",
          "We may withdraw a card, or suspend an account that abuses the service.",
        ],
      },
      { heading: "Contact", body: [`${o.name}, ${o.address}. ${o.email}.`] },
    ],
  },
  notice: {
    title: "Legal notice",
    sections: [
      { heading: "Publisher", body: [`${o.name}`, `${o.address}`, `Contact: ${o.email}`, `Responsible for publication: ${o.publisher}`] },
      { heading: "Hosting", body: HOSTS.map((h) => `${h.name} (${h.role.en}), ${h.address}, ${h.site}`) },
      { heading: "Credits", body: ["Game engravings: Lorc and Delapouite, game-icons.net, licensed CC BY 3.0.", "Alfa Slab One and Karla fonts, licensed under the SIL Open Font License."] },
    ],
  },
}

const es: Record<LegalDoc, LegalText> = {
  privacy: {
    title: "Política de privacidad",
    sections: [
      { heading: "Quién es responsable", body: [`${o.name}, ${o.address}, gestiona The Vet Rounds y decide el uso de los datos. Contacto: ${o.email}.`] },
      {
        heading: "Qué guardamos",
        body: [
          "Su dirección de correo y su identificador de Google, para iniciar sesión.",
          "El nombre de su clínica, su país y su zona horaria; su nombre en los certificados y su rol.",
          "Las sesiones y los certificados de formación continuada: nombres escritos en la mesa, preguntas planteadas, resultados, fallos y reflexión. Es el objeto del servicio.",
          "Los avisos sobre cartas: su nombre, su clínica y su comentario, visibles solo para los administradores.",
          "Tasas de acierto por carta, anónimas: no aparece ninguna persona ni clínica.",
        ],
      },
      {
        heading: "Por qué, y con qué base",
        body: [
          "La cuenta, la clínica y los certificados sirven para prestar el servicio que usted pide (ejecución de un contrato).",
          "Los avisos, las estadísticas anónimas y los registros técnicos sirven para corregir y proteger el servicio (interés legítimo).",
          "No se vende nada ni se usa nada para publicidad. Sin medición de audiencia ni cookies publicitarias.",
        ],
      },
      {
        heading: "Quién ve qué",
        body: [
          "El propietario de una clínica lee todos los certificados de la clínica, fallos incluidos. Un miembro solo lee los suyos.",
          "Ninguna clínica ve los datos de otra.",
          "Nuestros proveedores, Supabase y Railway, tratan los datos por cuenta nuestra, en la Unión Europea, bajo contrato. El inicio de sesión pasa por Google.",
        ],
      },
      {
        heading: "Durante cuánto tiempo",
        body: [
          "Su cuenta: hasta que la elimine. Un certificado: seis años después de su sesión; después se borra.",
          "Una clínica cerrada por su propietario se borra 30 días después, con todos sus certificados.",
          "Los enlaces de invitación se borran 90 días después de caducar; los nombres de los avisos, dos años después de tratarlos. Los registros técnicos: 30 días.",
        ],
      },
      {
        heading: "En su dispositivo",
        body: [
          "La partida en curso, una copia de los certificados para jugar sin conexión, el banco de cartas, el idioma y el tema se quedan en el navegador. Este almacenamiento es necesario para el servicio y no requiere consentimiento.",
          "Si activa la respuesta en voz alta, The Vet Rounds no conserva nada de lo que se oye, pero el reconocimiento de voz del navegador puede pasar por el servicio de su fabricante (es el caso de Chrome).",
        ],
      },
      {
        heading: "Sus derechos",
        body: [
          "Puede descargar sus certificados y eliminar su cuenta desde la página Cuenta. Sus certificados se quedan entonces en la clínica, a su nombre, como prueba de formación.",
          `Para corregir su nombre, anonimizar sus certificados o cualquier otra solicitud, escriba a ${o.email}. Respondemos en el plazo de un mes.`,
          "También puede dirigirse a la autoridad de protección de datos de su país: la AEPD en España, la CNIL en Francia, el ICO en el Reino Unido.",
        ],
      },
    ],
  },
  terms: {
    title: "Condiciones de uso",
    sections: [
      { heading: "El servicio", body: ["The Vet Rounds es un juego de preguntas veterinarias que genera certificados de participación en una actividad formativa. Es gratuito y se ofrece tal cual, sin garantía de disponibilidad."] },
      {
        heading: "Los certificados",
        body: [
          "Un certificado acredita la participación en una sesión. No es una formación acreditada: ningún organismo veterinario (RCVS, Ordre des vétérinaires, Colegios) lo expide ni lo valida.",
          "Cada persona sigue siendo responsable de registrar su formación continuada ante su organismo y de la exactitud de su reflexión.",
        ],
      },
      { heading: "El contenido", body: ["Las cartas son material didáctico. No sustituyen el juicio clínico, la ficha técnica de un medicamento ni las recomendaciones vigentes. Un error se puede notificar desde la carta."] },
      {
        heading: "Su cuenta",
        body: [
          "Una persona, una cuenta, una clínica. El propietario invita y retira a los miembros y puede cerrar la clínica.",
          "Use en la mesa el mismo nombre en cada sesión: los certificados se agrupan por nombre.",
          "Podemos retirar una carta o suspender una cuenta que abuse del servicio.",
        ],
      },
      { heading: "Contacto", body: [`${o.name}, ${o.address}. ${o.email}.`] },
    ],
  },
  notice: {
    title: "Aviso legal",
    sections: [
      { heading: "Titular", body: [`${o.name}`, `${o.address}`, `Contacto: ${o.email}`, `Responsable de la publicación: ${o.publisher}`] },
      { heading: "Alojamiento", body: HOSTS.map((h) => `${h.name} (${h.role.es}), ${h.address}, ${h.site}`) },
      { heading: "Créditos", body: ["Grabados del juego: Lorc y Delapouite, game-icons.net, con licencia CC BY 3.0.", "Fuentes Alfa Slab One y Karla, con licencia SIL Open Font License."] },
    ],
  },
}

export const LEGAL: Readonly<Record<Locale, Record<LegalDoc, LegalText>>> = { en, fr, es }
