// Micro-entreprise (cahier 3 E1–E5, 6.2 ; ECRANS.md 5) : chiffre d'affaires déclaré, échéances et paiements Urssaf,
// ventes par canal. Le CA = ventes déclarées (« oui ») ; une vente non déclarée reste un revenu perso, hors CA. Pur.
import { uid, type Data, type Sale } from './schema'

export type Period = { start: string; end: string; dueDate: string; label: string; key: string }
const pad = (n: number) => String(n).padStart(2, '0')
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate() // m : 1-12
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const MONTH_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** Taux en vigueur à une date (réglage daté) : cotisations BIC + versement libératoire. */
export function rateAt(d: Data, day: string) {
  const r = [...d.settings.urssaf.rates].sort((a, b) => a.from.localeCompare(b.from)).filter((x) => x.from <= day).at(-1) ?? d.settings.urssaf.rates[0]
  return { bic: r.bic, vl: r.vl, total: Math.round((r.bic + r.vl) * 10000) / 10000 }
}

/** Période de déclaration contenant un jour (trimestre ou mois selon le réglage daté) et sa date limite :
 *  dernier jour du mois qui suit la fin de période (31 janvier pour le 4e trimestre). */
export function periodOf(d: Data, day: string): Period {
  const p = [...d.settings.urssaf.periodicity].sort((a, b) => a.from.localeCompare(b.from)).filter((x) => x.from <= day).at(-1) ?? d.settings.urssaf.periodicity[0]
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7))
  const [m1, m2] = p.period === 'quarter' ? [Math.floor((m - 1) / 3) * 3 + 1, Math.floor((m - 1) / 3) * 3 + 3] : [m, m]
  const dueM = m2 === 12 ? 1 : m2 + 1, dueY = m2 === 12 ? y + 1 : y
  const q = (m1 - 1) / 3 + 1
  return {
    start: `${y}-${pad(m1)}-01`, end: `${y}-${pad(m2)}-${pad(lastDay(y, m2))}`, dueDate: `${dueY}-${pad(dueM)}-${pad(lastDay(dueY, dueM))}`,
    label: p.period === 'quarter' ? `${q === 1 ? '1er' : `${q}e`} trimestre ${y}` : `${MONTH_LONG[m1 - 1].replace(/^./, (c) => c.toUpperCase())} ${y}`,
    key: p.period === 'quarter' ? `${y}-T${q}` : `${y}-${pad(m1)}`,
  }
}

const declared = (s: Sale) => s.declared === 'yes'
/** CA déclaré entre deux dates comprises. */
export const revenue = (d: Data, start: string, end: string) => d.sales.filter((s) => declared(s) && s.date >= start && s.date <= end).reduce((t, s) => t + s.amountCents, 0)

/** CA déclaré par mois, du premier mois de vente au mois courant. */
export function monthlyRevenue(d: Data, today: string): [string, number][] {
  const first = d.sales.map((s) => s.date).sort()[0]
  if (!first) return []
  const out: [string, number][] = []
  for (let y = Number(first.slice(0, 4)), m = Number(first.slice(5, 7)); `${y}-${pad(m)}` <= today.slice(0, 7); m === 12 ? (y++, m = 1) : m++) {
    const key = `${y}-${pad(m)}`
    out.push([key, revenue(d, `${key}-01`, `${key}-31`)])
  }
  return out
}

