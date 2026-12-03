import { describe, expect, it } from 'vitest'
import { payUrssaf, periodOf } from './business'
import { pendingItems, pendingKey } from './pending'
import { defaultData, uid, type Data, type Operation } from './schema'

function world() {
  const d: Data = defaultData()
  d.accounts.push({ id: 'chq', name: 'Compte chèque', type: 'checking', openingBalanceCents: 0, openingDate: '2026-01-01', archived: false })
  const op = (o: Partial<Operation>) => d.operations.push({ id: uid(), date: '2026-11-10', accountId: 'chq', kind: 'expense', amountCents: -1000, label: 'x', volet: 'perso', status: 'done', source: 'manual', categoryId: d.settings.categories[0].id, ...o })
  return { d, op }
}

describe('éléments en attente', () => {
  it('lignes à confirmer échues (pas celles à venir), opérations sans catégorie', () => {
    const { d, op } = world()
    op({ status: 'planned', label: 'Loyer', date: '2026-11-05' })
    op({ status: 'planned', label: 'Futur', date: '2026-11-30' })
    op({ categoryId: undefined, label: 'Import', date: '2026-11-08' })
    expect(pendingItems(d, '2026-11-20').map((p) => p.kind === 'confirm' ? p.label : p.kind === 'categorize' ? `${p.count} sans catégorie` : p.kind)).toEqual(['Loyer', '1 sans catégorie'])
    op({ categoryId: undefined, label: 'Vieux', date: '2024-12-31' }) // avant le 1er janvier de l'an dernier : pas relancé
    expect(pendingItems(d, '2026-11-20')).toMatchObject([{ kind: 'confirm' }, { kind: 'categorize', count: 1 }])
  })

  it('Urssaf échue non payée, puis la dépense proposée à compléter après le paiement', () => {
    const { d } = world()
    d.sales.push({ id: uid(), date: '2026-08-10', label: 'STL', channel: 'Discord', amountCents: 50000, declared: 'yes' })
    expect(pendingItems(d, '2026-11-20')).toMatchObject([{ kind: 'urssaf', label: '3e trimestre 2026', late: true, amountCents: 11450 }])
    const paid = payUrssaf(d, periodOf(d, '2026-08-10'), 11500, 'chq', '2026-11-20')
    expect(pendingItems(paid, '2026-11-20')).toMatchObject([{ kind: 'confirm', label: 'Urssaf · 3e trimestre 2026', amountCents: -11500 }])
  })

  it('échéance d’un paiement en plusieurs fois arrivée à date et pas encore payée', () => {
    const { d } = world()
    d.debts.push({ id: 'casque', kind: 'installments', label: 'Casque', counterparty: 'PayPal', totalCents: 9000, installments: 3, installmentCents: 3000, startDate: '2026-10-15', archived: false })
    expect(pendingItems(d, '2026-11-20')).toMatchObject([{ kind: 'installment', label: 'Casque · Échéance 1 / 3', date: '2026-10-15', amountCents: 3000 }])
    expect(pendingItems(d, '2026-10-01')).toEqual([])
    d.debts[0].closedOn = '2026-11-01' // soldée (payée ailleurs) : plus de relance
    expect(pendingItems(d, '2026-11-20')).toEqual([])
  })

  it('versement sur le PEA sans achat de titres derrière (à partir de 10 €)', () => {
    const { d } = world()
    d.accounts.push({ id: 'pea', name: 'PEA', type: 'investment', openingBalanceCents: 0, openingDate: '2026-01-01', archived: false })
    d.operations.push({ id: 't1', date: '2026-11-18', accountId: 'chq', kind: 'transfer', amountCents: -10000, label: 'v', volet: 'invest', status: 'done', source: 'manual', transferId: 'T' },
      { id: 't2', date: '2026-11-18', accountId: 'pea', kind: 'transfer', amountCents: 10000, label: 'v', volet: 'invest', status: 'done', source: 'manual', transferId: 'T' })
    expect(pendingItems(d, '2026-11-20')).toMatchObject([{ kind: 'invest', accountId: 'pea', amountCents: 10000 }])
    d.assets.push({ id: 'etf', name: 'ETF', kind: 'etf', accountId: 'pea' })
    d.trades.push({ id: 'b', date: '2026-11-19', assetId: 'etf', side: 'buy', quantity: 17, unitPrice: 5.8, feesCents: 0 })
    expect(pendingItems(d, '2026-11-20')).toEqual([]) // reste 1,40 € : sous le seuil
  })

  it('versement visé du mois pas encore fait ; un Tricount à solder n’est pas une tâche', () => {
    const { d, op } = world()
    d.accounts.push({ id: 'pea', name: 'PEA', type: 'investment', openingBalanceCents: 0, openingDate: '2026-01-01', archived: false },
      { id: 'tc', name: 'Tricount Maison', type: 'shared', openingBalanceCents: 0, openingDate: '2026-01-01', archived: false })
    d.assets.push({ id: 'etf', name: 'ETF', kind: 'etf', accountId: 'pea', monthlyTargetCents: 10000 })
    op({ amountCents: -4000, shareAccountId: 'tc', shareCents: 2000 })
    expect(pendingItems(d, '2026-11-20')).toMatchObject([{ kind: 'deposit', label: 'Versement PEA de novembre', amountCents: 10000 }])
    d.operations.push({ id: 'in', date: '2026-11-05', accountId: 'pea', kind: 'transfer', amountCents: 10000, label: 'v', volet: 'invest', status: 'done', source: 'manual', transferId: 'T' })
    d.trades.push({ id: 'b', date: '2026-11-06', assetId: 'etf', side: 'buy', quantity: 1, unitPrice: 99, feesCents: 0 })
    expect(pendingItems(d, '2026-11-20')).toEqual([])
  })

  it('clé de retrait : stable tant que rien ne change, nouvelle si une opération sans catégorie arrive', () => {
    const { d, op } = world()
    op({ categoryId: undefined, date: '2026-11-08' })
    const before = pendingItems(d, '2026-11-20').map(pendingKey)
    expect(pendingItems(d, '2026-11-21').map(pendingKey)).toEqual(before)
    op({ categoryId: undefined, date: '2026-11-09' })
    expect(pendingItems(d, '2026-11-21').map(pendingKey)).not.toEqual(before)
  })
})
