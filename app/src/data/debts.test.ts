import { describe, expect, it } from 'vitest'
import { balance } from './capital'
import { debtItems, movements, nextInstallment, schedule, settle } from './debts'
import { saveDraft } from './edit'
import { defaultData, parseData, serialize, uid, type Account, type Data } from './schema'

function world() {
  let d: Data = defaultData()
  const acc = (name: string, type: Account['type']) => { const a: Account = { id: uid(), name, type, openingBalanceCents: 0, openingDate: '2026-01-01', archived: false }; d.accounts.push(a); return a }
  const checking = acc('Compte chèque', 'checking'), tricount = acc('Tricount Maison', 'shared')
  const courses = d.settings.categories.find((c) => c.name === 'Courses')!.id
  const save = (draft: Parameters<typeof saveDraft>[1]) => { d = saveDraft(d, draft).data }
  return { get d() { return d }, set d(v) { d = v }, acc, checking, tricount, courses, save }
}
const name = () => 'PayPal'

describe('dettes et créances', () => {
  it('Tricount : mouvements avec effet sur le solde, solder avec un écart noté en ajustement', () => {
    const w = world()
    w.save({ kind: 'expense', date: '2026-11-03', amountCents: 4620, label: 'Courses', accountId: w.checking.id, categoryId: w.courses, volet: 'perso', shareAccountId: w.tricount.id, shareCents: 2310 })
    w.save({ kind: 'expense', date: '2026-11-10', amountCents: 1500, label: 'Restaurant', accountId: w.tricount.id, categoryId: w.courses, volet: 'perso' })
    expect(movements(w.d, w.tricount, name).map((r) => [r.detail, r.effectCents, r.status])).toEqual([
      ['Payé par moi · 46,20 € · ma part 23,10 €', 2310, 'open'], ['Payé par l’autre · ma part 15,00 €', -1500, 'open'],
    ])
    // On me doit 8,10 € ; je reçois 8,00 € : virement de 8,00 €, ajustement de 0,10 €, solde à 0, lignes soldées.
    w.d = settle(w.d, w.tricount, 800, w.checking.id, '2026-11-30')
    expect(balance(w.d, w.tricount.id, '2026-11-30')).toBe(0)
    expect(balance(w.d, w.checking.id, '2026-11-30')).toBe(-4620 + 800)
    const rows = movements(w.d, w.tricount, name)
    expect(rows.map((r) => r.status)).toEqual(['settled', 'settled', 'refund', 'settled'])
    expect(rows.at(-1)).toMatchObject({ label: 'Ajustement · Tricount Maison', effectCents: -10 })
    expect(parseData(serialize(w.d)).ok).toBe(true)
  })

  it('solder une dette sans argent échangé : l’écart est un gain', () => {
    const w = world()
    w.save({ kind: 'expense', date: '2026-11-10', amountCents: 1500, label: 'Restaurant', accountId: w.tricount.id, categoryId: w.courses, volet: 'perso' })
    w.d = settle(w.d, w.tricount, 0, w.checking.id, '2026-11-30')
    expect(w.d.operations.at(-1)).toMatchObject({ kind: 'income', amountCents: 1500 })
    expect(balance(w.d, w.tricount.id, '2026-11-30')).toBe(0)
  })

  it('paiement en 4 fois : échéances payées puis prévues chaque mois, prochaine échéance, élément de la liste', () => {
    const w = world()
    const debt = { id: uid(), kind: 'installments' as const, label: 'Casque', counterparty: 'PayPal', totalCents: 9996, installments: 4, installmentCents: 2499, startDate: '2026-10-31', archived: false }
    w.d.debts.push(debt)
    w.save({ kind: 'expense', date: '2026-10-31', amountCents: 2499, label: 'Casque', accountId: w.checking.id, categoryId: w.courses, volet: 'perso', debtId: debt.id })
    expect(schedule(w.d, debt, name).map((r) => [r.date, r.label, r.status])).toEqual([
      ['2026-10-31', 'Échéance 1 / 4', 'paid'], ['2026-11-30', 'Échéance 2 / 4', 'due'], ['2026-12-31', 'Échéance 3 / 4', 'due'], ['2027-01-31', 'Échéance 4 / 4', 'due'],
    ])
    expect(nextInstallment(w.d, '2026-11-15')).toMatchObject({ date: '2026-11-30', effectCents: 2499 })
    expect(debtItems(w.d, '2026-11-15').find((i) => i.kind === 'installments')).toMatchObject({ label: 'Casque · 4 fois', balanceCents: -7497, paid: 1, total: 4 })
  })

  it('prêt reçu : solde négatif (je dois), remboursements', () => {
    const w = world()
    const account = w.acc('Prêt de Camille', 'debt')
    w.d.debts.push({ id: uid(), kind: 'loan', label: 'Prêt de Camille', counterparty: 'Camille', accountId: account.id, totalCents: 25000, startDate: '2026-09-15', archived: false })
    w.save({ kind: 'transfer', date: '2026-09-15', amountCents: 25000, label: 'Prêt reçu', accountId: account.id, toAccountId: w.checking.id, volet: 'perso' })
    w.save({ kind: 'transfer', date: '2026-10-30', amountCents: 5000, label: 'Remboursement', accountId: w.checking.id, toAccountId: account.id, volet: 'perso' })
    expect(movements(w.d, account, () => 'Compte chèque').map((r) => [r.detail, r.effectCents, r.status])).toEqual([
      ['Virement sur Compte chèque', -25000, 'received'], ['Virement depuis Compte chèque', 5000, 'repaid'],
    ])
    expect(debtItems(w.d, '2026-11-15').find((i) => i.kind === 'loan')?.balanceCents).toBe(-20000)
  })
})
