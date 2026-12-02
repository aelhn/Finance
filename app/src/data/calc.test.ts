// Les cas piégeux du cahier (4.3, 4.4, 4.6, 4.7, 6.3), sur de petites données inventées aux montants faciles à vérifier.
import { describe, expect, it } from 'vitest'
import { balance, balanceSeries, capital, capitalSeries, investment, priceAt } from './capital'
import { budgetMonth, installmentsStatus, monthStats } from './ops'
import { defaultData, uid, type Account, type Data, type Operation } from './schema'

function world() {
  const d = defaultData()
  const cat = (name: string) => d.settings.categories.find((c) => c.name === name)!.id
  const acc = (type: Account['type'], extra: Partial<Account> = {}) => {
    const a: Account = { id: uid(), name: type, type, openingBalanceCents: 0, openingDate: '2026-01-01', archived: false, ...extra }
    d.accounts.push(a)
    return a
  }
  const op = (date: string, account: Account, amountCents: number, extra: Partial<Operation> = {}) => {
    const o: Operation = { id: uid(), date, accountId: account.id, amountCents, kind: amountCents < 0 ? 'expense' : 'income', volet: 'perso', label: 'x', status: 'done', source: 'manual', ...extra }
    d.operations.push(o)
    return o
  }
  const transfer = (date: string, from: Account, to: Account, amountCents: number) => {
    const transferId = uid()
    op(date, from, -amountCents, { kind: 'transfer', transferId })
    op(date, to, amountCents, { kind: 'transfer', transferId })
  }
  const checking = acc('checking', { openingBalanceCents: 100000 })
  return { d, cat, acc, op, transfer, checking }
}
const stats = (d: Data, month: string) => { const s = monthStats(d, month); return [s.incomeCents, s.expenseCents, s.savingCents] }

describe('mois budgétaire (cahier 4.4)', () => {
  it('un salaire reçu dans les 7 derniers jours compte pour le mois suivant', () => {
    const { d, cat, op, checking } = world()
    const salary = (date: string) => budgetMonth(op(date, checking, 200000, { categoryId: cat('Salaire') }), d)
    expect(salary('2026-10-24')).toBe('2026-10')
    expect(salary('2026-10-25')).toBe('2026-11')
    expect(salary('2026-12-28')).toBe('2027-01')
    expect(salary('2026-02-21')).toBe('2026-02')
    expect(salary('2026-02-22')).toBe('2026-03')
  })

  it('seul le salaire est décalé, et une saisie à la main l’emporte', () => {
    const { d, cat, op, checking } = world()
    expect(budgetMonth(op('2026-10-30', checking, 5000, { categoryId: cat('Remboursement') }), d)).toBe('2026-10')
    expect(budgetMonth(op('2026-10-30', checking, 200000, { categoryId: cat('Salaire'), budgetMonth: '2026-10' }), d)).toBe('2026-10')
  })
})

describe('virements et débit différé (cahier 4.3)', () => {
  it('un virement vers le livret ou PayPal ne change ni le bilan du mois ni les capitaux', () => {
    const { d, acc, transfer, checking } = world()
    const livret = acc('savings'), paypal = acc('checking')
    const before = capital(d, '2026-11-30')
    transfer('2026-11-10', checking, livret, 30000)
    transfer('2026-11-12', checking, paypal, 5000)
    expect(stats(d, '2026-11')).toEqual([0, 0, 0])
    expect(capital(d, '2026-11-30')).toEqual(before)
    expect(balance(d, livret.id, '2026-11-30')).toBe(30000)
  })

  it('les achats carte comptent à leur date, le prélèvement de fin de mois n’est pas une 2e dépense', () => {
    const { d, cat, acc, op, transfer, checking } = world()
    const card = acc('card_deferred')
    op('2026-10-28', card, -2000, { categoryId: cat('Courses') }) // octobre, prélevé fin novembre
    op('2026-11-03', card, -3000, { categoryId: cat('Courses') })
    op('2026-11-20', card, -1500, { categoryId: cat('Plaisir') })
    const realBefore = capital(d, '2026-11-29').realCents
    transfer('2026-11-30', checking, card, 6500)
    expect(stats(d, '2026-10')).toEqual([0, 2000, -2000])
    expect(stats(d, '2026-11')).toEqual([0, 4500, -4500])
    expect(balance(d, card.id, '2026-11-29')).toBe(-6500) // en-cours
    expect(balance(d, card.id, '2026-11-30')).toBe(0)
    expect(capital(d, '2026-11-30').realCents).toBe(realBefore) // le prélèvement ne fait que solder l'en-cours
  })

  it('une opération à confirmer ne compte nulle part', () => {
    const { d, cat, op, checking } = world()
    op('2026-11-05', checking, -65000, { categoryId: cat('Charges'), status: 'planned' })
    expect(stats(d, '2026-11')).toEqual([0, 0, 0])
    expect(balance(d, checking.id, '2026-11-30')).toBe(100000)
  })
})

