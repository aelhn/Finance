// Lecture et modification des opérations pour l'écran Opérations : lignes du mois (virements fusionnés), solde après
// chaque ligne, récurrents du mois, duplication, saisie, suppression. Pur : renvoie de nouvelles données.
import { budgetMonth } from './ops'
import { uid, type Data, type Operation, type Recurring } from './schema'

export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Une ligne du tableau : une opération, ou les deux côtés d'un virement (montant positif, de → vers). */
export type Row = { op: Operation; to?: Operation; here?: Operation } // here : côté du mois affiché si l'autre est dans un autre mois

/** Lignes d'un mois budgétaire, prévues comprises ; un virement = une seule ligne (côté sortie). */
export function monthRows(d: Data, month: string): Row[] {
  const rows: Row[] = []
  const pairs = new Map<string, Operation[]>()
  for (const o of d.operations) {
    if (budgetMonth(o, d) !== month) continue
    if (!o.transferId) { rows.push({ op: o }); continue }
    pairs.set(o.transferId, [...(pairs.get(o.transferId) ?? []), o])
  }
  for (const [a, found] of pairs.values()) {
    // Autre côté dans un autre mois (PayPal débité le 28, banque le 1er) : on va le chercher, ça reste un virement.
    // Chaque mois n'affiche que ses dates : la ligne prend la date (et le solde) du côté qui tombe dans ce mois.
    const b = found ?? d.operations.find((x) => x.transferId === a.transferId && x !== a)
    if (!b) rows.push({ op: a })
    else if (found || a.amountCents < 0) rows.push(a.amountCents < 0 ? { op: a, to: b } : { op: b, to: a })
    else rows.push({ op: { ...b, date: a.date }, to: a, here: a })
  }
  return rows
}

/** Solde de chaque compte juste après chaque opération confirmée (ordre : date, puis ordre de saisie). */
export function balancesAfter(d: Data): Map<string, number> {
  const out = new Map<string, number>()
  const running = new Map(d.accounts.map((a) => [a.id, a.openingBalanceCents]))
  const done = d.operations.map((o, i) => ({ o, i })).filter(({ o }) => o.status === 'done')
    .sort((a, b) => a.o.date.localeCompare(b.o.date) || a.i - b.i)
  for (const { o } of done) {
    const v = (running.get(o.accountId) ?? 0) + o.amountCents
    running.set(o.accountId, v)
    out.set(o.id, v)
    if (o.shareAccountId) running.set(o.shareAccountId, (running.get(o.shareAccountId) ?? 0) + (o.shareCents ?? 0))
  }
  return out
}

const lastDay = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()
const inMonth = (month: string, day: number) => `${month}-${String(Math.min(day, lastDay(month))).padStart(2, '0')}`

/** Le récurrent tombe-t-il ce mois-ci ? (actif, dans sa période, mois prévus pour le trimestriel et l'annuel) */
export function recurringDue(r: Recurring, month: string): boolean {
  if (!r.active || (r.start && month < r.start) || (r.end && month > r.end)) return false
  if (r.frequency === 'monthly') return true
  return (r.months ?? []).includes(Number(month.slice(5)))
}

/** Ajoute, « à confirmer », les récurrents du mois qui n'y sont pas encore. */
export function addRecurrings(d: Data, month: string): Data {
  const present = new Set(d.operations.filter((o) => o.recurringId && o.date.startsWith(month)).map((o) => o.recurringId))
  const added: Operation[] = d.recurrings.filter((r) => recurringDue(r, month) && !present.has(r.id)).map((r) => ({
    id: uid(), date: inMonth(month, r.day), accountId: r.accountId, kind: r.amountCents < 0 ? 'expense' : 'income', amountCents: r.amountCents,
    categoryId: r.categoryId, volet: r.volet, label: r.label, status: 'planned', source: 'recurring', recurringId: r.id,
  }))
  return added.length ? { ...d, operations: [...d.operations, ...added] } : d
}

/** Copie les opérations d'un mois vers un autre (même jour), « à confirmer ». Les virements restent en paires. */
export function duplicateMonth(d: Data, from: string, to: string): Data {
  const ids = new Map<string, string>()
  const copies = d.operations.filter((o) => o.date.startsWith(from)).map((o): Operation => {
    const { id: _id, sourceRef: _s, importId: _i, ...rest } = o
    void _id; void _s; void _i
    const transferId = o.transferId && (ids.get(o.transferId) ?? ids.set(o.transferId, uid()).get(o.transferId))
    return { ...rest, id: uid(), date: inMonth(to, Number(o.date.slice(8))), status: 'planned', source: 'manual', ...(transferId ? { transferId } : {}) }
  })
  return { ...d, operations: [...d.operations, ...copies] }
}

