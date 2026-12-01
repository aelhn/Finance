// Types et outils communs aux imports de relevés (cahier 6.6, 6.6 bis). Lecture sans IA : règles fixes + contrôle des soldes.
// Les parseurs sont purs : ils reçoivent le texte (ou les lignes d'un PDF) et ne connaissent pas les données de l'appli.
import { parseAmount } from '../data/money'

export type Source = 'ca_csv' | 'ca_pdf' | 'paypal' | 'tricount' | 'fortuneo'

/** Ce que la source dit déjà de la ligne (le reste est deviné par la reconnaissance). */
export type Hint =
  | 'card_settlement' // prélèvement mensuel de la carte à débit différé (virement compte → carte)
  | 'paypal_topup' // compte → PayPal (prélèvement PayPal côté banque, « Virement bancaire sur le compte PayPal » côté PayPal)
  | 'paypal_withdrawal' // PayPal → compte
  | 'card_topup' // carte → PayPal
  | 'refund' // remboursement d'un achat
  | 'installment_credit' // paiement en plusieurs fois (crédit PayPal)
  | 'tricount_expense'
  | 'tricount_reimbursement'
  | 'review' // opération rare, toujours à vérifier

/** Un compte vu dans le fichier. `key` est propre au fichier ; l'utilisateur l'associe à un compte de l'appli. */
export type StatementAccount = { key: string; kind: 'bank' | 'card' | 'paypal' | 'tricount'; name: string; mask?: string }

export type RawLine = {
  accountKey: string
  date: string // AAAA-MM-JJ
  amountCents: number // signé, effet sur le compte
  raw: string // libellé brut de la banque, sur une ligne
  details?: string // lignes de référence (gardées en note, ignorées pour la reconnaissance)
  hint?: Hint
  sourceRef?: string // identifiant de la ligne dans la source (doublons)
  counterparty?: string
  feeCents?: number
  share?: { totalCents: number; myCents: number; paidByMe: boolean } // Tricount
}

export type Check = { label: string; ok: boolean; detail: string }

export type Parsed = {
  source: Source
  accounts: StatementAccount[]
  lines: RawLine[]
  balances: { accountKey: string; date: string; cents: number }[] // soldes annoncés par la source, pour le rapprochement
  checks: Check[] // un seul contrôle faux = fichier refusé
}

/** Retire la marque d'ordre des octets (BOM) en tête d'un fichier UTF-8. */
export const stripBom = (text: string) => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)

export const isValid = (p: Parsed) => p.checks.every((c) => c.ok)

/** Montant d'un relevé, en centimes ; une erreur plutôt qu'un montant faux. */
export function amount(text: string): number {
  const c = parseAmount(text)
  if (c === null) throw new Error(`montant illisible « ${text} »`)
  return c
}

/** 31/03/2026, 31.03.2026, 31-03-2026 → 2026-03-31. */
export function dmy(text: string): string {
  const m = /^(\d\d)[/.-](\d\d)[/.-](\d{2}|\d{4})$/.exec(text.trim())
  if (!m) throw new Error(`date illisible « ${text} »`)
  return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2]}-${m[1]}`
}

export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
/** « 24 Janvier 2025 » → 2025-01-24. */
export function frenchDate(text: string): string {
  const m = /(\d{1,2})\s+([a-zéû]+)\s+(\d{4})/i.exec(text)
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0
  if (!m || !month) throw new Error(`date illisible « ${text} »`)
  return `${m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

export const money = (cents: number) => (cents / 100).toFixed(2).replace('.', ',') + ' €'
export const check = (label: string, expected: number, got: number): Check =>
  ({ label, ok: expected === got, detail: expected === got ? money(got) : `attendu ${money(expected)}, calculé ${money(got)}` })

/** CSV (RFC 4180) : champs entre guillemets, guillemets doublés, retours à la ligne dans les champs. */
export function parseCsv(text: string, sep: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], field = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += ch
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}

/** Une ligne de texte d'une page PDF : morceaux de texte avec leur abscisse (en points). */
export type PdfLine = { y: number; items: { x: number; str: string }[] }
export const lineText = (l: PdfLine) => l.items.map((i) => i.str).join(' ')
