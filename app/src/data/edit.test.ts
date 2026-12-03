import { describe, expect, it } from 'vitest'
import { addRecurrings, balancesAfter, confirmOps, deleteOps, duplicateMonth, labelSuggestion, monthRows, recurringDue, saveDraft } from './edit'
import { defaultData, parseData, serialize, uid, type Account, type Operation, type Recurring } from './schema'
import { demoData } from './demo'

function world() {
  const d = defaultData()
  const cat = (name: string) => d.settings.categories.find((c) => c.name === name)!.id
  const acc = (type: Account['type']) => {
    const a: Account = { id: uid(), name: type, type, openingBalanceCents: 10000, openingDate: '2026-01-01', archived: false }
    d.accounts.push(a)
    return a.id
  }
  return { d, cat, checking: acc('checking'), livret: acc('savings') }
}
const valid = (d: unknown) => parseData(serialize(d as never)).ok

describe('lignes du mois', () => {
  it('un virement = une ligne (de → vers) ; le salaire de fin de mois part dans le mois suivant', () => {
    const { d, cat, checking, livret } = world()
    let data = saveDraft(d, { kind: 'transfer', date: '2026-11-15', amountCents: 5000, label: 'Livret', accountId: checking, toAccountId: livret, volet: 'perso' }).data
    data = saveDraft(data, { kind: 'income', date: '2026-10-29', amountCents: 200000, label: 'Salaire', accountId: checking, categoryId: cat('Salaire'), volet: 'perso' }).data
    const rows = monthRows(data, '2026-11')
    expect(rows.map((r) => [r.op.label, r.op.amountCents, r.to?.accountId])).toEqual([['Salaire', 200000, undefined], ['Livret', -5000, livret]])
    expect(monthRows(data, '2026-10')).toEqual([])
  })

  it('virement dont l’autre côté est le mois d’avant (PayPal le 28, banque le 1er) : toujours un virement', () => {
    const { d, checking, livret } = world()
    const data = saveDraft(d, { kind: 'transfer', date: '2026-11-28', amountCents: 199, label: 'PayPal', accountId: checking, toAccountId: livret, volet: 'perso' }).data
    const out = data.operations.find((o) => o.amountCents < 0)!
    out.date = '2026-12-01'
    expect(monthRows(data, '2026-12').map((r) => [r.op.date, r.op.amountCents, r.to?.accountId])).toEqual([['2026-12-01', -199, livret]])
    expect(monthRows(data, '2026-11').map((r) => [r.op.date, r.op.amountCents, r.to?.accountId])).toEqual([['2026-11-28', -199, livret]]) // novembre : la date de novembre
  })

  it('solde après chaque opération, par compte, dans l’ordre des dates puis de saisie', () => {
    const { d, checking } = world()
    let data = d
    for (const [date, amount] of [['2026-11-03', 1000], ['2026-11-01', 2000], ['2026-11-03', 500]] as const)
      data = saveDraft(data, { kind: 'expense', date, amountCents: amount, label: 'x', accountId: checking, volet: 'perso' }).data
    const after = balancesAfter(data)
    expect(data.operations.map((o) => after.get(o.id))).toEqual([7000, 8000, 6500])
  })
})

