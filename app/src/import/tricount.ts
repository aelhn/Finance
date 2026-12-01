// Tricount · export CSV d'un groupe (cahier 6.6 bis) : …_expenses.csv, …_reimbursements.csv, …_summary.csv.
// Colonnes : date, type, description, category, paid_by, total, puis une colonne de part par membre. Effet d'une ligne sur mon
// solde Tricount = (total si j'ai payé) − ma part ; positif = on me doit. Contrôle : la somme = mon solde du résumé.
import { amount, stripBom, parseCsv, type Parsed, type RawLine } from './common'

const norm = (s: string) => s.normalize('NFC').trim().toLowerCase()
const rowsOf = (text: string) => parseCsv(stripBom(text), ',').filter((r) => r.length > 1)

export function parseTricount(files: { expenses: string; reimbursements?: string; summary: string }, myName: string, group = 'Tricount'): Parsed {
  const out: Parsed = { source: 'tricount', accounts: [{ key: 'tricount', kind: 'tricount', name: group }], lines: [], balances: [], checks: [] }
  const [header, ...expenses] = rowsOf(files.expenses)
  const members = header.slice(6)
  const me = members.findIndex((m) => norm(m) === norm(myName))
  if (!myName || me < 0) return { ...out, checks: [{ label: 'Membre', ok: false, detail: `nom Tricount « ${myName} » absent du groupe (Paramètres)` }] }

  let odd = 0, lastDate = ''
  const add = (r: string[], reimbursement: boolean) => {
    const [date, , description, category, paidBy, total] = r
    const totalCents = amount(total || '0'), myCents = amount(r[6 + me] || '0')
    const paidByMe = norm(paidBy) === norm(members[me])
    const shares = r.slice(6).map((s) => amount(s || '0')).filter((c) => c !== 0)
    if (shares.length === 2 && Math.abs(shares[0] - shares[1]) === 1) odd++ // partage à 50 % d'un montant impair
    const line: RawLine = {
      accountKey: 'tricount', date, amountCents: (paidByMe ? totalCents : 0) - myCents, raw: description.trim(),
      counterparty: paidBy, hint: reimbursement ? 'tricount_reimbursement' : 'tricount_expense', share: { totalCents, myCents, paidByMe },
      ...(category && !reimbursement ? { details: category } : {}),
    }
    out.lines.push(line)
    if (date > lastDate) lastDate = date
  }
  for (const r of expenses) add(r, false)
  for (const r of files.reimbursements ? rowsOf(files.reimbursements).slice(1) : []) add(r, true)

  const [sh, ...summary] = rowsOf(files.summary)
  const mine = summary.find((r) => norm(r[0]) === norm(members[me]))
  const balanceCol = sh.findIndex((h) => h.trim() === 'balance')
  if (!mine || balanceCol < 0) return { ...out, checks: [{ label: 'Résumé', ok: false, detail: 'solde du membre absent du fichier summary' }] }
  const expected = amount(mine[balanceCol]), got = out.lines.reduce((t, l) => t + l.amountCents, 0)
  // Tricount garde des demi-centimes sur les partages impairs ; l'export les arrondit : un demi-centime d'écart au plus par ligne.
  const tolerance = Math.ceil(odd / 2), gap = expected - got
  out.checks.push({
    label: 'Solde du résumé Tricount', ok: Math.abs(gap) <= tolerance,
    detail: gap === 0 ? 'juste' : `écart d'arrondi de ${gap} centime(s) sur ${odd} partages impairs (ajustement proposé)`,
  })
  out.balances.push({ accountKey: 'tricount', date: lastDate, cents: expected })
  return out
}
