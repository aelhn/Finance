// Éléments en attente (cloche à côté du logo ; plus tard le widget « À faire » de l'Accueil) : ce que l'appli a proposé
// ou repéré et qui attend une action. Rien n'est jamais imposé : c'est une liste, chaque ligne mène à l'endroit concerné.
import { urssafRows } from './business'
import { investment } from './capital'
import { schedule } from './debts'
import type { Data } from './schema'

export type Pending =
  | { kind: 'confirm'; id: string; date: string; label: string; amountCents: number } // ligne « à confirmer » échue
  | { kind: 'categorize'; count: number; firstId: string; month: string } // opérations sans catégorie
  | { kind: 'urssaf'; key: string; label: string; dueDate: string; amountCents: number; late: boolean }
  | { kind: 'installment'; debtId: string; label: string; date: string; amountCents: number }
  | { kind: 'invest'; accountId: string; label: string; amountCents: number } // espèces versées sur un placement, achat non saisi

export function pendingItems(d: Data, today: string): Pending[] {
  const out: Pending[] = []
  for (const o of d.operations.filter((x) => x.status === 'planned' && x.date <= today && !(x.transferId && x.amountCents > 0)).sort((a, b) => a.date.localeCompare(b.date)))
    out.push({ kind: 'confirm', id: o.id, date: o.date, label: o.label, amountCents: o.amountCents })
  const uncategorized = d.operations.filter((o) => o.status === 'done' && o.kind !== 'transfer' && !o.categoryId).sort((a, b) => b.date.localeCompare(a.date))
  if (uncategorized.length) out.push({ kind: 'categorize', count: uncategorized.length, firstId: uncategorized[0].id, month: uncategorized[0].date.slice(0, 7) })
  for (const r of urssafRows(d, today).filter((x) => x.status === 'late' || x.status === 'due'))
    out.push({ kind: 'urssaf', key: r.period.key, label: r.period.label, dueDate: r.period.dueDate, amountCents: r.estimatedCents, late: r.status === 'late' })
  for (const debt of d.debts.filter((x) => x.kind === 'installments' && !x.archived)) {
    const due = schedule(d, debt, () => '').find((r) => r.status === 'due')
    if (due && due.date <= today) out.push({ kind: 'installment', debtId: debt.id, label: `${debt.label} · ${due.label}`, date: due.date, amountCents: due.effectCents })
  }
  // Lien entre volets (cahier 4.7) : un versement sur le PEA sans achat de titres derrière.
  // Signalé seulement si le dernier versement n'a été suivi d'aucun achat (pas pour de simples reliquats).
  for (const a of d.accounts.filter((x) => x.type === 'investment' && !x.archived)) {
    const cash = investment(d, a, today).cashCents
    const lastIn = d.operations.filter((o) => o.accountId === a.id && o.kind === 'transfer' && o.amountCents > 0 && o.status === 'done' && o.date <= today).map((o) => o.date).sort().at(-1)
    const lastTrade = d.trades.filter((t) => d.assets.some((x) => x.id === t.assetId && x.accountId === a.id)).map((t) => t.date).sort().at(-1)
    if (cash >= 1000 && lastIn && (!lastTrade || lastIn > lastTrade)) out.push({ kind: 'invest', accountId: a.id, label: `${a.name} : ${(cash / 100).toFixed(2).replace('.', ',')} € versés, achat de titres non saisi`, amountCents: cash })
  }
  return out
}
