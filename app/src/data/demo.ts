// Données inventées (dev, aperçu navigateur, captures du README) : aucun nom, montant ni numéro réel.
// 13 mois d'historique jusqu'à aujourd'hui, avec un exemple de chaque cas du cahier 4.3 : virements internes, débit différé,
// Tricount, paiement en N fois, prêt, ventes STL, Urssaf, PEA ; le mois en cours a des récurrents « à confirmer ».
// Tirages pseudo-aléatoires à graine fixe : mêmes données à chaque lancement (captures stables).
import { recurringDue } from './edit'
import { quarterMonths } from './recurrings'
import { payUrssaf, urssafRows } from './business'
import { defaultData, uid, type Data, type Operation, type Recurring } from './schema'

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function random(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function demoData(today = new Date()): Data {
  const d = defaultData()
  const rnd = random(42)
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]
  const cents = (min: number, max: number) => Math.round((min + rnd() * (max - min)) * 100)
  const todayIso = isoDay(today)
  const dateOf = (m: number, dom: number) => {
    const last = new Date(today.getFullYear(), today.getMonth() + m + 1, 0).getDate()
    return isoDay(new Date(today.getFullYear(), today.getMonth() + m, Math.min(dom, last)))
  }
  const catId = (name: string) => d.settings.categories.find((c) => c.name === name)!.id
  const FIRST = -12
  const start = dateOf(FIRST - 1, 1)

  const acc = (name: string, type: Data['accounts'][number]['type'], openingBalanceCents: number, extra = {}) => {
    const a = { id: uid(), name, type, openingBalanceCents, openingDate: start, archived: false, ...extra }
    d.accounts.push(a)
    return a.id
  }
  const checking = acc('Compte chèque', 'checking', 145000, { institution: 'Banque', mask: '412' })
  const card = acc('Carte', 'card_deferred', 0, { institution: 'Banque', mask: '907' })
  const livret = acc('Livret A', 'savings', 300000, { institution: 'Banque', mask: '965' })
  const paypal = acc('PayPal', 'checking', 4500, { institution: 'PayPal' })
  const pea = acc('PEA', 'investment', 0, { institution: 'Courtier', openedOn: dateOf(-8, 7) })
  acc('Parts sociales', 'shares', 1500, { institution: 'Banque' })
  const tricount = acc('Tricount Maison', 'shared', 0)
  const friend = acc('Prêt de Camille', 'debt', 0)
  const lent = acc('Avance à Max', 'debt', 0)

  const op = (o: Partial<Operation> & Pick<Operation, 'date' | 'accountId' | 'amountCents' | 'label'>): Operation | null => {
    if (o.date > todayIso && o.status !== 'planned') return null // pas d'opération passée dans le futur
    const full: Operation = { id: uid(), kind: o.amountCents < 0 ? 'expense' : 'income', volet: 'perso', status: 'done', source: 'manual', ...o }
    d.operations.push(full)
    return full
  }
  const transfer = (date: string, from: string, to: string, amount: number, label: string, extra: Partial<Operation> = {}) => {
    if (date > todayIso) return
    const transferId = uid()
    op({ date, accountId: from, amountCents: -amount, label, kind: 'transfer', transferId, ...extra })
    op({ date, accountId: to, amountCents: amount, label, kind: 'transfer', transferId, ...extra })
  }

  // Récurrents (modèles) : chaque mois passé, une opération confirmée ; ce mois-ci après aujourd'hui, « à confirmer ».
  const rec = (label: string, amountCents: number, category: string, accountId: string, day: number, extra: Partial<Recurring> = {}) => {
    const r: Recurring = { id: uid(), label, amountCents, categoryId: catId(category), accountId, volet: 'perso', day, frequency: 'monthly', active: true, ...extra }
    d.recurrings.push(r)
    return r
  }
  const recurrings = [
    rec('Loyer / électricité', -54250, 'Charges', checking, 5),
    rec('Assurance voiture', -2494, 'Charges', checking, 30),
    rec('Forfait mobile', -1599, 'Charges', checking, 30),
    rec('Assistant IA', -2160, 'Abonnements', card, 28),
    rec('Musique en ligne', -1099, 'Abonnements', paypal, 12),
    rec('Salle de sport', -2999, 'Abonnements', checking, 3),
    rec('Nom de domaine', -1199, 'Abonnements', card, 2, { frequency: 'yearly', months: [9] }),
    rec('Eau', -4500, 'Charges', checking, 15, { frequency: 'quarterly', months: quarterMonths(1) }),
  ]

  const debt = { id: uid(), kind: 'installments' as const, label: 'Casque audio', counterparty: 'PayPal', totalCents: 9996, installments: 4, installmentCents: 2499, startDate: dateOf(-2, 20), categoryId: catId('Plaisir'), archived: false }
  d.debts.push(debt)
  const loan = { id: uid(), kind: 'loan' as const, label: 'Prêt de Camille', counterparty: 'Camille', accountId: friend, totalCents: 25000, startDate: dateOf(-5, 3), archived: false }
  d.debts.push(loan)
  transfer(dateOf(-5, 3), friend, checking, 25000, 'Prêt de Camille')
  transfer(dateOf(-1, 2), checking, friend, 10000, 'Remboursement Camille')
  // Prêt accordé : 100 € avancés à un ami (on me doit).
  d.debts.push({ id: uid(), kind: 'loan', label: 'Avance à Max', counterparty: 'Max', accountId: lent, totalCents: 10000, startDate: dateOf(-1, 12), archived: false })
  transfer(dateOf(-1, 12), checking, lent, 10000, 'Avance à Max')
  // Paiement en 3 fois : une échéance passée.
  const chair = { id: uid(), kind: 'installments' as const, label: 'Chaise de bureau', counterparty: 'PayPal', totalCents: 12000, installments: 3, installmentCents: 4000, startDate: dateOf(-1, 5), categoryId: catId('Imprévu'), archived: false }
  d.debts.push(chair)

  // Titre inventé, sans code de source : ses cours de démo ne se mêlent jamais à de vrais cours.
  const asset = { id: uid(), name: 'ETF Monde', isin: 'FR0000000001', kind: 'etf' as const, accountId: pea, monthlyTargetCents: 10000, color: '#5FC4B8',
    indexId: d.settings.indices.find((x) => x.name === 'MSCI World')?.id }
  d.assets.push(asset)
  let price = 5.1

  const SHOPS = ['Supermarché', 'Primeur du marché', 'Boulangerie', 'Épicerie bio', 'Courses appoint']
  const FUN = ['Cinéma', 'Librairie', 'Jeu vidéo', 'Concert', 'Musée']
  const FOOD = ['Pizzeria', 'Bar du port', 'Restaurant japonais', 'Crêperie']
  for (let m = FIRST; m <= 0; m++) {
    op({ date: dateOf(m - 1, 28), accountId: checking, amountCents: cents(1850, 2050), label: 'Salaire', categoryId: catId('Salaire') })
    for (const r of recurrings) {
      if (!recurringDue(r, dateOf(m, 1).slice(0, 7))) continue
      const date = dateOf(m, r.day)
      if (date > todayIso && m === 0) op({ date, accountId: r.accountId, amountCents: r.amountCents, label: r.label, categoryId: r.categoryId, status: 'planned', source: 'recurring', recurringId: r.id })
      else op({ date, accountId: r.accountId, amountCents: r.amountCents, label: r.label, categoryId: r.categoryId, source: 'recurring', recurringId: r.id })
    }
    const cardOp = (dom: number, amount: number, label: string, category: string, extra: Partial<Operation> = {}) =>
      op({ date: dateOf(m, dom), accountId: card, amountCents: -amount, label, categoryId: catId(category), ...extra })
    for (let i = 0; i < 5; i++) cardOp(2 + i * 6, cents(8, 75), pick(SHOPS), 'Courses')
    for (let i = 0; i < 2; i++) cardOp(4 + i * 11, cents(12, 45), pick(FOOD), 'Resto / Bar')
    cardOp(9, cents(15, 60), 'Carburant', 'Transport')
    cardOp(19, cents(9, 40), pick(FUN), 'Plaisir')
    if (m % 3 === 0) cardOp(14, cents(18, 35), 'Pharmacie', 'Santé')
    if (m % 4 === 1) cardOp(22, cents(30, 90), 'Réparation imprévue du chauffe-eau de la salle de bains (intervention en urgence un dimanche)', 'Imprévu', { note: 'Facture gardée dans le dossier logement' })
    cardOp(25, 4620, 'Courses partagées', 'Courses', { shareAccountId: tricount, shareCents: 2310 })
    // Fin de mois : le compte chèque solde l'en-cours de la carte (tous les achats carte du mois).
    const month = dateOf(m, 1).slice(0, 7)
    const cardTotal = -d.operations.filter((o) => o.accountId === card && o.status === 'done' && o.date.startsWith(month)).reduce((t, o) => t + o.amountCents, 0)
    if (m < 0) transfer(dateOf(m, 31), checking, card, cardTotal, 'Prélèvement carte (débit différé)')

    op({ date: dateOf(m, 27), accountId: paypal, amountCents: -600, label: 'Soutien créateur', categoryId: catId('Abonnements') })
    op({ date: dateOf(m, 11), accountId: tricount, amountCents: -cents(10, 25), label: 'Restaurant (payé par Sam)', categoryId: catId('Resto / Bar') })
    if (m % 4 === 0) transfer(dateOf(m, 26), tricount, checking, 2000, 'Remboursement Tricount')

    // Micro-entreprise : ventes STL sur PayPal, rapatriées sur le compte chèque ; Urssaf chaque trimestre.
    for (let i = 0; i < 1 + Math.floor(rnd() * 3); i++) {
      const date = dateOf(m, 6 + i * 8)
      const sale = { id: uid(), date, label: pick(['Base décor', 'Figurine dragon', 'Buste guerrier', 'Pack accessoires']), channel: pick(d.settings.channels), amountCents: cents(15, 240), declared: (rnd() < 0.9 ? 'yes' : 'no') as 'yes' | 'no' }
      if (date > todayIso) continue
      d.sales.push(sale)
      op({ date, accountId: paypal, amountCents: sale.amountCents, label: sale.label, categoryId: catId('Vente STL'), volet: 'business', saleId: sale.id })
    }
    transfer(dateOf(m, 25), paypal, checking, cents(60, 160), 'Transfert vers le compte', { volet: 'business' })

    // Épargne : livret, et PEA depuis son ouverture (un achat par versement).
    transfer(dateOf(m, 15), checking, livret, pick([10000, 20000, 30000]), 'Virement Livret A')
    if (m >= -8 && dateOf(m, 18) <= todayIso) {
      transfer(dateOf(m, 18), checking, pea, 10000, 'Versement PEA', { volet: 'invest' })
      price = Math.round((price * (1 + (rnd() - 0.4) * 0.05)) * 1e4) / 1e4
      d.trades.push({ id: uid(), date: dateOf(m, 19), assetId: asset.id, side: 'buy', quantity: Math.floor(9900 / (price * 100)), unitPrice: price, feesCents: 0 })
      d.prices.push({ assetId: asset.id, date: dateOf(m, 19), close: price, source: 'api' }, { assetId: asset.id, date: dateOf(m, 5), close: Math.round(price * (0.98 + rnd() * 0.03) * 1e4) / 1e4, source: 'api' })
    }
  }
  // Enveloppes du budget, chaque mois (un peu justes sur les courses, pour voir un dépassement).
  const ENVELOPES: [string, number][] = [['Charges', 62000], ['Courses', 26000], ['Transport', 6000], ['Santé', 2500], ['Plaisir', 8000], ['Resto / Bar', 6000],
    ['Abonnements', 9000], ['Imprévu', 4500], ['Épargne', 20000], ['Investissement', 10000]]
  for (let m = FIRST; m <= 0; m++) for (const [name, cents] of ENVELOPES) d.budgets.push({ id: uid(), month: dateOf(m, 1).slice(0, 7), categoryId: catId(name), amountCents: cents })
  // Urssaf : chaque période échue est payée quelques jours avant sa date limite (montant estimé arrondi à l'euro).
  for (const r of urssafRows(d, todayIso).filter((x) => x.status === 'late' || x.status === 'due').reverse()) {
    const pay = new Date(`${r.period.dueDate}T12:00`); pay.setDate(pay.getDate() - 4)
    if (isoDay(pay) <= todayIso) Object.assign(d, payUrssaf(d, r.period, Math.ceil(r.estimatedCents / 100) * 100, checking, isoDay(pay), 'done'))
  }
  // Deux factures (PDF générés ailleurs ; seuls les noms sont gardés ici).
  d.sales.filter((s) => s.declared === 'yes').slice(-2).forEach((s, i) => {
    const inv = { id: uid(), number: `F-${s.date.slice(0, 4)}-0${i + 1}`, date: s.date, client: 'Client Exemple', amountCents: s.amountCents, file: `F-${s.date.slice(0, 4)}-0${i + 1}.pdf`, paidOn: s.date }
    d.invoices.push(inv)
    s.invoiceId = inv.id
  })
  // Paiement en 4 fois : trois échéances passées.
  for (const m of [-2, -1, 0]) op({ date: dateOf(m, 20), accountId: paypal, amountCents: -2499, label: 'Casque audio', categoryId: catId('Plaisir'), debtId: debt.id })
  op({ date: dateOf(-1, 5), accountId: paypal, amountCents: -4000, label: 'Chaise de bureau', categoryId: catId('Imprévu'), debtId: chair.id })
  d.prices.push({ assetId: asset.id, date: todayIso, close: Math.round(price * 1.02 * 1e4) / 1e4, source: 'api' })
  return d
}
