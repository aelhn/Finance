import { describe, expect, it } from 'vitest'
import { saveDraft } from './edit'
import { holdings, investMovements, monthlyPace, position, simulate, valueSeries } from './invest'
import { defaultData, uid, type Account, type Data } from './schema'

function world() {
  let d: Data = defaultData()
  const chq: Account = { id: 'chq', name: 'Compte chèque', type: 'checking', openingBalanceCents: 100000, openingDate: '2026-01-01', archived: false }
  const pea: Account = { id: 'pea', name: 'PEA', type: 'investment', openingBalanceCents: 0, openingDate: '2026-04-07', openedOn: '2026-04-07', archived: false }
  d.accounts.push(chq, pea)
  d.assets.push({ id: 'etf', name: 'ETF Monde', ticker: 'DCAM.PA', kind: 'etf', accountId: 'pea' })
  const deposit = (date: string, euros: number) => { d = saveDraft(d, { kind: 'transfer', date, amountCents: euros * 100, label: 'Versement PEA', accountId: 'chq', toAccountId: 'pea', volet: 'invest' }).data }
  const buy = (date: string, quantity: number, unitPrice: number, feesCents = 0) => d.trades.push({ id: uid(), date, assetId: 'etf', side: 'buy', quantity, unitPrice, feesCents })
  return { get d() { return d }, chq, pea, deposit, buy }
}

describe('investissement', () => {
  it('position, lignes détenues (prix moyen, gain, poids) et mouvements', () => {
    const w = world()
    w.deposit('2026-04-10', 100); w.buy('2026-04-11', 18, 5.4, 50)
    w.deposit('2026-05-10', 100); w.buy('2026-05-11', 17, 5.7)
    w.d.prices.push({ assetId: 'etf', date: '2026-11-30', close: 6, source: 'api' })
    expect(position(w.d, 'etf', '2026-11-30')).toEqual({ quantity: 35, investedCents: 9720 + 50 + 9690 })
    const [line] = holdings(w.d, w.pea, '2026-11-30')
    expect({ value: line.valueCents, gain: line.gainCents, avg: line.avgPrice.toFixed(4), weight: line.weight }).toEqual({ value: 21000, gain: 21000 - 19460, avg: '5.5600', weight: 1 })
    expect(investMovements(w.d, w.pea).map((m) => [m.date, m.kind, m.detail, m.amountCents])).toEqual([
      ['2026-05-11', 'Achat', '17 parts DCAM à 5,70 €', -9690], ['2026-05-10', 'Versement', 'depuis compte chèque', 10000],
      ['2026-04-11', 'Achat', '18 parts DCAM à 5,40 € + 0,50 € de frais', -9770], ['2026-04-10', 'Versement', 'depuis compte chèque', 10000],
    ])
  })

  it('courbes : valeur totale (espèces comprises) et versements, en marches', () => {
    const w = world()
    w.deposit('2026-04-10', 100); w.buy('2026-04-11', 18, 5.4)
    w.d.prices.push({ assetId: 'etf', date: '2026-04-12', close: 5.5, source: 'api' })
    const s = valueSeries(w.d, w.pea, '2026-04-09', '2026-04-12')
    expect([s.total, s.deposits]).toEqual([[0, 10000, 10000, 10180], [0, 10000, 10000, 10000]])
    expect(s.perAsset.get('etf')).toEqual({ value: [0, 0, 9720, 9900], invested: [0, 0, 9720, 9720] })
  })

  it('rythme réel : les mois sans versement comptent', () => {
    const w = world()
    w.deposit('2026-07-18', 100); w.deposit('2026-08-18', 100); w.deposit('2026-11-18', 100)
    expect(monthlyPace(w.d, w.pea, '2026-11-30')).toBe(6000) // 300 € sur 5 mois (juillet à novembre)
  })

  it('simulation : composée au mois, versements, net avec la règle des 5 ans', () => {
    const flat = simulate({ startDate: '2026-12-01', startValueCents: 50000, startInvestedCents: 40000, monthlyCents: 10000, rate: 0, months: 12, socialRate: 0.186, incomeRate: 0.128 })
    expect(flat.at(-1)).toEqual({ date: '2027-12-01', valueCents: 170000, investedCents: 160000, netCents: 170000 - Math.round(10000 * 0.314) })
    const grow = simulate({ startDate: '2026-12-01', startValueCents: 100000, startInvestedCents: 100000, monthlyCents: 0, rate: 0.06, months: 60, openedOn: '2026-04-07', socialRate: 0.186, incomeRate: 0.128 })
    expect(grow[12].valueCents).toBe(106000)
    const at = (date: string) => grow.find((p) => p.date === date)!
    const taxBefore = at('2031-03-01'), taxAfter = at('2031-05-01') // 5 ans le 07/04/2031 : le net fait un saut
    expect((taxBefore.valueCents - taxBefore.netCents) / (taxBefore.valueCents - 100000)).toBeCloseTo(0.314, 3)
    expect((taxAfter.valueCents - taxAfter.netCents) / (taxAfter.valueCents - 100000)).toBeCloseTo(0.186, 3)
  })
})