describe('récurrents et duplication', () => {
  const rec = (over: Partial<Recurring>): Recurring => ({ id: uid(), label: 'Loyer', amountCents: -50000, categoryId: 'c', accountId: 'a', volet: 'perso', day: 31, frequency: 'monthly', active: true, ...over })
  it('fréquence, période et mois prévus', () => {
    expect(recurringDue(rec({}), '2026-11')).toBe(true)
    expect(recurringDue(rec({ active: false }), '2026-11')).toBe(false)
    expect(recurringDue(rec({ start: '2026-12' }), '2026-11')).toBe(false)
    expect(recurringDue(rec({ frequency: 'yearly', months: [3] }), '2026-11')).toBe(false)
    expect(recurringDue(rec({ frequency: 'quarterly', months: [2, 5, 8, 11] }), '2026-11')).toBe(true)
  })

  it('ajoute les récurrents du mois « à confirmer », une seule fois, au dernier jour si le mois est court', () => {
    const { d, cat, checking } = world()
    d.recurrings.push(rec({ categoryId: cat('Charges'), accountId: checking }))
    const once = addRecurrings(d, '2027-02')
    expect(once.operations.map((o) => [o.date, o.status, o.source])).toEqual([['2027-02-28', 'planned', 'recurring']])
    expect(addRecurrings(once, '2027-02')).toBe(once)
    expect(valid(once)).toBe(true)
  })

  it('duplique un mois « à confirmer », virements compris, puis la confirmation garde les paires', () => {
    const { d, checking, livret } = world()
    let data = saveDraft(d, { kind: 'transfer', date: '2026-10-31', amountCents: 5000, label: 'Livret', accountId: checking, toAccountId: livret, volet: 'perso' }).data
    data = duplicateMonth(data, '2026-10', '2026-11')
    const copies = data.operations.filter((o) => o.date.startsWith('2026-11'))
    expect(copies.map((o) => [o.date, o.status])).toEqual([['2026-11-30', 'planned'], ['2026-11-30', 'planned']])
    expect(copies[0].transferId).toBe(copies[1].transferId)
    expect(copies[0].transferId).not.toBe(data.operations[0].transferId)
    data = confirmOps(data, [copies[0].id])
    expect(data.operations.filter((o) => o.date.startsWith('2026-11')).every((o) => o.status === 'done')).toBe(true)
    expect(valid(data)).toBe(true)
  })
})

describe('saisie et suppression', () => {
  it('dépense, revenu, virement : signe selon le genre ; modification sur place, origine conservée', () => {
    const { d, cat, checking, livret } = world()
    const { data, id } = saveDraft(d, { kind: 'expense', date: '2026-11-02', amountCents: 4620, label: ' Courses ', accountId: checking, categoryId: cat('Courses'), volet: 'perso', note: '  ' })
    expect(data.operations[0]).toMatchObject({ amountCents: -4620, label: 'Courses', status: 'done', source: 'manual' })
    expect(data.operations[0]).not.toHaveProperty('note')
    const imported = { ...data, operations: [{ ...data.operations[0], source: 'import' as const, sourceRef: 'R1' }, ...data.operations.slice(1)] }
    const t = saveDraft(imported, { id, kind: 'transfer', date: '2026-11-02', amountCents: 4620, label: 'Vers livret', accountId: checking, toAccountId: livret, volet: 'perso' }).data
    expect(t.operations.map((o: Operation) => [o.id === id, o.kind, o.amountCents, o.sourceRef])).toEqual([[true, 'transfer', -4620, 'R1'], [false, 'transfer', 4620, 'R1']])
    const back = saveDraft(t, { id, kind: 'income', date: '2026-11-02', amountCents: 100, label: 'Remboursement', accountId: checking, categoryId: cat('Remboursement'), volet: 'perso' }).data
    expect(back.operations).toHaveLength(1) // l'ancien autre côté du virement est retiré
    expect(valid(back)).toBe(true)
  })

  it('partage Tricount et dette rattachée seulement sur une dépense', () => {
    const { d, cat, checking } = world()
    const tc: Account = { id: uid(), name: 'Tricount', type: 'shared', openingBalanceCents: 0, openingDate: '2026-01-01', archived: false }
    d.accounts.push(tc)
    const { data } = saveDraft(d, { kind: 'expense', date: '2026-11-02', amountCents: 4620, label: 'Courses', accountId: checking, categoryId: cat('Courses'), volet: 'perso', shareAccountId: tc.id, shareCents: 2310 })
    expect(data.operations[0]).toMatchObject({ shareAccountId: tc.id, shareCents: 2310 })
    expect(valid(data)).toBe(true)
  })

  it('supprimer un côté d’un virement supprime l’autre', () => {
    const { d, checking, livret } = world()
    const { data, id } = saveDraft(d, { kind: 'transfer', date: '2026-11-15', amountCents: 5000, label: 'Livret', accountId: checking, toAccountId: livret, volet: 'perso' })
    expect(deleteOps(data, [id]).operations).toEqual([])
  })

  it('autocomplétion à partir des libellés du mois, sans accents ni casse', () => {
    const d = demoData(new Date(2026, 10, 30))
    expect(labelSuggestion(d, '2026-11', 'loy')).toBe('Loyer / électricité')
    expect(labelSuggestion(d, '2026-11', 'Loyer / électricité')).toBeNull()
    expect(labelSuggestion(d, '2026-11', '')).toBeNull()
  })
})
