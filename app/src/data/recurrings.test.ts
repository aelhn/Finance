import { describe, expect, it } from 'vitest'
import { frequencyLabel, quarterMonths, recurringStats } from './recurrings'
import { defaultData, uid, type Recurring } from './schema'

const rec = (over: Partial<Recurring>): Recurring => ({ id: uid(), label: 'x', amountCents: -1000, categoryId: 'c', accountId: 'a', volet: 'perso', day: 5, frequency: 'monthly', active: true, ...over })

describe('récurrents', () => {
  it('libellé de fréquence et mois d’un trimestriel', () => {
    expect(frequencyLabel(rec({}))).toBe('Mensuel')
    expect(frequencyLabel(rec({ frequency: 'yearly', months: [9] }))).toBe('Annuel · sept.')
    expect(quarterMonths(11)).toEqual([2, 5, 8, 11])
    expect(frequencyLabel(rec({ frequency: 'quarterly', months: quarterMonths(1) }))).toBe('Trimestriel · janv. avr. juil. oct.')
  })

  it('coûts : mensuels, annuels et trimestriels ramenés au mois, coût sur un an ; désactivés et revenus exclus', () => {
    const d = defaultData()
    d.recurrings = [
      rec({ amountCents: -54250 }), rec({ amountCents: -2499 }), rec({ amountCents: -1000, active: false }),
      rec({ amountCents: 200000 }), // un revenu récurrent ne coûte rien
      rec({ amountCents: -6990, frequency: 'yearly', months: [3] }), rec({ amountCents: -4500, frequency: 'quarterly', months: quarterMonths(1) }),
    ]
    expect(recurringStats(d)).toEqual({
      monthlyCents: 56749, monthlyCount: 3, activeCount: 5, inactiveCount: 1,
      othersYearCents: 6990 + 4 * 4500, othersPerMonthCents: 2083, yearCents: 56749 * 12 + 24990,
    })
  })
})
