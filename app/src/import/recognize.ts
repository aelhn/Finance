// Reconnaissance des lignes importées (cahier 6.6, 4.3) : libellé propre, puis dans l'ordre opération déjà saisie →
// récurrent → virement entre mes comptes → règle → ressemblance → « à vérifier ». Rien n'est écrit ici (voir apply.ts).
import type { Account, Data, Operation } from '../data/schema'
import type { Parsed, RawLine } from './common'

export type By = 'existing' | 'recurring' | 'transfer' | 'rule' | 'similar' | 'none'
export type Status = 'matched' | 'new' | 'transfer' | 'review' | 'ignored' | 'duplicate'

export type Proposal = {
  line: RawLine
  ref: string // identifiant stable de la ligne (doublons d'un import à l'autre)
  accountId: string
  label: string // libellé retenu, modifiable
  kind: Operation['kind']
  categoryId?: string
  volet: Operation['volet']
  counterAccountId?: string // virement : l'autre compte
  matchId?: string // opération existante rapprochée
  mirror?: number // virement dont l'autre côté est une autre ligne du même import
  recurringId?: string
  shareCents?: number // Tricount payé par moi : part de l'autre, posée sur l'opération bancaire rapprochée
  rulePattern?: string // règle appliquée (affichée dans « Reconnu par »)
  by: By
  status: Status
  explain?: string
}

const DAYS = 3 * 86400000
const near = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= DAYS
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()

/** Marchands « fourre-tout » : jamais de règle apprise, catégorie à choisir à chaque fois. */
export const isCatchAll = (label: string) => /amazon|cdiscount|aliexpress|^paypal$/i.test(label.trim())

const PREFIX = /^(?:WEB|VIR(?:EMENT)?(?: INST)?(?: SEPA)?(?: vers| de)?|PRLV(?: SEPA)?|Prlv|CB|DE|Virement|Prélèvement|Carte)\s+/i
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : s)

/** Libellé brut → libellé propre (« PRLV SEPA BASIC FIT FRANCE - Basic-Fit - 01-12 » → « Basic-Fit »). */
export function cleanLabel(line: RawLine, intermediaries: string[]): { label: string; explain?: string } {
  let s = (line.counterparty ?? line.raw).replace(/\s+/g, ' ').trim()
  let explain: string | undefined
  for (let prev = ''; prev !== s;) { prev = s; s = s.replace(PREFIX, '') }
  for (const mid of intermediaries) {
    if (fold(s).startsWith(fold(mid))) { s = s.slice(mid.length).trim(); explain = `intermédiaire « ${mid.trim()} » retiré du libellé`; break }
  }
  const parts = s.split(' - ').map((p) => p.trim()).filter(Boolean)
  if (parts.length > 1 && !/\d{3}/.test(parts[1])) s = parts[1] // « CRÉANCIER - Nom - référence »
  else s = parts[0] ?? s
  s = s.split(' ').filter((w) => !/\d/.test(w) && !/^[*/]+$/.test(w)).join(' ').trim() // références, n° de magasin, dates
  return { label: titleCase(s || line.raw.trim()), explain }
}

/** Motif de règle proposé pour « Retenir pour la prochaine fois » : le premier mot significatif du libellé. */
export function suggestPattern(label: string): string {
  const words = fold(label).split(/\s+/).filter(Boolean)
  return words[0]?.length >= 4 || words.length < 2 ? words[0] ?? '' : `${words[0]} ${words[1]}`
}

/** Ligne → identifiant stable : celui de la source, sinon date|montant|libellé brut (#n pour les lignes identiques). */
export function lineRefs(lines: RawLine[]): string[] {
  const seen = new Map<string, number>()
  return lines.map((l) => {
    if (l.sourceRef) return l.sourceRef
    const base = `${l.accountKey}|${l.date}|${l.amountCents}|${l.raw}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n === 1 ? base : `${base}#${n}`
  })
}

