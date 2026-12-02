import { describe, expect, it } from 'vitest'
import { annualReturn, mergePrices, withIndexTickers } from './quotes'
import { defaultData } from './schema'

describe('cours et indices', () => {
  it('fusion des cours : la saisie manuelle n’est jamais écrasée, un cours du jour de la source est remplacé', () => {
    const d = defaultData()
    d.prices = [{ assetId: 'a', date: '2026-11-02', close: 5.1, source: 'manual' }, { assetId: 'a', date: '2026-11-03', close: 5.2, source: 'api' }]
    const next = mergePrices(d, 'a', [['2026-11-02', 5.0], ['2026-11-03', 5.25], ['2026-11-04', 5.3333333]])
    expect(next.prices.sort((x, y) => x.date.localeCompare(y.date))).toEqual([
      { assetId: 'a', date: '2026-11-02', close: 5.1, source: 'manual' },
      { assetId: 'a', date: '2026-11-03', close: 5.25, source: 'api' },
      { assetId: 'a', date: '2026-11-04', close: 5.3333, source: 'api' },
    ])
  })

  it('rendement annuel moyen sur 10 ans, ou sur la période disponible ; rien sous un an', () => {
    const pts: [string, number][] = Array.from({ length: 15 * 12 + 1 }, (_, k) => {
      const y = 2011 + Math.floor(k / 12), m = (k % 12) + 1
      return [`${y}-${String(m).padStart(2, '0')}-01`, 100 * Math.pow(1.08, k / 12)]
    })
    expect(annualReturn(pts)).toEqual({ annualReturn: 0.08, from: '2016-01', to: '2026-01' })
    expect(annualReturn(pts.slice(0, 37))).toEqual({ annualReturn: 0.08, from: '2011-01', to: '2014-01' })
    expect(annualReturn(pts.slice(0, 6))).toBeNull()
  })

  it('les indices de départ ont leur code de source', () => {
    const d = defaultData()
    expect(d.settings.indices.find((x) => x.name === 'MSCI World')?.ticker).toBe('IWDA.AS')
    const old = { ...d, settings: { ...d.settings, indices: d.settings.indices.map(({ ticker: _t, ...x }) => { void _t; return x }) } }
    expect(withIndexTickers(old).settings.indices.map((x) => x.ticker)).toEqual(['IWDA.AS', '^SP500TR', 'CNDX.L', 'SXRT.DE', 'CAC.PA', 'IEMA.L'])
  })
})
