// Dettes et créances (cahier 4.3, 4.7, 6.5 bis ; ECRANS.md 8) : Tricount (comptes partagés), paiements en plusieurs fois
// et prêts, vus comme des tiers dont le solde est positif quand on me doit, négatif quand je dois. Pur.
import { balance } from './capital'
import { installmentsStatus } from './ops'
import { uid, type Account, type Data, type Debt, type Operation } from './schema'

export type ItemKind = 'tricount' | 'installments' | 'loan'
export type Item = { kind: ItemKind; id: string; label: string; balanceCents: number; count: number; lastDate?: string; debt?: Debt; account?: Account; paid?: number; total?: number }
export type Row = { date: string; label: string; detail: string; effectCents: number; status: 'open' | 'settled' | 'refund' | 'paid' | 'due' | 'received' | 'lent' | 'repaid'; opId?: string }

const addMonths = (day: string, n: number) => {
  const [y, m, dd] = day.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  return `${t.toISOString().slice(0, 8)}${String(Math.min(dd, last)).padStart(2, '0')}`
}
const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date)
const fmt = (c: number) => `${(Math.abs(c) / 100).toFixed(2).replace('.', ',')} €`

/** Échéancier d'un paiement en N fois : prélèvements rattachés (payés), puis échéances prévues chaque mois. */
export function schedule(d: Data, debt: Debt, accountName: (id: string) => string): Row[] {
  const paid = d.operations.filter((o) => o.debtId === debt.id && o.status === 'done').sort(byDate)
  const n = debt.installments ?? paid.length
  const per = debt.installmentCents ?? Math.round(debt.totalCents / Math.max(1, n))
  return Array.from({ length: Math.max(n, paid.length) }, (_, k) => {
    const op = paid[k]
    return op
      ? { date: op.date, label: `Échéance ${k + 1} / ${n}`, detail: `Prélevé sur ${accountName(op.accountId)}`, effectCents: -op.amountCents, status: 'paid' as const, opId: op.id }
      : { date: addMonths(debt.startDate, k), label: `Échéance ${k + 1} / ${n}`, detail: 'Prévue', effectCents: per, status: 'due' as const }
  })
}

/** Mouvements d'un compte de tiers (Tricount ou prêt), avec l'effet sur le solde ; Soldé = avant le dernier retour à 0. */
export function movements(d: Data, account: Account, accountName: (id: string) => string): Row[] {
  const ops = d.operations.filter((o) => o.status === 'done' && (o.accountId === account.id || o.shareAccountId === account.id)).sort(byDate)
  const partner = (o: Operation) => d.operations.find((x) => x.transferId === o.transferId && x.id !== o.id)
  // Prêt : le premier virement dit le sens (reçu : négatif ; accordé : positif) ; les suivants en sens inverse remboursent.
  const firstSign = Math.sign(ops.find((o) => o.kind === 'transfer')?.amountCents ?? 0)
  const rows: Row[] = ops.map((o) => {
    if (o.shareAccountId === account.id) {
      return { date: o.date, label: o.label, detail: `Payé par moi · ${fmt(o.amountCents)} · ma part ${fmt(o.amountCents + (o.shareCents ?? 0))}`, effectCents: o.shareCents ?? 0, status: 'open', opId: o.id }
    }
    if (o.kind === 'transfer') {
      const other = partner(o)
      const where = other ? accountName(other.accountId) : 'un autre compte'
      const detail = o.amountCents < 0 ? `Virement sur ${where}` : `Virement depuis ${where}`
      return { date: o.date, label: o.label, detail, effectCents: o.amountCents, status: account.type === 'shared' ? 'refund' : Math.sign(o.amountCents) !== firstSign ? 'repaid' : o.amountCents < 0 ? 'received' : 'lent', opId: o.id }
    }
    const payer = /payé par ([^·)]+)/i.exec(o.note ?? '')?.[1].trim()
    return { date: o.date, label: o.label, detail: account.type === 'shared' ? `Payé par ${payer ?? 'l’autre'} · ma part ${fmt(o.amountCents)}` : 'Ajustement', effectCents: o.amountCents, status: 'open', opId: o.id }
  })
  // Lignes réglées : celles qui précèdent le dernier moment où le solde est revenu à 0.
  let running = account.openingBalanceCents, settledUpTo = -1
  rows.forEach((r, i) => { running += r.effectCents; if (running === 0) settledUpTo = i })
  return rows.map((r, i) => (r.status === 'open' && i <= settledUpTo ? { ...r, status: 'settled' } : r))
}

