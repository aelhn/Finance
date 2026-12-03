// Reconnaissance et écriture d'un import (cahier 6.6, 4.3), sur des données inventées.
import { describe, expect, it } from 'vitest'
import { balance } from '../data/capital'
import { monthStats } from '../data/ops'
import { defaultData, parseData, serialize, uid, type Account, type Data, type Operation } from '../data/schema'
import type { Parsed, RawLine } from './common'
import { applyImport, importTrades, reconcile } from './apply'
import { cleanLabel, isCatchAll, recognize, suggestPattern } from './recognize'

const MIDS = defaultData().settings.intermediaries
const clean = (raw: string, counterparty?: string) => cleanLabel({ accountKey: 'x', date: '2026-11-01', amountCents: -1, raw, counterparty }, MIDS)

describe('libellé propre', () => {
  it.each([
    ['Prélèvement · BASIC FIT FRANCE - Basic-Fit - 01-11-2026 / 30-11-2026', 'BASIC FIT FRANCE - Basic-Fit - 01-11-2026 / 30-11-2026', 'Basic-Fit'],
    ['Virement émis · WEB Jean Martin - Loyer', 'WEB Jean Martin - Loyer', 'Loyer'],
    ['SUPERMARCHE 0042 PARIS', undefined, 'Supermarche Paris'],
    ['Prlv Paypal Europe S.a.r.l. et Cie S.', undefined, 'Paypal Europe S.a.r.l. et Cie S.'],
  ])('%s → %s', (raw, counterparty, label) => expect(clean(raw, counterparty).label).toBe(label))

  it('retire l’intermédiaire de paiement et le signale', () => {
    expect(clean('SUMUP *CAFE DU COIN')).toEqual({ label: 'Cafe Du Coin', explain: 'intermédiaire « SUMUP * » retiré du libellé' })
  })

  it('motif de règle et marchands fourre-tout', () => {
    expect(suggestPattern('Basic-Fit')).toBe('BASIC-FIT')
    expect(suggestPattern('Bar du Port')).toBe('BAR DU')
    expect([isCatchAll('Amazon EU'), isCatchAll('PayPal'), isCatchAll('Boulangerie')]).toEqual([true, true, false])
  })
})

function world() {
  const d = defaultData()
  d.settings.holderName = 'MARTIN JEAN'
  const cat = (name: string) => d.settings.categories.find((c) => c.name === name)!.id
  const acc = (name: string, type: Account['type'], extra: Partial<Account> = {}) => {
    const a: Account = { id: uid(), name, type, openingBalanceCents: 0, openingDate: '2026-01-01', archived: false, ...extra }
    d.accounts.push(a)
    return a.id
  }
  const ids = {
    checking: acc('Compte chèque', 'checking', { mask: '412' }), card: acc('Carte', 'card_deferred'), livret: acc('Livret A', 'savings', { mask: '965' }),
    paypal: acc('PayPal', 'checking'), tricount: acc('Tricount Maison', 'shared'),
  }
  const op = (o: Partial<Operation> & Pick<Operation, 'date' | 'accountId' | 'amountCents' | 'label'>) => {
    const full: Operation = { id: uid(), kind: o.amountCents < 0 ? 'expense' : 'income', volet: 'perso', status: 'done', source: 'manual', ...o }
    d.operations.push(full)
    return full
  }
  return { d, cat, ids, op }
}
const line = (accountKey: string, date: string, amountCents: number, raw: string, extra: Partial<RawLine> = {}): RawLine => ({ accountKey, date, amountCents, raw, ...extra })
const parsed = (lines: RawLine[], source: Parsed['source'] = 'ca_csv'): Parsed => ({ source, accounts: [], lines, balances: [], checks: [] })
const summary = (ps: ReturnType<typeof recognize>) => ps.map((p) => `${p.status}/${p.by}`)