describe('Tricount (cahier 4.7)', () => {
  it('payé par moi : le compte voit tout, les dépenses seulement ma part, le reste est une créance', () => {
    const { d, cat, acc, op, checking } = world()
    const tricount = acc('shared')
    op('2026-11-08', checking, -4620, { categoryId: cat('Courses'), shareAccountId: tricount.id, shareCents: 2310 })
    expect(balance(d, checking.id, '2026-11-30')).toBe(100000 - 4620)
    expect(balance(d, tricount.id, '2026-11-30')).toBe(2310)
    expect(stats(d, '2026-11')).toEqual([0, 2310, -2310])
    expect(monthStats(d, '2026-11').byCategory.get(cat('Courses'))).toBe(2310)
    const c = capital(d, '2026-11-30')
    expect([c.owedToMeCents, c.theoreticalCents]).toEqual([2310, 100000 - 2310])
  })

  it('payé par l’autre : ma part en dette ; le remboursement est un virement, pas un revenu', () => {
    const { d, cat, acc, op, transfer, checking } = world()
    const tricount = acc('shared')
    op('2026-11-08', checking, -4620, { categoryId: cat('Courses'), shareAccountId: tricount.id, shareCents: 2310 })
    op('2026-11-10', tricount, -1500, { categoryId: cat('Resto / Bar') })
    expect(balance(d, tricount.id, '2026-11-30')).toBe(810)
    transfer('2026-11-20', tricount, checking, 810) // elle me rembourse
    expect(balance(d, tricount.id, '2026-11-30')).toBe(0)
    expect(stats(d, '2026-11')).toEqual([0, 3810, -3810])
    expect(capital(d, '2026-11-30').theoreticalCents).toBe(100000 - 3810)
  })
})

describe('dettes (cahier 4.3)', () => {
  it('paiement en 4 fois : l’achat ne compte pas d’un coup, chaque échéance est une dépense, le reste est dû', () => {
    const { d, cat, op, checking } = world()
    const debt = { id: uid(), kind: 'installments' as const, label: 'Casque', counterparty: 'PayPal', totalCents: 12000, installments: 4, startDate: '2026-10-10', archived: false }
    d.debts.push(debt)
    op('2026-10-10', checking, -3000, { categoryId: cat('Plaisir'), debtId: debt.id })
    op('2026-11-10', checking, -3000, { categoryId: cat('Plaisir'), debtId: debt.id })
    expect(installmentsStatus(debt, d, '2026-11-30')).toEqual({ paidCount: 2, paidCents: 6000, remainingCents: 6000 })
    expect(stats(d, '2026-11')).toEqual([0, 3000, -3000])
    const c = capital(d, '2026-11-30')
    expect([c.iOweCents, c.theoreticalCents]).toEqual([6000, 100000 - 6000 - 6000])
  })

  it('un prêt reçu ne change pas le capital théorique', () => {
    const { d, acc, transfer, checking } = world()
    const friend = acc('debt')
    const before = capital(d, '2026-11-30').theoreticalCents
    transfer('2026-11-02', friend, checking, 25000)
    const c = capital(d, '2026-11-30')
    expect([c.realCents, c.iOweCents, c.theoreticalCents]).toEqual([125000, 25000, before])
  })
})

