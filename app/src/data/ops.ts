// Calculs purs sur les opérations : mois budgétaire, bilan du mois, reste dû des paiements en N fois.
import type { Data, Debt, Operation } from './schema'

const daysIn = (year: number, month: number) => new Date(year, month, 0).getDate() // month 1-12

/** Mois budgétaire (cahier 4.4) : celui de la date, sauf un revenu de catégorie « Salaire » reçu dans les 7 derniers
 *  jours du mois, qui paie le mois suivant. Règle fixe, sans réglage ; `budgetMonth` saisi à la main l'emporte. */
export function budgetMonth(op: Operation, d: Data): string {
  if (op.budgetMonth) return op.budgetMonth
  const [y, m, day] = op.date.split('-').map(Number)
  const salary = op.kind === 'income' && d.settings.categories.find((c) => c.id === op.categoryId)?.name === 'Salaire'
  if (!salary || day <= daysIn(y, m) - 7) return op.date.slice(0, 7)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

/** Ce qu'une opération pèse dans mes dépenses / revenus : rien pour un virement ; pour une dépense partagée,
 *  seulement ma part (la part de l'autre est une créance Tricount). */
export const myAmount = (op: Operation) => op.kind === 'transfer' ? 0 : op.amountCents + (op.shareCents ?? 0)

export type MonthStats = { incomeCents: number; expenseCents: number; savingCents: number; byCategory: Map<string, number> }

/** Bilan d'un mois budgétaire (opérations confirmées seulement). Dépenses en positif ; épargne = revenus − dépenses.
 *  Les virements (livret, PEA, PayPal, prélèvement de la carte) n'y entrent jamais. */
export function monthStats(d: Data, month: string): MonthStats {
  const s: MonthStats = { incomeCents: 0, expenseCents: 0, savingCents: 0, byCategory: new Map() }
  for (const op of d.operations) {
    if (op.status !== 'done' || op.kind === 'transfer' || budgetMonth(op, d) !== month) continue
    const cents = myAmount(op)
    if (op.kind === 'income') s.incomeCents += cents
    else {
      s.expenseCents -= cents
      const key = op.categoryId ?? ''
      s.byCategory.set(key, (s.byCategory.get(key) ?? 0) - cents)
    }
  }
  s.savingCents = s.incomeCents - s.expenseCents
  return s
}

/** Paiement en N fois : échéances payées et reste dû à une date (prélèvements confirmés rattachés à la dette). */
export function installmentsStatus(debt: Debt, d: Data, date: string) {
  const paid = d.operations.filter((o) => o.debtId === debt.id && o.status === 'done' && o.date <= date)
  const paidCents = -paid.reduce((t, o) => t + o.amountCents, 0)
  return { paidCount: paid.length, paidCents, remainingCents: Math.max(0, debt.totalCents - paidCents) }
}
