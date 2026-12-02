// Récurrents (cahier 4.5, ECRANS.md 4) : coûts et libellés des modèles, indépendants des mois.
import type { Data, Recurring } from './schema'

export const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

/** Nombre de prélèvements par an. */
export const perYear = (r: Recurring) => (r.frequency === 'monthly' ? 12 : (r.months ?? []).length)

/** « Mensuel », « Annuel · sept. », « Trimestriel · janv. avr. juil. oct. ». */
export function frequencyLabel(r: Recurring): string {
  if (r.frequency === 'monthly') return 'Mensuel'
  const months = [...(r.months ?? [])].sort((a, b) => a - b).map((m) => MONTHS_SHORT[m - 1]).join(' ')
  return `${r.frequency === 'yearly' ? 'Annuel' : 'Trimestriel'}${months ? ` · ${months}` : ''}`
}

/** Mois d'un trimestriel à partir du premier (mars → mars, juin, sept., déc.). */
export const quarterMonths = (first: number) => [0, 3, 6, 9].map((k) => ((first - 1 + k) % 12) + 1).sort((a, b) => a - b)

/** Cartes de l'écran : dépenses récurrentes actives (les revenus récurrents n'y entrent pas). */
export function recurringStats(d: Data) {
  const active = d.recurrings.filter((r) => r.active)
  const cost = (r: Recurring) => Math.max(0, -r.amountCents) // une dépense, en positif
  const monthly = active.filter((r) => r.frequency === 'monthly')
  const others = active.filter((r) => r.frequency !== 'monthly')
  const othersYear = others.reduce((t, r) => t + cost(r) * perYear(r), 0)
  const monthlyCents = monthly.reduce((t, r) => t + cost(r), 0)
  return {
    monthlyCents, monthlyCount: monthly.length,
    activeCount: active.length, inactiveCount: d.recurrings.length - active.length,
    othersYearCents: othersYear, othersPerMonthCents: Math.round(othersYear / 12),
    yearCents: monthlyCents * 12 + othersYear,
  }
}
