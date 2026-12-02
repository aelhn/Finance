import { describe, expect, it } from 'vitest'
import { average3, budgetSummary, copyEnvelopes, envelope, savedByCategory, setEnvelope } from './budget'
import { saveDraft } from './edit'
import { defaultData, uid, type Account, type Data } from './schema'

function world() {
  let d: Data = defaultData()
  const cat = (name: string) => d.settings.categories.find((c) => c.name === name)!.id
  const acc = (type: Account['type']) => { const a: Account = { id: uid(), name: type, type, openingBalanceCents: 0, openingDate: '2026-01-01', archived: false }; d.accounts.push(a); return a.id }
  const checking = acc('checking'), livret = acc('savings'), pea = acc('investment')
  const add = (kind: 'expense' | 'income' | 'transfer', date: string, cents: number, extra: { categoryId?: string; to?: string; from?: string } = {}) => {
    d = saveDraft(d, { kind, date, amountCents: cents, label: 'x', accountId: extra.from ?? checking, toAccountId: extra.to, categoryId: extra.categoryId, volet: 'perso' }).data
  }
  return { get d() { return d }, set d(v) { d = v }, cat, add, checking, livret, pea }
}

describe('budget', () => {
  it('enveloppes : fixer, retirer, copier le mois précédent', () => {
    const w = world()
    w.d = setEnvelope(w.d, '2026-10', w.cat('Courses'), 16000)
    w.d = setEnvelope(w.d, '2026-10', w.cat('Courses'), 15000)
    expect(w.d.budgets).toHaveLength(1)
    w.d = copyEnvelopes(w.d, '2026-10', '2026-11')
    expect(envelope(w.d, '2026-11', w.cat('Courses'))).toBe(15000)
    w.d = setEnvelope(w.d, '2026-11', w.cat('Courses'), null)
    expect(envelope(w.d, '2026-11', w.cat('Courses'))).toBeUndefined()
    expect(envelope(w.d, '2026-10', w.cat('Courses'))).toBe(15000)
  })

  it('le groupe Épargne se remplit des virements nets vers le livret et le PEA, jamais comptés en dépenses', () => {
    const w = world()
    w.add('transfer', '2026-11-05', 30000, { to: w.livret })
    w.add('transfer', '2026-11-20', 5000, { from: w.livret, to: w.checking }) // retrait du livret
    w.add('transfer', '2026-11-18', 10000, { to: w.pea })
    const saved = savedByCategory(w.d, '2026-11')
    expect([saved.get(w.cat('Épargne')), saved.get(w.cat('Investissement'))]).toEqual([25000, 10000])
    expect(budgetSummary(w.d, '2026-11', 1, 0).spentTotal).toBe(0)
  })

  it('synthèse : reste à dépenser, dépassements, épargne possible = revenu − enveloppes de dépenses − dépassements', () => {
    const w = world()
    w.add('income', '2026-11-02', 120000, { categoryId: w.cat('Salaire') })
    w.add('expense', '2026-11-03', 18000, { categoryId: w.cat('Courses') }) // 20 € de dépassement
    w.add('expense', '2026-11-04', 3000, { categoryId: w.cat('Plaisir') })
    for (const [name, cents] of [['Courses', 16000], ['Plaisir', 8000], ['Charges', 60000], ['Épargne', 15000]] as const) w.d = setEnvelope(w.d, '2026-11', w.cat(name), cents)
    const s = budgetSummary(w.d, '2026-11', 0.5, 15)
    expect({ income: s.income, allocated: s.allocated, toAllocate: s.toAllocate, envelopes: s.expenseEnvelopes, spent: s.spentTotal, over: s.overruns, remaining: s.remaining, perDay: s.perDay, possible: s.possible })
      .toEqual({ income: 120000, allocated: 99000, toAllocate: 21000, envelopes: 84000, spent: 21000, over: 2000, remaining: 63000, perDay: 4200, possible: 34000 })
    expect(s.groups.map((g) => [g.label, g.envelopeCents, g.spentCents])).toEqual([['Essentiel', 76000, 18000], ['Envies', 8000, 3000], ['Épargne', 15000, 0]])
  })

  it('moyenne des 3 mois précédents', () => {
    const w = world()
    for (const [date, cents] of [['2026-08-10', 9000], ['2026-09-10', 12000], ['2026-10-10', 15000], ['2026-11-10', 99900]] as const) w.add('expense', date, cents, { categoryId: w.cat('Courses') })
    expect(average3(w.d, '2026-11', w.cat('Courses'))).toBe(12000)
  })
})

describe('comparaison au mois précédent', () => {
  it('mois en cours : le mois précédent n’est compté que jusqu’au même jour', () => {
    const w = world()
    w.add('expense', '2026-11-01', 1000, { categoryId: w.cat('Courses') })
    w.add('expense', '2026-11-20', 9000, { categoryId: w.cat('Courses') })
    w.add('expense', '2026-12-01', 1500, { categoryId: w.cat('Courses') })
    const row = (day?: number) => budgetSummary(w.d, '2026-12', 0.1, 29, day).rows.find((r) => r.category.id === w.cat('Courses'))!
    expect([row().prevCents, row(2).prevCents]).toEqual([10000, 1000])
  })
})