// Catégories Tricount → catégories de départ de l'appli (repli quand aucune règle ne s'applique).
const TRICOUNT: Record<string, string> = {
  GROCERIES: 'Courses', FOOD_AND_DRINK: 'Resto / Bar', TRANSPORT: 'Transport', TRAVEL: 'Plaisir', HEALTH: 'Santé',
  SHOPPING: 'Plaisir', ENTERTAINMENT: 'Plaisir', ACCOMMODATION: 'Charges', UTILITIES: 'Charges',
}

export function recognize(d: Data, parsed: Parsed, accountOf: Record<string, string>): Proposal[] {
  const accounts = new Map(d.accounts.map((a) => [a.id, a]))
  const byType = (t: Account['type']) => d.accounts.filter((a) => a.type === t && !a.archived)
  const paypal = d.accounts.find((a) => /paypal/i.test(a.name) || /paypal/i.test(a.institution ?? ''))
  const bank = byType('checking').find((a) => a !== paypal)
  const card = byType('card_deferred')[0]
  const catName = new Map(d.settings.categories.map((c) => [c.name, c.id]))
  const holder = fold(d.settings.holderName).split(/\s+/).filter((w) => w.length > 1)
  const isMe = (text?: string) => !!text && holder.length > 0 && holder.every((w) => fold(text).includes(w))
  const known = new Set(d.operations.map((o) => `${o.accountId}|${o.sourceRef}`))
  const used = new Set<string>()
  const similar = new Map<string, string>()
  for (const o of [...d.operations].sort((a, b) => a.date.localeCompare(b.date))) if (o.categoryId && o.kind !== 'transfer') similar.set(fold(o.label), o.categoryId)

  const refs = lineRefs(parsed.lines)
  const proposals = parsed.lines.map((line, i): Proposal => {
    const accountId = accountOf[line.accountKey]
    if (!accountId) throw new Error(`compte du fichier « ${line.accountKey} » non associé`)
    const account = accounts.get(accountId)!
    // Tricount : la description de la dépense est le libellé (le payeur va en note, voir apply.ts).
    const { label, explain } = line.hint?.startsWith('tricount') ? { label: line.raw.trim(), explain: undefined } : cleanLabel(line, d.settings.intermediaries)
    const p: Proposal = { line, ref: refs[i], accountId, label, kind: line.amountCents < 0 ? 'expense' : 'income', volet: 'perso', by: 'none', status: 'review', explain }
    if (line.details && line.hint === 'tricount_expense') p.categoryId = catName.get(TRICOUNT[line.details] ?? '')

    if (known.has(`${accountId}|${p.ref}`)) return { ...p, status: 'duplicate' }

    // Tricount payé par moi : la dépense est déjà sur mon compte bancaire, on y pose la part de l'autre.
    if (line.share?.paidByMe && line.hint === 'tricount_expense') {
      const op = d.operations.find((o) => !used.has(o.id) && o.accountId !== accountId && o.amountCents === -line.share!.totalCents && near(o.date, line.date) && o.kind === 'expense')
      if (op) { used.add(op.id); return { ...p, kind: 'expense', matchId: op.id, shareCents: line.amountCents, categoryId: op.categoryId, label: op.label, by: 'existing', status: 'matched' } }
      return { ...p, explain: 'dépense payée par moi introuvable sur mes comptes (± 3 jours)' }
    }
    if (line.hint === 'tricount_reimbursement') {
      const op = d.operations.find((o) => !used.has(o.id) && accounts.get(o.accountId)?.type === 'checking' && o.amountCents === -line.amountCents && near(o.date, line.date)) // signes opposés : le virement sort de la banque, entre sur le Tricount
      if (op) used.add(op.id)
      return { ...p, kind: 'transfer', counterAccountId: op?.accountId ?? bank?.id, matchId: op?.id, by: 'transfer', status: 'transfer' }
    }

    // 1. Opération déjà saisie (ou prévue) : même compte, même montant, ± 3 jours.
    const existing = d.operations.find((o) => !used.has(o.id) && o.accountId === accountId && o.amountCents === line.amountCents && near(o.date, line.date))
    if (existing) {
      used.add(existing.id)
      return { ...p, kind: existing.kind, categoryId: existing.categoryId, label: existing.label, volet: existing.volet, matchId: existing.id, counterAccountId: undefined, by: existing.recurringId ? 'recurring' : 'existing', status: 'matched' }
    }
    // 2. Récurrent actif sur ce compte, même montant, jour ± 3.
    const day = Number(line.date.slice(8))
    const rec = d.recurrings.find((r) => r.active && r.accountId === accountId && r.amountCents === line.amountCents && Math.abs(r.day - day) <= 3)
    if (rec) return { ...p, label: rec.label, categoryId: rec.categoryId, volet: rec.volet, recurringId: rec.id, by: 'recurring', status: 'new' }

    // 3. Virement entre mes comptes : d'après ce que dit la source, puis d'après le destinataire (cahier 4.3).
    const counter =
      line.hint === 'card_settlement' ? card
        : line.hint === 'paypal_topup' || line.hint === 'paypal_withdrawal' ? (account === paypal ? bank : paypal)
          : line.hint === 'card_topup' ? card
            : account.type === 'savings' ? bank
              : /LIVRET/.test(fold(line.raw + ' ' + (line.counterparty ?? ''))) ? byType('savings').find((a) => /livret/i.test(a.name))
                : isMe(line.counterparty ?? line.raw) ? undefined : null
    if (counter) return { ...p, kind: 'transfer', counterAccountId: counter.id, by: 'transfer', status: 'transfer' }
    if (counter === undefined) return { ...p, kind: 'transfer', by: 'transfer', explain: 'virement à mon nom : compte en face à choisir' }

    if (line.hint === 'refund') {
      const original = d.operations.find((o) => o.sourceRef && line.details?.endsWith(o.sourceRef))
      return { ...p, categoryId: original?.categoryId, label: original?.label ?? label, by: original ? 'similar' : 'none', status: original ? 'new' : 'review' }
    }
    if (line.hint === 'installment_credit' || line.hint === 'review') return { ...p, explain: 'paiement en plusieurs fois ou opération rare : à vérifier' }

    // 4. Règle « contient X → libellé · catégorie ».
    const text = fold(`${line.raw} ${line.counterparty ?? ''}`)
    const rule = d.rules.find((r) => (!r.accountId || r.accountId === accountId) && text.includes(fold(r.pattern)))
    if (rule) return { ...p, label: rule.label ?? label, categoryId: rule.categoryId, rulePattern: rule.pattern, by: 'rule', status: 'new' }
    // 5. Ressemblance avec un libellé déjà catégorisé.
    const cat = similar.get(fold(label))
    if (cat) return { ...p, categoryId: cat, by: 'similar', status: 'new' }
    if (account === paypal && line.amountCents > 0) return { ...p, categoryId: d.settings.categories.find((c) => c.volet === 'business' && c.kind === 'income' && !c.archived)?.id, volet: 'business', explain: 'paiement reçu : vente 3D ?' }
    return p
  })

  // Virements dont les deux côtés sont dans le fichier (compte chèque et livret du même export) : une seule paire.
  proposals.forEach((p, i) => {
    if (p.status !== 'transfer' || p.mirror !== undefined || p.matchId) return
    const j = proposals.findIndex((q, k) => k !== i && q.mirror === undefined && q.kind === 'transfer' && q.accountId === p.counterAccountId
      && q.line.amountCents === -p.line.amountCents && near(q.line.date, p.line.date))
    if (j >= 0) { p.mirror = j; Object.assign(proposals[j], { mirror: i, counterAccountId: p.accountId, status: 'transfer', explain: undefined }) }
  })
  return proposals
}
