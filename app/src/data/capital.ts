// Calculs purs : soldes, valeur des placements, impôts si je vendais, capital réel et théorique (cahier 4.1, 4.6, 4.7).
// Tout est donné « à une date » (AAAA-MM-JJ) : les courbes dans le temps appellent les mêmes fonctions jour après jour.
import { installmentsStatus } from './ops'
import type { Account, Data } from './schema'

const cents = (euros: number) => Math.round(euros * 100)

/** Solde d'un compte à une date : solde d'ouverture + opérations confirmées + parts des autres sur les dépenses
 *  partagées (compte Tricount). Jamais saisi à la main ; un ajustement daté sert à recaler. */
export function balance(d: Data, accountId: string, date: string): number {
  let total = d.accounts.find((a) => a.id === accountId)?.openingBalanceCents ?? 0
  for (const o of d.operations) {
    if (o.status !== 'done' || o.date > date) continue
    if (o.accountId === accountId) total += o.amountCents
    if (o.shareAccountId === accountId) total += o.shareCents ?? 0
  }
  return total
}

/** Cours d'un titre à une date : le dernier connu, la saisie manuelle l'emportant le même jour. Sans aucun cours,
 *  le prix du dernier achat (un prix réel, jamais une valeur inventée). null si rien n'existe. */
export function priceAt(d: Data, assetId: string, date: string): number | null {
  let best: { date: string; close: number; manual: boolean } | null = null
  for (const p of d.prices) {
    if (p.assetId !== assetId || p.date > date) continue
    const manual = p.source === 'manual'
    if (!best || p.date > best.date || (p.date === best.date && manual && !best.manual)) best = { date: p.date, close: p.close, manual }
  }
  if (best) return best.close
  const trades = d.trades.filter((t) => t.assetId === assetId && t.date <= date).sort((a, b) => a.date.localeCompare(b.date))
  return trades.at(-1)?.unitPrice ?? null
}

const fiveYearsAfter = (day: string) => `${Number(day.slice(0, 4)) + 5}${day.slice(4)}`

/** Placement (PEA) à une date. Espèces = solde du compte − achats (montant + frais) + ventes (montant − frais).
 *  Gain = valeur − versements nets ; impôt si je vendais = gain × (prélèvements sociaux, + impôt sur le revenu
 *  avant les 5 ans du plan). Aucun impôt sur une perte. */
export function investment(d: Data, account: Account, date: string) {
  const assets = d.assets.filter((a) => a.accountId === account.id)
  let cashCents = balance(d, account.id, date), holdingsCents = 0
  for (const asset of assets) {
    let quantity = 0
    for (const t of d.trades) {
      if (t.assetId !== asset.id || t.date > date) continue
      const gross = cents(t.quantity * t.unitPrice)
      if (t.side === 'buy') { quantity += t.quantity; cashCents -= gross + t.feesCents }
      else { quantity -= t.quantity; cashCents += gross - t.feesCents }
    }
    const price = priceAt(d, asset.id, date)
    if (quantity && price !== null) holdingsCents += cents(quantity * price)
  }
  const depositsCents = account.openingBalanceCents + d.operations
    .filter((o) => o.accountId === account.id && o.kind === 'transfer' && o.status === 'done' && o.date <= date)
    .reduce((t, o) => t + o.amountCents, 0)
  const valueCents = cashCents + holdingsCents
  const gainCents = valueCents - depositsCents
  const { peaSocialRate, pfuIncomeRate } = d.settings.tax
  const afterFiveYears = !!account.openedOn && date >= fiveYearsAfter(account.openedOn)
  const taxRate = afterFiveYears ? peaSocialRate : peaSocialRate + pfuIncomeRate
  return { cashCents, holdingsCents, valueCents, depositsCents, gainCents, taxRate, taxCents: gainCents > 0 ? Math.round(gainCents * taxRate) : 0 }
}

/** Les deux capitaux et la cascade de l'un à l'autre (écran Capital). Dettes en positif, retirées du théorique. */
export function capital(d: Data, date: string) {
  const c = { realCents: 0, investmentsCents: 0, taxCents: 0, sharesCents: 0, owedToMeCents: 0, iOweCents: 0, theoreticalCents: 0 }
  for (const a of d.accounts) {
    if (a.openingDate > date) continue
    if (a.type === 'investment') {
      const inv = investment(d, a, date)
      c.investmentsCents += inv.valueCents
      c.taxCents += inv.taxCents
      continue
    }
    const b = balance(d, a.id, date)
    if (a.type === 'checking' || a.type === 'card_deferred' || a.type === 'savings') c.realCents += b
    else if (a.type === 'shares') c.sharesCents += b
    else if (b > 0) c.owedToMeCents += b // Tricount ou prêt : positif = on me doit
    else c.iOweCents -= b
  }
  for (const debt of d.debts) {
    if (debt.kind === 'installments' && debt.startDate <= date) c.iOweCents += installmentsStatus(debt, d, date).remainingCents
  }
  if (!d.settings.tax.deductFromTheoretical) c.taxCents = 0
  c.theoreticalCents = c.realCents + c.investmentsCents - c.taxCents + c.sharesCents + c.owedToMeCents - c.iOweCents
  return c
}
