import { describe, expect, it } from 'vitest'
import { channelsOf, monthlyRevenue, payUrssaf, periodOf, rateAt, revenue, unpayUrssaf, urssafRows } from './business'
import { defaultData, parseData, serialize, uid, type Data, type Sale } from './schema'

function world() {
  const d: Data = defaultData()
  const sale = (date: string, euros: number, declared: Sale['declared'] = 'yes', channel = 'Discord') =>
    d.sales.push({ id: uid(), date, label: 'STL', channel, amountCents: euros * 100, declared })
  d.accounts.push({ id: 'chq', name: 'Compte chèque', type: 'checking', openingBalanceCents: 0, openingDate: '2026-01-01', archived: false })
  return { d, sale }
}

describe('micro-entreprise', () => {
  it('périodes trimestrielles et dates limites (31 janvier pour le 4e trimestre), passage au mensuel daté', () => {
    const { d } = world()
    expect(periodOf(d, '2026-02-10')).toMatchObject({ start: '2026-01-01', end: '2026-03-31', dueDate: '2026-04-30', label: '1er trimestre 2026' })
    expect(periodOf(d, '2026-11-15')).toMatchObject({ start: '2026-10-01', end: '2026-12-31', dueDate: '2027-01-31', label: '4e trimestre 2026' })
    d.settings.urssaf.periodicity.push({ from: '2027-01-01', period: 'month' })
    expect(periodOf(d, '2027-02-10')).toMatchObject({ start: '2027-02-01', end: '2027-02-28', dueDate: '2027-03-31', label: 'Février 2027' })
  })

  it('taux daté : 21,2 % + 1,7 % = 22,9 %, puis un nouveau taux', () => {
    const { d } = world()
    expect(rateAt(d, '2026-05-01').total).toBe(0.229)
    d.settings.urssaf.rates.push({ from: '2027-01-01', bic: 0.22, vl: 0.017 })
    expect(rateAt(d, '2027-02-01').total).toBe(0.237)
    expect(rateAt(d, '2026-12-31').total).toBe(0.229)
  })

  it('CA = ventes déclarées seulement ; par mois depuis la première vente', () => {
    const { d, sale } = world()
    sale('2026-10-05', 100); sale('2026-10-20', 50, 'no'); sale('2026-12-01', 30, 'unsure'); sale('2026-12-02', 20)
    expect(revenue(d, '2026-10-01', '2026-12-31')).toBe(12000)
    expect(monthlyRevenue(d, '2026-12-15')).toEqual([['2026-10', 10000], ['2026-11', 0], ['2026-12', 2000]])
  })

  it('onglet Urssaf : estimé au taux, statut, puis paiement enregistré (période figée + dépense rattachée)', () => {
    const { d, sale } = world()
    sale('2026-01-10', 493); sale('2026-11-10', 100)
    const rows = urssafRows(d, '2026-11-20')
    expect(rows.map((r) => [r.period.key, r.revenueCents, r.estimatedCents, r.status])).toEqual([
      ['2026-T4', 10000, 2290, 'current'], ['2026-T3', 0, 0, 'none'], ['2026-T2', 0, 0, 'none'], ['2026-T1', 49300, 11290, 'late'],
    ])
    const paid = payUrssaf(d, rows[3].period, 11400, 'chq', '2026-04-28')
    expect(urssafRows(paid, '2026-11-20')[3]).toMatchObject({ status: 'paid', paidCents: 11400, rate: 0.2312, estimatedCents: 11290 }) // taux réel : 114 / 493 ; estimé au taux réglé
    expect(paid.operations[0]).toMatchObject({ amountCents: -11400, volet: 'business', label: 'Urssaf · 1er trimestre 2026', status: 'planned', urssafPeriodId: paid.urssafPeriods[0].id })
    expect(parseData(serialize(paid)).ok).toBe(true)
    // Correction du montant : la même dépense est mise à jour, pas de doublon.
    const fixed = payUrssaf(paid, rows[3].period, 11450, 'chq', '2026-04-29')
    expect(fixed.operations).toHaveLength(1)
    expect(fixed.operations[0]).toMatchObject({ amountCents: -11450, date: '2026-04-29' })
    expect(urssafRows(fixed, '2026-11-20')[3]).toMatchObject({ paidCents: 11450, paidOn: '2026-04-29' })
    // Paiement de la période en cours, puis annulation.
    const early = payUrssaf(fixed, rows[0].period, 2300, 'chq', '2026-11-20')
    expect(urssafRows(early, '2026-11-20')[0].status).toBe('paid')
    const undone = unpayUrssaf(early, early.urssafPeriods.find((p) => p.start === '2026-10-01')!.id)
    expect([urssafRows(undone, '2026-11-20')[0].status, undone.operations.length]).toEqual(['current', 1])
  })

  it('ventes par canal (déclarées), non déclarées à part', () => {
    const { d, sale } = world()
    sale('2026-03-01', 300); sale('2026-04-01', 100, 'yes', 'Cults3D'); sale('2026-05-01', 45, 'no', 'PayPal')
    expect(channelsOf(d, '2026')).toEqual({ channels: [{ channel: 'Discord', cents: 30000, pct: 75 }, { channel: 'Cults3D', cents: 10000, pct: 25 }], undeclared: { count: 1, cents: 4500 }, unsure: 0 })
  })
})
