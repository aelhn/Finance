// Investissement (cahier 3 I1–I6, 6.3 ; ECRANS.md 6) : lignes détenues, courbes valeur / versé, mouvements, rythme de
// versement réel, simulation (hypothèse, jamais un conseil). Pur.
import { balance, priceAt } from './capital'
import type { Account, Asset, Data } from './schema'

const cents = (euros: number) => Math.round(euros * 100)
const nextDay = (day: string) => { const t = new Date(`${day}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10) }
export const addMonths = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  return `${t.toISOString().slice(0, 8)}${String(Math.min(d, last)).padStart(2, '0')}`
}
const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7))

/** Parts et montant investi d'un titre à une date (prix de revient frais compris, réduit au prorata en cas de vente). */
export function position(d: Data, assetId: string, date: string) {
  let quantity = 0, invested = 0
  for (const t of [...d.trades].filter((x) => x.assetId === assetId && x.date <= date).sort((a, b) => a.date.localeCompare(b.date))) {
    if (t.side === 'buy') { quantity += t.quantity; invested += cents(t.quantity * t.unitPrice) + t.feesCents }
    else { invested -= quantity ? Math.round((invested * t.quantity) / quantity) : 0; quantity -= t.quantity }
  }
  return { quantity, investedCents: invested }
}

/** Lignes détenues d'un placement : parts, prix de revient moyen, cours, valeur, gain, poids. */
export function holdings(d: Data, account: Account, date: string) {
  const rows = d.assets.filter((a) => a.accountId === account.id).map((asset: Asset) => {
    const { quantity, investedCents } = position(d, asset.id, date)
    const price = priceAt(d, asset.id, date)
    const valueCents = price !== null ? cents(quantity * price) : 0
    const lastPrice = d.prices.filter((p) => p.assetId === asset.id && p.date <= date).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
    return { asset, quantity, investedCents, avgPrice: quantity ? investedCents / 100 / quantity : 0, price, priceDate: lastPrice?.date, valueCents, gainCents: valueCents - investedCents }
  }).filter((r) => r.quantity > 0)
  const total = rows.reduce((t, r) => t + r.valueCents, 0)
  return rows.map((r) => ({ ...r, weight: total ? r.valueCents / total : 0 }))
}

/** Courbes jour par jour : valeur et investi par titre, valeur totale (espèces comprises) et versements nets. */
export function valueSeries(d: Data, account: Account, from: string, to: string) {
  const assets = d.assets.filter((a) => a.accountId === account.id)
  const days: string[] = []
  const perAsset = new Map(assets.map((a) => [a.id, { value: [] as number[], invested: [] as number[] }]))
  const total: number[] = [], deposits: number[] = []
  const transfers = d.operations.filter((o) => o.accountId === account.id && o.kind === 'transfer' && o.status === 'done')
  for (let day = from; day <= to; day = nextDay(day)) {
    days.push(day)
    let held = 0, spent = 0
    for (const a of assets) {
      const { quantity, investedCents } = position(d, a.id, day)
      const price = priceAt(d, a.id, day)
      const v = price !== null ? cents(quantity * price) : 0
      perAsset.get(a.id)!.value.push(v)
      perAsset.get(a.id)!.invested.push(investedCents)
      held += v
      spent += d.trades.filter((t) => t.assetId === a.id && t.date <= day).reduce((s, t) => s + (t.side === 'buy' ? cents(t.quantity * t.unitPrice) + t.feesCents : -(cents(t.quantity * t.unitPrice) - t.feesCents)), 0)
    }
    total.push(balance(d, account.id, day) - spent + held)
    deposits.push(account.openingBalanceCents + transfers.filter((o) => o.date <= day).reduce((s, o) => s + o.amountCents, 0))
  }
  return { days, perAsset, total, deposits }
}

/** Versements et achats du placement, du plus récent au plus ancien. */
export function investMovements(d: Data, account: Account) {
  const name = (id: string) => d.accounts.find((a) => a.id === id)?.name ?? '?'
  const transfers = d.operations.filter((o) => o.accountId === account.id && o.kind === 'transfer' && o.status === 'done').map((o) => {
    const other = d.operations.find((x) => x.transferId === o.transferId && x.id !== o.id)
    return { date: o.date, kind: o.amountCents > 0 ? 'Versement' : 'Retrait', detail: `${o.amountCents > 0 ? 'depuis' : 'vers'} ${other ? name(other.accountId).toLowerCase() : '?'}`, amountCents: o.amountCents }
  })
  const trades = d.trades.filter((t) => d.assets.find((a) => a.id === t.assetId)?.accountId === account.id).map((t) => {
    const asset = d.assets.find((a) => a.id === t.assetId)!
    const gross = cents(t.quantity * t.unitPrice)
    return {
      date: t.date, kind: t.side === 'buy' ? 'Achat' : 'Vente',
      detail: `${t.quantity} part${t.quantity > 1 ? 's' : ''} ${asset.ticker ? `${asset.ticker.replace(/\..*$/, '')} ` : ''}à ${t.unitPrice.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} €${t.feesCents ? ` + ${(t.feesCents / 100).toFixed(2).replace('.', ',')} € de frais` : ''}`,
      amountCents: t.side === 'buy' ? -(gross + t.feesCents) : gross - t.feesCents,
    }
  })
  return [...transfers, ...trades].sort((a, b) => b.date.localeCompare(a.date) || (a.kind === 'Versement' ? 1 : -1))
}

/** Versement mensuel moyen réel : total versé ÷ mois écoulés depuis le premier versement, mois sans versement compris. */
export function monthlyPace(d: Data, account: Account, today: string): number {
  const ins = d.operations.filter((o) => o.accountId === account.id && o.kind === 'transfer' && o.status === 'done' && o.date <= today)
  if (!ins.length) return 0
  const first = ins.map((o) => o.date).sort()[0]
  const total = ins.reduce((t, o) => t + o.amountCents, 0)
  return Math.round(total / Math.max(1, monthsBetween(first, today) + 1))
}

export type SimPoint = { date: string; valueCents: number; investedCents: number; netCents: number }
/** Simulation mois par mois à un rendement annuel : valeur × (1 + r)^(1/12) + versement. Net = valeur − impôt sur le gain
 *  (prélèvements sociaux seuls après les 5 ans du plan, + impôt sur le revenu avant). */
export function simulate(o: { startDate: string; startValueCents: number; startInvestedCents: number; monthlyCents: number; rate: number; months: number; openedOn?: string; socialRate: number; incomeRate: number }): SimPoint[] {
  const fiveYears = o.openedOn ? `${Number(o.openedOn.slice(0, 4)) + 5}${o.openedOn.slice(4)}` : null
  const monthly = Math.pow(1 + o.rate, 1 / 12)
  const out: SimPoint[] = []
  let value = o.startValueCents, invested = o.startInvestedCents
  for (let k = 0; k <= o.months; k++) {
    const date = addMonths(o.startDate, k)
    if (k > 0) { value = value * monthly + o.monthlyCents; invested += o.monthlyCents }
    const rate = fiveYears && date >= fiveYears ? o.socialRate : o.socialRate + o.incomeRate
    const gain = value - invested
    out.push({ date, valueCents: Math.round(value), investedCents: invested, netCents: Math.round(value - Math.max(0, gain) * rate) })
  }
  return out
}
