// Données inventées (dev, aperçu navigateur, captures du README) : aucun nom, montant ni numéro réel.
// Un exemple de chaque cas du cahier 4.3 : virement interne, débit différé, Tricount, paiement en N fois, vente, PEA.
import { defaultData, uid, type Data, type Operation } from './schema'

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function demoData(today = new Date()): Data {
  const d = defaultData()
  const day = (monthOffset: number, dom: number) => isoDay(new Date(today.getFullYear(), today.getMonth() + monthOffset, dom))
  const catId = (name: string) => d.settings.categories.find((c) => c.name === name)!.id
  const start = day(-2, 1)

  const acc = (name: string, type: Data['accounts'][number]['type'], openingBalanceCents: number, extra = {}) => {
    const a = { id: uid(), name, type, openingBalanceCents, openingDate: start, archived: false, ...extra }
    d.accounts.push(a)
    return a.id
  }
  const checking = acc('Compte chèque', 'checking', 120000, { institution: 'Banque', mask: '412' })
  const card = acc('Carte', 'card_deferred', 0, { institution: 'Banque', mask: '412' })
  const livret = acc('Livret A', 'savings', 300000, { institution: 'Banque', mask: '965' })
  const paypal = acc('PayPal', 'checking', 4500)
  const pea = acc('PEA', 'investment', 0, { institution: 'Courtier', openedOn: day(-2, 7) })
  acc('Parts sociales', 'shares', 1500)
  const tricount = acc('Tricount Maison', 'shared', 0)
  const friend = acc('Prêt de Camille', 'debt', 0)

  const op = (o: Partial<Operation> & Pick<Operation, 'date' | 'accountId' | 'amountCents' | 'label'>): Operation => {
    const full: Operation = { id: uid(), kind: o.amountCents < 0 ? 'expense' : 'income', volet: 'perso', status: 'done', source: 'manual', ...o }
    d.operations.push(full)
    return full
  }
  const transfer = (date: string, from: string, to: string, cents: number, label: string) => {
    const transferId = uid()
    op({ date, accountId: from, amountCents: -cents, label, kind: 'transfer', transferId })
    op({ date, accountId: to, amountCents: cents, label, kind: 'transfer', transferId })
  }

  for (const m of [-2, -1, 0]) {
    op({ date: day(m - 1, 28), accountId: checking, amountCents: 210000, label: 'Salaire', categoryId: catId('Salaire') })
    op({ date: day(m, 5), accountId: checking, amountCents: -65000, label: 'Loyer', categoryId: catId('Charges'), source: 'recurring' })
    op({ date: day(m, 8), accountId: card, amountCents: -6420, label: 'Supermarché', categoryId: catId('Courses') })
    op({ date: day(m, 12), accountId: paypal, amountCents: -999, label: 'Musique en ligne', categoryId: catId('Abonnements') })
    transfer(day(m, 15), checking, livret, 20000, 'Virement Livret A')
    transfer(day(m, 18), checking, pea, 10000, 'Versement PEA')
    op({ date: day(m, 20), accountId: card, amountCents: -4620, label: 'Courses partagées', categoryId: catId('Courses'), shareAccountId: tricount, shareCents: 2310 })
    if (m < 0) transfer(day(m, 30), checking, card, 11040, 'Prélèvement carte')
  }
  // Payé par l'autre membre : seule ma part, sur le compte Tricount.
  op({ date: day(0, 3), accountId: tricount, amountCents: -1500, label: 'Restaurant', categoryId: catId('Resto / Bar') })

  // Paiement en 4 fois : 120 €, deux échéances passées, chacune une dépense rattachée.
  const debt = { id: uid(), kind: 'installments' as const, label: 'Casque audio', counterparty: 'PayPal', totalCents: 12000, installments: 4, installmentCents: 3000, startDate: day(-1, 10), categoryId: catId('Plaisir'), archived: false }
  d.debts.push(debt)
  for (const m of [-1, 0]) op({ date: day(m, 10), accountId: paypal, amountCents: -3000, label: 'Casque audio', categoryId: catId('Plaisir'), debtId: debt.id })

  // Prêt d'un ami : 250 € reçus (le capital théorique ne bouge pas), 100 € rendus.
  const loan = { id: uid(), kind: 'loan' as const, label: 'Prêt de Camille', counterparty: 'Camille', accountId: friend, totalCents: 25000, startDate: day(-2, 3), archived: false }
  d.debts.push(loan)
  transfer(day(-2, 3), friend, checking, 25000, 'Prêt de Camille')
  transfer(day(0, 2), checking, friend, 10000, 'Remboursement Camille')

  // Micro-entreprise : une vente encaissée sur PayPal.
  const sale = { id: uid(), date: day(0, 6), label: 'Figurine STL', channel: 'Cults3D', amountCents: 2500, declared: 'yes' as const }
  d.sales.push(sale)
  op({ date: sale.date, accountId: paypal, amountCents: 2500, label: 'Vente Figurine STL', categoryId: catId('Vente STL'), volet: 'business', saleId: sale.id })

  // PEA : un ETF monde, deux achats.
  const asset = { id: uid(), name: 'ETF Monde', kind: 'etf' as const, accountId: pea, monthlyTargetCents: 10000, color: '#7FCB9A' }
  d.assets.push(asset)
  d.trades.push({ id: uid(), date: day(-2, 20), assetId: asset.id, side: 'buy', quantity: 18, unitPrice: 5.4, feesCents: 0 })
  d.trades.push({ id: uid(), date: day(-1, 20), assetId: asset.id, side: 'buy', quantity: 18, unitPrice: 5.52, feesCents: 0 })
  d.prices.push({ assetId: asset.id, date: day(0, 1), close: 5.61, source: 'api' })

  d.recurrings.push({ id: uid(), label: 'Loyer', amountCents: -65000, categoryId: catId('Charges'), accountId: checking, volet: 'perso', day: 5, frequency: 'monthly', active: true })
  d.recurrings.push({ id: uid(), label: 'Musique en ligne', amountCents: -999, categoryId: catId('Abonnements'), accountId: paypal, volet: 'perso', day: 12, frequency: 'monthly', active: true })
  return d
}
