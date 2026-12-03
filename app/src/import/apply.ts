// Écriture d'un import validé (fenêtre d'import, reprise de l'historique) : opérations, virements en paires, parts Tricount,
// achats de titres ; puis rapprochement des soldes annoncés par la source. Pur : renvoie de nouvelles données.
import { balance } from '../data/capital'
import { uid, type Data, type Operation } from '../data/schema'
import type { Parsed } from './common'
import type { TradeNotice } from './fortuneo'
import type { Proposal } from './recognize'

export function applyImport(d: Data, parsed: Parsed, proposals: Proposal[], file: string, now = new Date()): Data {
  const importId = uid()
  const operations = d.operations.map((o) => ({ ...o }))
  const byId = new Map(operations.map((o) => [o.id, o]))
  const add = (o: Omit<Operation, 'id' | 'status' | 'source' | 'importId'>) => operations.push({ id: uid(), status: 'done', source: 'import', importId, ...o })

  proposals.forEach((p, i) => {
    const { line } = p
    // Tricount : en note le payeur quand ce n'est pas moi (la catégorie Tricount de `details` ne sert qu'à reconnaître).
    const note = line.hint?.startsWith('tricount') ? (line.share && !line.share.paidByMe && line.counterparty ? `payé par ${line.counterparty}` : undefined) : line.details
    const base = { date: line.date, label: p.label, volet: p.volet, ...(note ? { note } : {}) }
    if (p.status === 'ignored' || p.status === 'duplicate') return

    if (p.status === 'matched' && p.matchId) {
      const o = byId.get(p.matchId)!
      if (p.shareCents !== undefined) { o.shareAccountId = p.accountId; o.shareCents = p.shareCents; return } // Tricount payé par moi
      // La banque fait foi pour la date et le montant ; une opération prévue devient confirmée.
      Object.assign(o, { status: 'done', date: line.date, amountCents: line.amountCents, sourceRef: o.sourceRef ?? p.ref })
      if (o.transferId) for (const t of operations) if (t.transferId === o.transferId && t !== o) t.amountCents = -line.amountCents
      return
    }

    if (p.kind === 'transfer' && (p.counterAccountId || p.matchId)) {
      if (p.mirror !== undefined && p.mirror < i) return // déjà écrit avec l'autre côté
      const transferId = uid()
      if (p.matchId) {
        // Remboursement Tricount : l'opération bancaire déjà importée devient l'autre côté du virement.
        const o = byId.get(p.matchId)!
        Object.assign(o, { kind: 'transfer', transferId, categoryId: undefined })
      } else {
        const m = p.mirror !== undefined ? proposals[p.mirror] : undefined
        add({ ...(m ? { date: m.line.date, sourceRef: m.ref } : { date: line.date }), label: p.label, volet: p.volet, accountId: p.counterAccountId!, kind: 'transfer', amountCents: -line.amountCents, transferId })
      }
      add({ ...base, accountId: p.accountId, kind: 'transfer', amountCents: line.amountCents, transferId, sourceRef: p.ref })
      return
    }

    // Nouvelle opération, ou ligne à vérifier : écrite sans catégorie, elle part dans « À faire ».
    const kind = p.kind === 'transfer' ? (line.amountCents < 0 ? 'expense' : 'income') : p.kind
    add({
      ...base, accountId: p.accountId, kind, amountCents: line.amountCents, sourceRef: p.ref,
      ...(p.status === 'review' && !p.categoryId ? {} : p.categoryId ? { categoryId: p.categoryId } : {}),
      ...(p.recurringId ? { recurringId: p.recurringId } : {}),
    })
  })
  const batch = { id: importId, source: parsed.source, file, importedAt: now.toISOString(), lineCount: parsed.lines.length }
  return { ...d, operations: operations.map(dropUndefined), imports: [...d.imports, batch] }
}

const dropUndefined = (o: Operation) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Operation

/** Soldes annoncés par la source comparés aux soldes calculés (« Rapproché au 30/11 · écart 0,00 € »). */
export function reconcile(d: Data, parsed: Parsed, accountOf: Record<string, string>) {
  return parsed.balances.filter((b) => accountOf[b.accountKey]).map((b) => {
    const computed = balance(d, accountOf[b.accountKey], b.date)
    return { accountId: accountOf[b.accountKey], date: b.date, announcedCents: b.cents, computedCents: computed, gapCents: b.cents - computed }
  })
}

/** Avis d'opéré → achats de titres (le titre est créé au premier achat ; la référence évite les doublons). */
export function importTrades(d: Data, notices: TradeNotice[], accountId: string): Data {
  const assets = [...d.assets], trades = [...d.trades]
  for (const n of notices) {
    if (trades.some((t) => t.ref === n.ref)) continue
    let asset = assets.find((a) => a.isin === n.isin)
    if (!asset) { asset = { id: uid(), name: n.name, isin: n.isin, kind: 'etf', accountId }; assets.push(asset) }
    trades.push({ id: uid(), date: n.date, assetId: asset.id, side: n.side, quantity: n.quantity, unitPrice: n.unitPrice, feesCents: n.feesCents, ref: n.ref })
  }
  return { ...d, assets, trades }
}