/** Lignes de l'onglet Urssaf, de la plus récente à la plus ancienne : CA, estimé, payé, échéance, statut. */
export function urssafRows(d: Data, today: string) {
  const first = d.sales.map((s) => s.date).sort()[0]
  if (!first) return []
  const rows = []
  for (let p = periodOf(d, first); p.start <= today; p = periodOf(d, nextDay(p.end))) {
    const stored = d.urssafPeriods.find((x) => x.start === p.start && x.end === p.end)
    const rev = stored?.revenueCents ?? revenue(d, p.start, p.end)
    const rate = stored?.rate ?? rateAt(d, p.start).total
    const paid = stored?.paidCents
    rows.push({
      // Estimé : au taux réglé (figé au paiement) ; rate : le taux réel du paiement une fois payé.
      period: p, revenueCents: rev, rate, estimatedCents: stored?.dueCents ?? Math.round(rev * rate), paidCents: paid, paidOn: stored?.paidOn, id: stored?.id,
      status: paid !== undefined ? 'paid' as const : p.end >= today ? 'current' as const : rev === 0 ? 'none' as const : today > p.dueDate ? 'late' as const : 'due' as const,
    })
  }
  return rows.reverse()
}
const nextDay = (day: string) => { const t = new Date(`${day}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10) }

/** Ventes de l'année par canal (déclarées), et ventes non déclarées (hors micro). */
export function channelsOf(d: Data, year: string) {
  const sales = d.sales.filter((s) => s.date.startsWith(year))
  const totals = new Map<string, number>()
  for (const s of sales.filter(declared)) totals.set(s.channel, (totals.get(s.channel) ?? 0) + s.amountCents)
  const sum = [...totals.values()].reduce((t, v) => t + v, 0)
  const undeclared = sales.filter((s) => s.declared === 'no')
  return {
    channels: [...totals].sort((a, b) => b[1] - a[1]).map(([channel, cents]) => ({ channel, cents, pct: sum ? Math.round((cents / sum) * 100) : 0 })),
    undeclared: { count: undeclared.length, cents: undeclared.reduce((t, s) => t + s.amountCents, 0) },
    unsure: sales.filter((s) => s.declared === 'unsure').length,
  }
}

/** Enregistre (ou corrige) le paiement d'une période : la période (CA figé, dû, payé) et la dépense Urssaf rattachée.
 *  La dépense est proposée « à confirmer » (status planned) : l'appli la propose, l'utilisateur la complète (cahier 4.7).
 *  Une période déjà payée garde sa dépense, mise à jour (montant, date, compte) : jamais de doublon. */
export function payUrssaf(d: Data, p: Period, paidCents: number, accountId: string, date: string, status: 'planned' | 'done' = 'planned'): Data {
  const rev = revenue(d, p.start, p.end), setting = rateAt(d, p.start).total
  // Taux retenu pour la période : celui du paiement réel (payé ÷ CA), le taux réglé servant seulement à l'estimer.
  const rate = rev > 0 ? Math.min(1, Math.round((paidCents / rev) * 10000) / 10000) : setting
  const existing = d.urssafPeriods.find((x) => x.start === p.start && x.end === p.end)
  const period = { id: existing?.id ?? uid(), start: p.start, end: p.end, dueDate: p.dueDate, revenueCents: rev, rate, dueCents: Math.round(rev * setting), paidCents, paidOn: date }
  const category = d.settings.categories.find((c) => c.name === 'Urssaf')
  const linked = d.operations.find((o) => o.urssafPeriodId === period.id)
  const fields = { date, accountId, amountCents: -paidCents }
  return {
    ...d,
    urssafPeriods: [...d.urssafPeriods.filter((x) => x.id !== period.id), period],
    operations: linked
      ? d.operations.map((o) => (o.id === linked.id ? { ...o, ...fields } : o))
      : [...d.operations, {
        id: uid(), ...fields, kind: 'expense', label: `Urssaf · ${p.label}`, volet: 'business', status, source: 'manual',
        ...(category ? { categoryId: category.id } : {}), urssafPeriodId: period.id,
      }],
  }
}

/** Annule le paiement d'une période : la période redevient à payer, sa dépense Urssaf disparaît. */
export function unpayUrssaf(d: Data, periodId: string): Data {
  return { ...d, urssafPeriods: d.urssafPeriods.filter((x) => x.id !== periodId), operations: d.operations.filter((o) => o.urssafPeriodId !== periodId) }
}

export const monthLabel = (key: string) => `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(2, 4)}`