describe('reconnaissance', () => {
  it('opération déjà saisie (± 3 jours), récurrent, règle, ressemblance, sinon à vérifier', () => {
    const { d, cat, ids, op } = world()
    const planned = op({ date: '2026-11-05', accountId: ids.checking, amountCents: -65000, label: 'Loyer', categoryId: cat('Charges'), status: 'planned' })
    d.recurrings.push({ id: uid(), label: 'Salle de sport', amountCents: -2999, categoryId: cat('Abonnements'), accountId: ids.checking, volet: 'perso', day: 10, frequency: 'monthly', active: true })
    d.rules.push({ id: uid(), pattern: 'BOULANG', label: 'Boulangerie', categoryId: cat('Courses') })
    op({ date: '2026-10-02', accountId: ids.checking, amountCents: -1200, label: 'Cinema Lumiere', categoryId: cat('Plaisir') })
    const ps = recognize(d, parsed([
      line('412', '2026-11-07', -65000, 'Virement émis · WEB Proprietaire - Loyer'),
      line('412', '2026-11-12', -2999, 'Prélèvement · SALLE SPORT'),
      line('412', '2026-11-13', -450, 'BOULANGERIE DU PORT 47'),
      line('412', '2026-11-14', -1500, 'CINEMA LUMIERE'),
      line('412', '2026-11-15', -999, 'MAGASIN INCONNU'),
    ]), { 412: ids.checking })
    expect(summary(ps)).toEqual(['matched/existing', 'new/recurring', 'new/rule', 'new/similar', 'review/none'])
    expect(ps[0].matchId).toBe(planned.id)
    expect(ps.map((p) => p.label)).toEqual(['Loyer', 'Salle de sport', 'Boulangerie', 'Cinema Lumiere', 'Magasin Inconnu'])
    expect(ps[3].categoryId).toBe(cat('Plaisir'))
  })

  it('virements : prélèvement carte, PayPal, à mon nom avec ligne miroir ; à mon nom sans miroir = à vérifier', () => {
    const { d, ids } = world()
    const ps = recognize(d, parsed([
      line('412', '2026-11-28', -6050, 'Prélèvement carte · DEPENSES CARTE X0000', { hint: 'card_settlement' }),
      line('412', '2026-11-15', -999, 'Prélèvement · PayPal Europe', { hint: 'paypal_topup' }),
      line('412', '2026-11-20', -20000, 'Virement émis · VIR INST vers MARTIN JEAN', { counterparty: 'VIR INST vers MARTIN JEAN' }),
      line('965', '2026-11-21', 20000, 'Virement en votre faveur · DE MARTIN JEAN'),
      line('412', '2026-11-22', -5000, 'Virement émis · VIR INST vers Martin Jean', { counterparty: 'VIR INST vers Martin Jean' }),
    ]), { 412: ids.checking, 965: ids.livret })
    expect(ps.map((p) => [p.status, p.kind, p.counterAccountId])).toEqual([
      ['transfer', 'transfer', ids.card], ['transfer', 'transfer', ids.paypal], ['transfer', 'transfer', ids.livret],
      ['transfer', 'transfer', ids.checking], ['review', 'transfer', undefined],
    ])
    expect([ps[2].mirror, ps[3].mirror]).toEqual([3, 2]) // 20/11 → 21/11 : la ligne miroir du livret confirme le virement
  })

  it('le livret et sa ligne miroir du compte chèque forment une seule paire', () => {
    const { d, ids } = world()
    const ps = recognize(d, parsed([
      line('412', '2026-11-20', -20000, 'Virement émis · VIR LIVRET A'),
      line('965', '2026-11-20', 20000, 'Virement en votre faveur · DE MARTIN JEAN'),
    ]), { 412: ids.checking, 965: ids.livret })
    expect([ps[0].mirror, ps[1].mirror]).toEqual([1, 0])
    const next = applyImport(d, parsed([]), ps, 'releve.csv')
    expect(next.operations.filter((o) => o.kind === 'transfer')).toHaveLength(2)
    expect(parseData(serialize(next)).ok).toBe(true)
  })

  it('un fichier réimporté ne crée rien : doublons reconnus', () => {
    const { d, ids } = world()
    const p = parsed([line('412', '2026-11-13', -450, 'BOULANGERIE'), line('412', '2026-11-13', -450, 'BOULANGERIE')])
    const once = applyImport(d, p, recognize(d, p, { 412: ids.checking }), 'a.csv')
    expect(once.operations).toHaveLength(2) // deux achats identiques le même jour : deux opérations
    expect(summary(recognize(once, p, { 412: ids.checking }))).toEqual(['duplicate/none', 'duplicate/none'])
  })

  it('Tricount : payé par moi = part de l’autre posée sur l’opération bancaire ; payé par l’autre = ma part sur le Tricount', () => {
    const { d, cat, ids, op } = world()
    const courses = op({ date: '2026-11-02', accountId: ids.card, amountCents: -4620, label: 'Supermarche', categoryId: cat('Courses') })
    const p = parsed([
      line('tricount', '2026-11-02', 2310, 'Courses', { hint: 'tricount_expense', share: { totalCents: 4620, myCents: 2310, paidByMe: true } }),
      line('tricount', '2026-11-03', -1500, 'Restaurant', { hint: 'tricount_expense', details: 'FOOD_AND_DRINK', counterparty: 'Sam', share: { totalCents: 3000, myCents: 1500, paidByMe: false } }),
    ], 'tricount')
    const ps = recognize(d, p, { tricount: ids.tricount })
    expect(summary(ps)).toEqual(['matched/existing', 'review/none'])
    expect(ps[1].categoryId).toBe(cat('Resto / Bar'))
    const next = applyImport(d, p, ps.map((x) => ({ ...x, status: x.status === 'review' ? 'new' : x.status })), 'tricount.csv')
    expect(next.operations.find((o) => o.id === courses.id)).toMatchObject({ shareAccountId: ids.tricount, shareCents: 2310 })
    expect(next.operations.find((o) => o.accountId === ids.tricount)).toMatchObject({ label: 'Restaurant', note: 'payé par Sam' }) // la description, pas le payeur
    expect(balance(next, ids.tricount, '2026-11-30')).toBe(810)
    expect(monthStats(next, '2026-11').expenseCents).toBe(3810)
  })

  it('Tricount : mon remboursement devient l’autre côté du virement bancaire déjà importé, sans seconde ligne', () => {
    const { d, ids, op } = world()
    const bank = op({ date: '2026-11-10', accountId: ids.checking, amountCents: -2000, label: 'Remboursement tricount' })
    const p = parsed([line('tricount', '2026-11-11', 2000, 'Remboursement', { hint: 'tricount_reimbursement', share: { totalCents: 2000, myCents: 0, paidByMe: true } })], 'tricount')
    const ps = recognize(d, p, { tricount: ids.tricount })
    expect(ps[0].matchId).toBe(bank.id)
    const next = applyImport(d, p, ps, 'tricount.csv')
    expect(next.operations).toHaveLength(2)
    expect(balance(next, ids.checking, '2026-11-30')).toBe(-2000)
    expect(balance(next, ids.tricount, '2026-11-30')).toBe(2000)
    expect(parseData(serialize(next)).ok).toBe(true)
  })
})

