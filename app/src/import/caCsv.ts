// Crédit Agricole · export CSV « année glissante » (cahier 6.6 bis) : Windows-1252, séparateur « ; », un seul fichier pour tous
// les comptes, en sections. Contrôle : chaque détail carte retombe sur son « Encours débité » ; les soldes annoncés (« Solde au »)
// servent au rapprochement après import.
import { amount, check, dmy, frenchDate, parseCsv, type Parsed, type RawLine, type StatementAccount } from './common'

const isDate = (s: string | undefined) => !!s && /^\d\d\/\d\d\/\d{4}$/.test(s)

/** Libellé multi-lignes : 1re ligne = type, 2e = contrepartie, la suite = références. */
function splitLabel(label: string) {
  const lines = label.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const raw = lines.slice(0, 2).join(' · ')
  return { raw, type: lines[0] ?? '', counterparty: lines[1], details: lines.slice(2).join(' ') || undefined }
}

export function parseCaCsv(text: string): Parsed {
  const out: Parsed = { source: 'ca_csv', accounts: [], lines: [], balances: [], checks: [] }
  const card: StatementAccount = { key: 'card', kind: 'card', name: 'Carte à débit différé' }
  let current: { kind: 'account'; key: string } | { kind: 'card'; month: string; expected: number; sum: number } | null = null
  const cardChecks: { month: string; expected: number; sum: number }[] = []

  for (const r of parseCsv(text, ';')) {
    const first = (r[0] ?? '').trim()
    const header = /^(.*?) carte n° (\d+)/.exec(first)
    if (header && !/Porteur/.test(first)) {
      const acc: StatementAccount = { key: header[2].slice(-3), kind: 'bank', name: header[1].trim(), mask: header[2].slice(-3) }
      out.accounts.push(acc)
      current = { kind: 'account', key: acc.key }
      continue
    }
    const solde = /^Solde au (\d\d\/\d\d\/\d{4}) (.+) €/.exec(first)
    if (solde && current?.kind === 'account') { out.balances.push({ accountKey: current.key, date: dmy(solde[1]), cents: amount(solde[2]) }); continue }
    const encours = /^Encours débité le (.+)$/.exec(first)
    if (encours) {
      if (!out.accounts.includes(card)) out.accounts.push(card)
      current = { kind: 'card', month: frenchDate(encours[1]), expected: -amount(r[1].replace('€', '')), sum: 0 }
      cardChecks.push(current)
      continue
    }
    if (!isDate(first) || !current) continue

    if (current.kind === 'account') {
      const [date, , label, debit, credit] = r
      const l = splitLabel(label)
      const line: RawLine = { accountKey: current.key, date: dmy(date), amountCents: debit ? -amount(debit) : amount(credit), raw: l.raw, details: l.details, counterparty: l.counterparty }
      if (/^Prélèvement carte/i.test(l.type) || /DEPENSES CARTE/i.test(l.counterparty ?? '')) line.hint = 'card_settlement'
      else if (/paypal/i.test(l.counterparty ?? '') && line.amountCents < 0) line.hint = 'paypal_topup'
      else if (/paypal/i.test(l.counterparty ?? '') && line.amountCents > 0) line.hint = 'paypal_withdrawal'
      out.lines.push(line)
    } else {
      const [date, label, debit, credit] = r
      const l = splitLabel(label)
      const cents = debit ? -amount(debit) : amount(credit)
      current.sum -= cents
      out.lines.push({ accountKey: card.key, date: dmy(date), amountCents: cents, raw: l.raw, details: l.details })
    }
  }
  for (const c of cardChecks) out.checks.push(check(`Détail carte débité le ${c.month}`, c.expected, c.sum))
  if (!out.accounts.length) out.checks.push({ label: 'Format', ok: false, detail: 'aucune section de compte reconnue' })
  return out
}
