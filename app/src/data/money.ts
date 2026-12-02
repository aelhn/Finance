// Montants : toujours des centimes entiers ; le texte n'existe qu'à la saisie et à l'affichage.

/** Texte libre → centimes. « 12,5 » = « 12.50 » = « 12,50 € » = 1250 ; « 1 254,00 » = 125400 ; « -9,60 » = -960.
 *  null si le texte n'est pas un montant (lettres, plus de 2 décimales, deux séparateurs…). */
export function parseAmount(text: string): number | null {
  const t = text.replace(/[\s€]/g, '') // \s couvre aussi les espaces insécables
  const m = /^([+-]?)(\d*)(?:[.,](\d{0,2}))?$/.exec(t)
  if (!m || (!m[2] && !m[3])) return null
  const cents = Number(m[2] || 0) * 100 + Number((m[3] ?? '').padEnd(2, '0'))
  return m[1] === '-' ? -cents : cents
}

const fmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
const MINUS = String.fromCharCode(0x2212), THIN = String.fromCharCode(0x202f) // « − », espace fine insécable
/** « + 1 437,50 € » / « − 743,36 € » : signe détaché, jamais coupé. */
export const signedCents = (cents: number) => `${cents < 0 ? MINUS : '+'}${THIN}${fmt.format(Math.abs(cents) / 100)}`
/** Montant à éditer dans un champ : « 12,50 ». */
export const editCents = (cents: number) => (Math.abs(cents) / 100).toFixed(2).replace('.', ',')
/** Centimes → « 1 254,00 € » (espaces insécables : le montant ne passe jamais à la ligne). */
export const formatCents = (cents: number) => fmt.format(cents / 100)