describe('écriture', () => {
  it('une opération prévue rapprochée devient confirmée, au montant de la banque ; lignes à vérifier sans catégorie', () => {
    const { d, cat, ids, op } = world()
    const planned = op({ date: '2026-11-05', accountId: ids.checking, amountCents: -65000, label: 'Loyer', categoryId: cat('Charges'), status: 'planned' })
    const p = parsed([line('412', '2026-11-06', -65000, 'LOYER'), line('412', '2026-11-08', -1234, 'INCONNU', { details: 'REF 42' })])
    const next = applyImport(d, p, recognize(d, p, { 412: ids.checking }), 'releve.csv', new Date('2026-12-01T10:00:00Z'))
    expect(next.operations.find((o) => o.id === planned.id)).toMatchObject({ status: 'done', date: '2026-11-06' })
    expect(next.operations.at(-1)).toMatchObject({ label: 'Inconnu', note: 'REF 42', source: 'import', status: 'done' })
    expect(next.operations.at(-1)).not.toHaveProperty('categoryId')
    expect(next.imports).toEqual([{ id: expect.any(String), source: 'ca_csv', file: 'releve.csv', importedAt: '2026-12-01T10:00:00.000Z', lineCount: 2 }])
    expect(parseData(serialize(next)).ok).toBe(true)
  })

  it('rapprochement des soldes annoncés', () => {
    const { d, ids } = world()
    const p: Parsed = { ...parsed([line('412', '2026-11-08', -1000, 'X')]), balances: [{ accountKey: '412', date: '2026-11-30', cents: 50000 }] }
    const next = applyImport(d, p, recognize(d, p, { 412: ids.checking }), 'r.csv')
    expect(reconcile(next, p, { 412: ids.checking })).toEqual([{ accountId: ids.checking, date: '2026-11-30', announcedCents: 50000, computedCents: -1000, gapCents: 51000 }])
  })

  it('avis d’opéré : titre créé au premier achat, pas de doublon', () => {
    const { d } = world()
    const pea = uid()
    d.accounts.push({ id: pea, name: 'PEA', type: 'investment', openingBalanceCents: 0, openingDate: '2026-04-07', archived: false })
    const n = { name: 'ETF MONDE', isin: 'FR0000000001', date: '2026-05-04', ref: '26F0001', side: 'buy' as const, quantity: 18, unitPrice: 5.487, grossCents: 9877, feesCents: 99, netCents: 9976 }
    const once: Data = importTrades(d, [n], pea)
    const twice = importTrades(once, [n, { ...n, ref: '26F0002', date: '2026-06-03' }], pea)
    expect([twice.assets.length, twice.trades.length]).toEqual([1, 2])
    expect(parseData(serialize(twice)).ok).toBe(true)
  })
})