/** Tous les tiers : Tricount (comptes partagés), paiements en N fois, prêts (dette ou créance). */
export function debtItems(d: Data, today: string): Item[] {
  const items: Item[] = []
  for (const a of d.accounts.filter((x) => x.type === 'shared' && !x.archived)) {
    const ops = d.operations.filter((o) => o.status === 'done' && (o.accountId === a.id || o.shareAccountId === a.id))
    items.push({ kind: 'tricount', id: a.id, label: a.name, balanceCents: balance(d, a.id, today), count: ops.length, lastDate: ops.map((o) => o.date).sort().at(-1), account: a })
  }
  for (const debt of d.debts.filter((x) => !x.archived)) {
    if (debt.kind === 'installments') {
      const s = installmentsStatus(debt, d, today)
      items.push({ kind: 'installments', id: debt.id, label: debt.installments ? `${debt.label} · ${debt.installments} fois` : debt.label, balanceCents: -s.remainingCents, count: s.paidCount, debt, paid: s.paidCount, total: debt.installments })
    } else if (debt.accountId) {
      const a = d.accounts.find((x) => x.id === debt.accountId)
      const ops = d.operations.filter((o) => o.status === 'done' && o.accountId === debt.accountId)
      items.push({ kind: 'loan', id: debt.id, label: debt.label, balanceCents: balance(d, debt.accountId, today), count: ops.length, lastDate: ops.map((o) => o.date).sort().at(-1), debt, account: a })
    }
  }
  return items
}

/** Prochaine échéance à payer parmi les paiements en N fois. */
export function nextInstallment(d: Data, today: string) {
  const due = d.debts.filter((x) => x.kind === 'installments' && !x.archived)
    .flatMap((debt) => schedule(d, debt, () => '').filter((r) => r.status === 'due').map((r) => ({ ...r, debt })))
    .sort(byDate)
  return due.find((r) => r.date >= today) ?? due[0]
}

/** Solder un Tricount ou un prêt : le montant réellement échangé passe en virement avec `accountId` (reçu si on me
 *  devait, versé sinon) ; l'écart restant est noté en ajustement (sans catégorie, à classer dans Opérations). */
export function settle(d: Data, tier: Account, exchangedCents: number, accountId: string, date: string): Data {
  const owed = balance(d, tier.id, date) // > 0 : on me doit
  const operations = [...d.operations]
  const sign = owed > 0 ? 1 : -1
  if (exchangedCents > 0) {
    const transferId = uid()
    const label = owed > 0 ? `Remboursement reçu · ${tier.name}` : `Remboursement versé · ${tier.name}`
    operations.push(
      { id: uid(), date, accountId: tier.id, kind: 'transfer', amountCents: -sign * exchangedCents, label, volet: 'perso', status: 'done', source: 'manual', transferId },
      { id: uid(), date, accountId, kind: 'transfer', amountCents: sign * exchangedCents, label, volet: 'perso', status: 'done', source: 'manual', transferId },
    )
  }
  const gap = owed - sign * exchangedCents // ce qui reste après l'échange, remis à 0
  if (gap !== 0) operations.push({ id: uid(), date, accountId: tier.id, kind: gap > 0 ? 'expense' : 'income', amountCents: -gap, label: `Ajustement · ${tier.name}`, note: 'Écart au moment de solder', volet: 'perso', status: 'done', source: 'manual' })
  return { ...d, operations }
}
