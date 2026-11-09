/*
 * Interface texts. English is the source; French matters, Spanish is secondary
 * (TECH-SPEC Q17). Every key must exist in all three languages: TypeScript
 * refuses a missing translation. A minimal in-house module until Q6 is settled.
 */
const en = {
  "app.name": "The Vet Rounds",
  "landing.tagline": "Two dice. Seven disciplines. A CPD record for everyone who played.",
  "landing.signIn": "Sign in with Google",
  "landing.demo": "Try a demo game",
  "landing.disclaimer": "The Vet Rounds records participation in a structured learning activity. It is not an RCVS-accredited qualification.",
  "onboarding.title": "Create your practice",
  "onboarding.lead": "One account for the practice. Everyone's CPD records land in the same place.",
  "onboarding.practiceName": "Practice name",
  "onboarding.displayName": "Your name on CPD records",
  "onboarding.country": "Country",
  "onboarding.submit": "Create the practice",
  "home.practice": "Practice",
  "home.role.owner": "Owner",
  "home.role.member": "Member",
  "home.bank": "{n} questions in the bank",
  "home.signOut": "Sign out",
  "common.loading": "Loading…",
  "error.generic": "Something went wrong. Try again.",
} as const

export type MessageKey = keyof typeof en
type Messages = Readonly<Record<MessageKey, string>>

const fr: Messages = {
  "app.name": "The Vet Rounds",
  "landing.tagline": "Deux dés. Sept disciplines. Une attestation de formation continue pour chaque joueur.",
  "landing.signIn": "Se connecter avec Google",
  "landing.demo": "Essayer une partie de démo",
  "landing.disclaimer": "The Vet Rounds atteste la participation à une activité de formation structurée. Ce n’est pas un titre accrédité par le RCVS.",
  "onboarding.title": "Créez votre clinique",
  "onboarding.lead": "Un compte pour la clinique. Les attestations de chacun arrivent au même endroit.",
  "onboarding.practiceName": "Nom de la clinique",
  "onboarding.displayName": "Votre nom sur les attestations",
  "onboarding.country": "Pays",
  "onboarding.submit": "Créer la clinique",
  "home.practice": "Clinique",
  "home.role.owner": "Propriétaire",
  "home.role.member": "Membre",
  "home.bank": "{n} questions dans la banque",
  "home.signOut": "Se déconnecter",
  "common.loading": "Chargement…",
  "error.generic": "Un problème est survenu. Réessayez.",
}

const es: Messages = {
  "app.name": "The Vet Rounds",
  "landing.tagline": "Dos dados. Siete disciplinas. Un certificado de formación continua para cada jugador.",
  "landing.signIn": "Iniciar sesión con Google",
  "landing.demo": "Probar una partida de demostración",
  "landing.disclaimer": "The Vet Rounds certifica la participación en una actividad formativa estructurada. No es una titulación acreditada por el RCVS.",
  "onboarding.title": "Cree su clínica",
  "onboarding.lead": "Una cuenta para la clínica. Los certificados de todos llegan al mismo lugar.",
  "onboarding.practiceName": "Nombre de la clínica",
  "onboarding.displayName": "Su nombre en los certificados",
  "onboarding.country": "País",
  "onboarding.submit": "Crear la clínica",
  "home.practice": "Clínica",
  "home.role.owner": "Propietario",
  "home.role.member": "Miembro",
  "home.bank": "{n} preguntas en el banco",
  "home.signOut": "Cerrar sesión",
  "common.loading": "Cargando…",
  "error.generic": "Algo salió mal. Inténtelo de nuevo.",
}

export const MESSAGES = { en, fr, es } as const
