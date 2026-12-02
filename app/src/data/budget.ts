// Budget (cahier 3 P9, 5, ECRANS.md 3) : une enveloppe par catégorie et par mois, groupées Essentiel / Envies / Épargne.
// Le groupe Épargne n'a pas de dépenses : il se remplit des virements mis de côté (livret, placements), qui restent
// des virements (jamais des dépenses). Rien ne s'applique tout seul : les suggestions ne sont que du texte.
import { budgetMonth, monthStats } from './ops'
import { uid, type Category, type Data } from './schema'

export type Group = 'essential' | 'wants' | 'savings'
export const GROUPS: { id: Group; label: string; color: string; target: number }[] = [
  { id: 'essential', label: 'Essentiel', color: '#E0B07A', target: 50 },
  { id: 'wants', label: 'Envies', color: '#C9A0DC', target: 30 },
  { id: 'savings', label: 'Épargne', color: '#5FC4B8', target: 20 },
]

const shift = (m: string, n: number) => {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Catégories du budget : celles qui ont un groupe (dépenses), non archivées. */
export const budgetCategories = (d: Data) => d.settings.categories.filter((c) => c.kind === 'expense' && c.group && !c.archived)

/** Mis de côté dans le mois, par catégorie d'épargne : virements nets vers les placements (catégorie du volet
 *  Investissement) ou vers l'épargne disponible (les autres catégories d'épargne). */
export function savedByCategory(d: Data, month: string): Map<string, number> {
  const types = new Map(d.accounts.map((a) => [a.id, a.type]))
  let toInvest = 0, toSavings = 0
  for (const o of d.operations) {
    if (o.kind !== 'transfer' || o.status !== 'done' || budgetMonth(o, d) !== month) continue
    const t = types.get(o.accountId)
    if (t === 'investment') toInvest += o.amountCents
    if (t === 'savings') toSavings += o.amountCents
  }
  const out = new Map<string, number>()
  const savings = budgetCategories(d).filter((c) => c.group === 'savings')
  const invest = savings.find((c) => c.volet === 'invest'), other = savings.find((c) => c.volet !== 'invest')
  if (invest) out.set(invest.id, toInvest)
  if (other) out.set(other.id, toSavings + (invest ? 0 : toInvest))
  return out
}

/** Réalisé du mois par catégorie : dépenses (ma part), ou mis de côté pour le groupe Épargne. */
export function spentByCategory(d: Data, month: string): Map<string, number> {
  const spent = new Map(monthStats(d, month).byCategory)
  for (const [id, v] of savedByCategory(d, month)) spent.set(id, v)
  return spent
}

export const envelope = (d: Data, month: string, categoryId: string) => d.budgets.find((b) => b.month === month && b.categoryId === categoryId)?.amountCents

/** Moyenne des 3 mois précédents (aide à choisir une enveloppe réaliste). */
export function average3(d: Data, month: string, categoryId: string): number {
  const total = [1, 2, 3].reduce((t, k) => t + (spentByCategory(d, shift(month, -k)).get(categoryId) ?? 0), 0)
  return Math.round(total / 3)
}

/** Fixe l'enveloppe d'une catégorie pour un mois (null = la retirer). */
export function setEnvelope(d: Data, month: string, categoryId: string, cents: number | null): Data {
  const others = d.budgets.filter((b) => !(b.month === month && b.categoryId === categoryId))
  return { ...d, budgets: cents === null ? others : [...others, { id: uid(), month, categoryId, amountCents: cents }] }
}

/** Copie les enveloppes d'un mois sur un autre (celles du mois cible sont remplacées). */
export function copyEnvelopes(d: Data, from: string, to: string): Data {
  const source = d.budgets.filter((b) => b.month === from)
  return { ...d, budgets: [...d.budgets.filter((b) => b.month !== to), ...source.map((b) => ({ ...b, id: uid(), month: to }))] }
}

/** Synthèse du mois. `elapsed` = part du mois écoulée (0 à 1), pour la barre « en avance » et le reste par jour.
 *  `day` (mois en cours) : le mois précédent n'est compté que jusqu'au même jour, pour une comparaison juste. */
export function budgetSummary(d: Data, month: string, elapsed: number, daysLeft: number, day?: number) {
  const cats = budgetCategories(d)
  const spent = spentByCategory(d, month)
  const prevMonth = shift(month, -1)
  const upToDay = day === undefined ? d : { ...d, operations: d.operations.filter((o) => !o.date.startsWith(prevMonth) || Number(o.date.slice(8)) <= day) }
  const prev = spentByCategory(upToDay, prevMonth)
  const rows = cats.map((c: Category) => {
    const env = envelope(d, month, c.id)
    const s = spent.get(c.id) ?? 0
    return { category: c, group: c.group as Group, envelopeCents: env, spentCents: s, prevCents: prev.get(c.id) ?? 0 }
  })
  const expense = rows.filter((r) => r.group !== 'savings')
  const income = monthStats(d, month).incomeCents
  const allocated = rows.reduce((t, r) => t + (r.envelopeCents ?? 0), 0)
  const expenseEnvelopes = expense.reduce((t, r) => t + (r.envelopeCents ?? 0), 0)
  const spentTotal = expense.reduce((t, r) => t + r.spentCents, 0)
  const overruns = expense.reduce((t, r) => t + Math.max(0, r.spentCents - (r.envelopeCents ?? 0)), 0)
  const remaining = expenseEnvelopes - spentTotal
  return {
    rows, income, allocated, toAllocate: income - allocated, expenseEnvelopes, spentTotal, overruns, remaining,
    perDay: daysLeft > 0 ? Math.round(Math.max(0, remaining) / daysLeft) : 0,
    possible: income - expenseEnvelopes - overruns,
    groups: GROUPS.map((g) => {
      const rs = rows.filter((r) => r.group === g.id)
      return { ...g, envelopeCents: rs.reduce((t, r) => t + (r.envelopeCents ?? 0), 0), spentCents: rs.reduce((t, r) => t + r.spentCents, 0) }
    }),
    elapsed,
  }
}