describe('PEA (cahier 4.7, 6.3)', () => {
  function pea(price: number, openedOn = '2026-04-07') {
    const w = world()
    const account = w.acc('investment', { openedOn })
    const asset = { id: uid(), name: 'ETF', kind: 'etf' as const, accountId: account.id }
    w.d.assets.push(asset)
    w.transfer('2026-04-10', w.checking, account, 100000)
    w.d.trades.push({ id: uid(), date: '2026-04-11', assetId: asset.id, side: 'buy', quantity: 10, unitPrice: 50, feesCents: 100 })
    w.d.prices.push({ assetId: asset.id, date: '2026-11-28', close: price, source: 'api' })
    return { ...w, account, asset }
  }

  it('valeur = espèces + titres au cours ; impôt de 31,4 % sur le gain avant 5 ans, 18,6 % après', () => {
    const { d, account } = pea(55)
    const inv = investment(d, account, '2026-11-30')
    expect([inv.cashCents, inv.holdingsCents, inv.valueCents, inv.depositsCents, inv.gainCents]).toEqual([49900, 55000, 104900, 100000, 4900])
    expect(inv.taxCents).toBe(1539) // 49 € × 31,4 %
    expect(investment(d, account, '2031-04-07').taxCents).toBe(911) // 5 ans le 07/04/2031 : 18,6 %
  })

  it('le versement vers le PEA sort du capital réel mais pas du théorique ; pas d’impôt sur une perte', () => {
    const { d, account } = pea(45)
    const c = capital(d, '2026-11-30')
    expect(c.realCents).toBe(0)
    expect([c.investmentsCents, c.taxCents, c.theoreticalCents]).toEqual([94900, 0, 94900])
    expect(investment(d, account, '2026-11-30').gainCents).toBe(-5100)
  })

  it('la déduction des impôts du capital théorique se désactive', () => {
    const { d } = pea(55)
    expect(capital(d, '2026-11-30').theoreticalCents).toBe(104900 - 1539)
    d.settings.tax.deductFromTheoretical = false
    expect(capital(d, '2026-11-30')).toMatchObject({ taxCents: 0, theoreticalCents: 104900 })
  })

  it('cours : le dernier connu, la correction manuelle l’emporte, sinon le prix du dernier achat', () => {
    const { d, asset } = pea(55)
    expect(priceAt(d, asset.id, '2026-06-01')).toBe(50) // pas encore de cours : prix d'achat
    d.prices.push({ assetId: asset.id, date: '2026-11-28', close: 55.1, source: 'manual' })
    expect(priceAt(d, asset.id, '2026-11-30')).toBe(55.1)
    expect(priceAt(d, asset.id, '2026-01-01')).toBeNull()
  })
})

describe('courbes de solde', () => {
  it('solde en fin de chaque jour, opérations antérieures comprises, prévues exclues', () => {
    const { d, op, checking } = world()
    op('2026-10-30', checking, -1000)
    op('2026-11-02', checking, -500)
    op('2026-11-02', checking, 200)
    op('2026-11-03', checking, -9999, { status: 'planned' })
    expect(balanceSeries(d, checking, '2026-11-01', '2026-11-03')).toEqual([['2026-11-01', 99000], ['2026-11-02', 98700], ['2026-11-03', 98700]])
  })

  it('placement : valeur au cours, jour après jour', () => {
    const w = world()
    const account = w.acc('investment')
    const asset = { id: uid(), name: 'ETF', kind: 'etf' as const, accountId: account.id }
    w.d.assets.push(asset)
    w.transfer('2026-11-01', w.checking, account, 10000)
    w.d.trades.push({ id: uid(), date: '2026-11-02', assetId: asset.id, side: 'buy', quantity: 10, unitPrice: 10, feesCents: 0 })
    w.d.prices.push({ assetId: asset.id, date: '2026-11-03', close: 11, source: 'api' })
    expect(balanceSeries(w.d, account, '2026-11-01', '2026-11-03').map(([, v]) => v)).toEqual([10000, 10000, 11000])
  })
})

describe('capitaux jour par jour', () => {
  it('retombent chaque jour sur capital() (réel et théorique)', async () => {
    const { demoData } = await import('./demo')
    const d = demoData(new Date(2026, 10, 30))
    const s = capitalSeries(d, '2026-05-01', '2026-11-30')
    for (const day of ['2026-05-01', '2026-07-19', '2026-09-30', '2026-11-30']) {
      const i = s.days.indexOf(day), c = capital(d, day)
      expect([s.real[i], s.theoretical[i]]).toEqual([c.realCents, c.theoreticalCents])
    }
  })
})