/** Supprime des opérations ; un virement part toujours avec son autre côté. */
export function deleteOps(d: Data, ids: string[]): Data {
  const gone = new Set(ids)
  const transfers = new Set(d.operations.filter((o) => gone.has(o.id) && o.transferId).map((o) => o.transferId))
  return { ...d, operations: d.operations.filter((o) => !gone.has(o.id) && !(o.transferId && transfers.has(o.transferId))) }
}

export const confirmOps = (d: Data, ids: string[]): Data => {
  const set = new Set(ids)
  const pairs = new Set(d.operations.filter((o) => set.has(o.id) && o.transferId).map((o) => o.transferId))
  return { ...d, operations: d.operations.map((o) => (set.has(o.id) || (o.transferId && pairs.has(o.transferId)) ? { ...o, status: 'done' } : o)) }
}

/** Ce que saisit la fenêtre Détail / Nouvelle opération. Montant toujours positif ; le sens vient du genre. */
export type Draft = {
  id?: string // opération modifiée (côté sortie pour un virement)
  kind: Operation['kind']
  date: string
  amountCents: number
  label: string
  accountId: string
  toAccountId?: string // virement
  categoryId?: string
  volet: Operation['volet']
  shareAccountId?: string
  shareCents?: number
  debtId?: string
  note?: string
  status?: Operation['status']
}

/** Crée ou met à jour l'opération (et l'autre côté d'un virement). Renvoie les données et l'id de l'opération. */
export function saveDraft(d: Data, draft: Draft): { data: Data; id: string } {
  const old = draft.id ? d.operations.find((o) => o.id === draft.id) : undefined
  const partner = old?.transferId ? d.operations.find((o) => o.transferId === old.transferId && o.id !== old.id) : undefined
  // Ce que la fenêtre ne modifie pas : origine et liens de chaque côté.
  const keep = (o?: Operation) => o ? { sourceRef: o.sourceRef, importId: o.importId, recurringId: o.recurringId, saleId: o.saleId, tradeId: o.tradeId, urssafPeriodId: o.urssafPeriodId, source: o.source } : { source: 'manual' as const }
  const base = { date: draft.date, label: draft.label.trim(), volet: draft.volet, status: draft.status ?? old?.status ?? 'done', ...(draft.note?.trim() ? { note: draft.note.trim() } : {}) }
  const clean = (o: Operation) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Operation
  const id = old?.id ?? uid()
  let added: Operation[]
  if (draft.kind === 'transfer') {
    const transferId = old?.transferId ?? uid()
    added = [
      { ...base, ...keep(old), id, accountId: draft.accountId, kind: 'transfer', amountCents: -draft.amountCents, transferId },
      { ...base, ...keep(partner ?? old), id: partner?.id ?? uid(), accountId: draft.toAccountId!, kind: 'transfer', amountCents: draft.amountCents, transferId },
    ]
  } else {
    const sign = draft.kind === 'expense' ? -1 : 1
    added = [{
      ...base, ...keep(old), id, accountId: draft.accountId, kind: draft.kind, amountCents: sign * draft.amountCents, categoryId: draft.categoryId,
      ...(draft.kind === 'expense' && draft.shareAccountId && draft.shareCents ? { shareAccountId: draft.shareAccountId, shareCents: draft.shareCents } : {}),
      ...(draft.debtId ? { debtId: draft.debtId } : {}),
    }]
  }
  // Remplacée à sa place (l'ordre de saisie compte pour le solde après) ; l'ancien autre côté disparaît s'il ne sert plus.
  const next = new Map(added.map((o) => [o.id, clean(o)]))
  const kept = d.operations.filter((o) => o.id !== partner?.id || next.has(o.id))
  const operations = [...kept.map((o) => next.get(o.id) ?? o), ...[...next.values()].filter((o) => !kept.some((k) => k.id === o.id))]
  return { data: { ...d, operations }, id }
}

/** Autocomplétion du libellé : premier libellé du mois qui commence par le texte tapé (sans accents ni casse). */
export function labelSuggestion(d: Data, month: string, typed: string): string | null {
  const t = fold(typed)
  if (!t) return null
  const hit = d.operations.find((o) => o.date.startsWith(month) && fold(o.label).startsWith(t) && o.label.length > typed.length)
  return hit ? hit.label : null
}
